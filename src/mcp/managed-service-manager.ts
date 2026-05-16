import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { closeSync, openSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import type {
  Host,
  ManagedService,
  HealthStatus,
  Service,
  ServiceProtocol
} from "../core/contracts.js";
import { createConsoleLogger, type Logger } from "../core/logger.js";
import { openSqliteDataStore, type DataStore } from "../db/index.js";
import type {
  AgentContext,
  ClaimExistingServiceInput,
  DiscoveredServiceView,
  ListServicesResult,
  ManagedServiceOperationResult,
  ManagedServiceView,
  NextAction,
  OccupiedServiceInfo,
  RegisterServiceIntentInput,
  RestartServiceInput,
  ServiceSelector,
  StartServiceInput,
  StopServiceInput
} from "./contracts.js";
import {
  buildManagedServiceLogPaths,
  ensureManagedServiceLogDirectory,
  readLogTail
} from "./logs.js";
import {
  inspectListeningPort,
  isProcessRunning
} from "./port-inspector.js";

export interface ManagedServiceManagerOptions {
  rootDir?: string;
  store?: DataStore;
  logger?: Logger;
}

export class ManagedServiceManager {
  readonly dataStore: DataStore;
  readonly logger: Logger;
  readonly rootDir: string;

  private readonly ownsStore: boolean;

  constructor(options: ManagedServiceManagerOptions = {}) {
    this.dataStore = options.store ?? openSqliteDataStore({ rootDir: options.rootDir });
    this.ownsStore = !options.store;
    this.rootDir = this.dataStore.paths.rootDir;
    this.logger = options.logger ?? createConsoleLogger("lsm-mcp");
  }

  close(): void {
    if (this.ownsStore) {
      this.dataStore.close();
    }
  }

  async listServices(): Promise<ListServicesResult> {
    const managedServices = await Promise.all(
      this.dataStore.repositories.managedServices.list().map((service) =>
        this.refreshManagedService(service)
      )
    );

    return {
      status: "ok",
      managedServices: managedServices.map((service) => this.toManagedServiceView(service)),
      discoveredServices: this.dataStore.repositories.services.list().map((service) => ({
        ...service,
        source: "discovered" as const
      }))
    };
  }

  async registerServiceIntent(
    input: RegisterServiceIntentInput
  ): Promise<ManagedServiceOperationResult> {
    const normalized = this.normalizeRegistration(input);
    const running = await this.findRunningByIdentity(
      normalized.projectPath,
      normalized.serviceName
    );

    if (running) {
      return {
        status: "already_running",
        message: "同项目同服务已经在线，返回现有服务。",
        managedService: this.toManagedServiceView(running),
        requestedPort: normalized.desiredPort,
        occupiedBy: this.toOccupiedFromManaged(
          running,
          normalized.projectPath,
          normalized.serviceName
        ),
        nextActions: ["reuse_existing"]
      };
    }

    if (normalized.desiredPort !== null) {
      const occupiedBy = await this.findPortOccupant(
        normalized.desiredPort,
        normalized.projectPath,
        normalized.serviceName
      );

      if (occupiedBy) {
        return {
          status: occupiedBy.sameProject && occupiedBy.sameService
            ? "already_running"
            : "port_conflict",
          message: occupiedBy.sameProject && occupiedBy.sameService
            ? "目标端口已经由同项目同服务占用。"
            : "目标端口已被其他服务占用。",
          managedService: occupiedBy.managedServiceId
            ? this.toManagedServiceView(
                await this.refreshManagedService(
                  this.dataStore.repositories.managedServices.get(occupiedBy.managedServiceId) ??
                    this.createEmptyManagedService(normalized, occupiedBy.managedServiceId)
                )
              )
            : null,
          requestedPort: normalized.desiredPort,
          occupiedBy,
          nextActions: this.buildNextActions(occupiedBy)
        };
      }
    }

    const existing = this.findByIdentity(normalized.projectPath, normalized.serviceName);
    const saved = this.dataStore.repositories.managedServices.save(
      await this.buildManagedServiceRecord(existing, normalized, {
        status: "registered",
        pid: null,
        actualPort: existing?.actualPort ?? normalized.desiredPort,
        stdoutTail: existing?.stdoutTail ?? null,
        stderrTail: existing?.stderrTail ?? null,
        startedAt: existing?.startedAt ?? null,
        stoppedAt: existing?.stoppedAt ?? null
      })
    );

    return {
      status: "ok",
      message: "已登记服务意图。",
      managedService: this.toManagedServiceView(saved),
      requestedPort: saved.desiredPort
    };
  }

  async startService(input: StartServiceInput): Promise<ManagedServiceOperationResult> {
    let target = this.resolveSelector({
      managedServiceId: input.managedServiceId,
      projectPath: input.projectPath,
      serviceName: input.serviceName
    });

    const normalized = this.normalizeRegistration(input);
    const desiredPort = normalized.desiredPort;

    if (!target) {
      const registered = await this.registerServiceIntent(normalized);

      if (registered.status !== "ok" || !registered.managedService) {
        return registered;
      }

      target = this.dataStore.repositories.managedServices.get(registered.managedService.id);
    }

    if (!target) {
      return {
        status: "failed",
        message: "未能创建受管服务记录。",
        managedService: null,
        requestedPort: desiredPort
      };
    }

    let refreshed = await this.refreshManagedService(target);

    if (this.isLiveService(refreshed)) {
      return {
        status: "already_running",
        message: "服务已经在线，未重复启动。",
        managedService: this.toManagedServiceView(refreshed),
        requestedPort: desiredPort,
        occupiedBy: this.toOccupiedFromManaged(
          refreshed,
          normalized.projectPath,
          normalized.serviceName
        ),
        nextActions: ["reuse_existing"]
      };
    }

    if (desiredPort !== null) {
      const occupiedBy = await this.findPortOccupant(
        desiredPort,
        normalized.projectPath,
        normalized.serviceName
      );

      if (occupiedBy) {
        return {
          status: occupiedBy.sameProject && occupiedBy.sameService
            ? "already_running"
            : "port_conflict",
          message: occupiedBy.sameProject && occupiedBy.sameService
            ? "服务已经在线，未重复启动。"
            : "启动前检测到目标端口被占用。",
          managedService: occupiedBy.managedServiceId
            ? this.toManagedServiceView(
                await this.refreshManagedService(
                  this.dataStore.repositories.managedServices.get(occupiedBy.managedServiceId) ??
                    refreshed
                )
              )
            : this.toManagedServiceView(refreshed),
          requestedPort: desiredPort,
          occupiedBy,
          nextActions: this.buildNextActions(occupiedBy)
        };
      }
    }

    refreshed = this.dataStore.repositories.managedServices.save(
      await this.buildManagedServiceRecord(refreshed, normalized, {
        status: "starting",
        desiredPort,
        agentName: normalized.agent.agentName,
        agentSessionId: normalized.agent.agentSessionId ?? null
      })
    );

    const logPaths = buildManagedServiceLogPaths(
      this.dataStore.paths.logsDir,
      refreshed.projectPath,
      refreshed.serviceName,
      refreshed.id
    );
    await ensureManagedServiceLogDirectory(logPaths);

    const stdoutFd = openSync(logPaths.stdout, "a");
    const stderrFd = openSync(logPaths.stderr, "a");
    let pid: number | null = null;

    try {
      pid = await new Promise<number>((resolvePid, reject) => {
        const child = spawn(refreshed.command, {
          cwd: refreshed.cwd,
          env: {
            ...process.env,
            ...(input.env ?? {})
          },
          detached: true,
          shell: true,
          stdio: ["ignore", stdoutFd, stderrFd]
        });

        child.once("error", reject);
        child.once("spawn", () => {
          if (!child.pid) {
            reject(new Error("启动后未获取到 PID"));
            return;
          }

          resolvePid(child.pid);
        });
      });
    } catch (error) {
      const failed = this.dataStore.repositories.managedServices.save({
        ...refreshed,
        status: "failed",
        stdoutTail: await readLogTail(logPaths.stdout),
        stderrTail: await readLogTail(logPaths.stderr),
        lastActivityAt: new Date().toISOString(),
        lastStatusChangedAt: new Date().toISOString()
      });

      return {
        status: "failed",
        message: error instanceof Error ? error.message : "启动失败。",
        managedService: this.toManagedServiceView(failed),
        requestedPort: desiredPort
      };
    } finally {
      closeSync(stdoutFd);
      closeSync(stderrFd);
    }

    await delay(250);

    const started = this.dataStore.repositories.managedServices.save({
      ...refreshed,
      pid,
      actualPort: desiredPort,
      url: normalized.url ?? refreshed.url ?? buildDefaultUrl(desiredPort, normalized.healthCheckUrl),
      healthCheckUrl: normalized.healthCheckUrl ?? refreshed.healthCheckUrl,
      startedBy: normalized.agent.startedBy ?? normalized.agent.agentName,
      startedAt: new Date().toISOString(),
      stoppedAt: null,
      status: isProcessRunning(pid) ? "running" : "failed",
      lastStatusChangedAt: new Date().toISOString(),
      lastActivityAt: new Date().toISOString()
    });

    const synchronized = await this.refreshManagedService(started);
    return {
      status: synchronized.status === "running" ? "started" : "failed",
      message: synchronized.status === "running" ? "服务已启动。" : "服务启动后很快退出。",
      managedService: this.toManagedServiceView(synchronized),
      requestedPort: desiredPort
    };
  }

  async stopService(input: StopServiceInput): Promise<ManagedServiceOperationResult> {
    const target = this.resolveSelector(input);

    if (!target) {
      return {
        status: "not_found",
        message: "未找到受管服务。",
        managedService: null
      };
    }

    const refreshed = await this.refreshManagedService(target);

    if (!refreshed.pid || !isProcessRunning(refreshed.pid)) {
      const stopped = this.dataStore.repositories.managedServices.save({
        ...refreshed,
        pid: null,
        status: "stopped",
        stoppedAt: new Date().toISOString(),
        lastStatusChangedAt: new Date().toISOString(),
        lastActivityAt: new Date().toISOString()
      });

      return {
        status: "stopped",
        message: "服务当前不在线，已更新为停止状态。",
        managedService: this.toManagedServiceView(stopped)
      };
    }

    await this.terminateProcess(refreshed.pid, input.signal ?? "SIGTERM");

    const stopped = this.dataStore.repositories.managedServices.save({
      ...refreshed,
      pid: null,
      status: "stopped",
      stoppedAt: new Date().toISOString(),
      healthStatus: "unknown",
      healthStatusCode: null,
      stdoutTail: await readLogTail(this.toManagedServiceView(refreshed).logPaths.stdout),
      stderrTail: await readLogTail(this.toManagedServiceView(refreshed).logPaths.stderr),
      lastStatusChangedAt: new Date().toISOString(),
      lastActivityAt: new Date().toISOString()
    });

    return {
      status: "stopped",
      message: "服务已停止。",
      managedService: this.toManagedServiceView(stopped)
    };
  }

  async restartService(
    input: RestartServiceInput
  ): Promise<ManagedServiceOperationResult> {
    const target = this.resolveSelector(input);

    if (!target) {
      return {
        status: "not_found",
        message: "未找到要重启的受管服务。",
        managedService: null
      };
    }

    await this.stopService(input);

    const started = await this.startService({
      managedServiceId: target.id,
      projectPath: target.projectPath,
      serviceName: target.serviceName,
      displayName: input.displayName ?? target.displayName,
      command: input.command ?? target.command,
      cwd: input.cwd ?? target.cwd,
      env: input.env,
      desiredPort: input.desiredPort ?? target.desiredPort,
      url: input.url ?? target.url,
      healthCheckUrl: input.healthCheckUrl ?? target.healthCheckUrl,
      agent: input.agent
    });

    if (started.status === "started") {
      return {
        ...started,
        status: "restarted",
        message: "服务已重启。"
      };
    }

    return started;
  }

  async getServiceStatus(
    selector: ServiceSelector
  ): Promise<ManagedServiceOperationResult> {
    const target = this.resolveSelector(selector);

    if (!target) {
      return {
        status: "not_found",
        message: "未找到受管服务。",
        managedService: null
      };
    }

    const refreshed = await this.refreshManagedService(target);
    return {
      status: "ok",
      message: "已返回服务状态。",
      managedService: this.toManagedServiceView(refreshed)
    };
  }

  async claimExistingService(
    input: ClaimExistingServiceInput
  ): Promise<ManagedServiceOperationResult> {
    const normalized = this.normalizeRegistration(input);
    const running = await this.findRunningByIdentity(
      normalized.projectPath,
      normalized.serviceName
    );

    if (running) {
      return {
        status: "already_running",
        message: "同项目同服务已经在线，直接返回现有服务。",
        managedService: this.toManagedServiceView(running),
        requestedPort: normalized.desiredPort,
        occupiedBy: this.toOccupiedFromManaged(
          running,
          normalized.projectPath,
          normalized.serviceName
        ),
        nextActions: ["reuse_existing"]
      };
    }

    const occupiedBy = input.pid
      ? await this.findPortOccupant(
          normalized.desiredPort ?? input.actualPort ?? null,
          normalized.projectPath,
          normalized.serviceName,
          input.pid
        )
      : await this.findPortOccupant(
          input.actualPort ?? normalized.desiredPort,
          normalized.projectPath,
          normalized.serviceName
        );

    if (!occupiedBy) {
      return {
        status: "failed",
        message: "没有找到可 claim 的运行中服务。",
        managedService: null,
        requestedPort: normalized.desiredPort
      };
    }

    if (occupiedBy.source === "managed" && occupiedBy.managedServiceId) {
      const existingManaged = this.dataStore.repositories.managedServices.get(
        occupiedBy.managedServiceId
      );
      if (existingManaged) {
        return {
          status: "already_running",
          message: "该进程已经由 LSM 管理。",
          managedService: this.toManagedServiceView(
            await this.refreshManagedService(existingManaged)
          ),
          requestedPort: normalized.desiredPort,
          occupiedBy,
          nextActions: ["reuse_existing"]
        };
      }
    }

    const existing = this.resolveSelector({
      managedServiceId: input.managedServiceId,
      projectPath: normalized.projectPath,
      serviceName: normalized.serviceName
    });

    const saved = this.dataStore.repositories.managedServices.save(
      await this.buildManagedServiceRecord(existing, normalized, {
        pid: occupiedBy.pid,
        actualPort: input.actualPort ?? occupiedBy.port,
        desiredPort: normalized.desiredPort ?? occupiedBy.port,
        url: normalized.url ?? occupiedBy.url ?? buildDefaultUrl(occupiedBy.port, null),
        healthCheckUrl: normalized.healthCheckUrl ?? occupiedBy.healthCheckUrl,
        status: "running",
        startedBy: normalized.agent.startedBy ?? `claim:${normalized.agent.agentName}`,
        startedAt: new Date().toISOString(),
        stoppedAt: null,
        stdoutTail: occupiedBy.stdoutTail,
        stderrTail: occupiedBy.stderrTail
      })
    );

    const refreshed = await this.refreshManagedService(saved);
    return {
      status: "claimed",
      message: "已将现有服务纳入管理。",
      managedService: this.toManagedServiceView(refreshed),
      requestedPort: refreshed.actualPort,
      occupiedBy: this.toOccupiedFromManaged(
        refreshed,
        normalized.projectPath,
        normalized.serviceName
      )
    };
  }

  async releaseService(
    selector: ServiceSelector
  ): Promise<ManagedServiceOperationResult> {
    const target = this.resolveSelector(selector);

    if (!target) {
      return {
        status: "not_found",
        message: "未找到要解除管理的服务。",
        managedService: null
      };
    }

    const refreshed = await this.refreshManagedService(target);
    this.dataStore.repositories.managedServices.delete(refreshed.id);

    return {
      status: "released",
      message: "已解除管理关系，未停止进程。",
      managedService: this.toManagedServiceView(refreshed)
    };
  }

  private normalizeRegistration(input: RegisterServiceIntentInput) {
    const desiredPort =
      input.desiredPort ?? parsePortFromUrl(input.healthCheckUrl ?? input.url ?? null);

    return {
      ...input,
      projectPath: resolve(input.projectPath),
      serviceName: input.serviceName.trim(),
      cwd: resolve(input.cwd ?? input.projectPath),
      desiredPort,
      url: input.url ?? buildDefaultUrl(desiredPort, input.healthCheckUrl ?? null),
      healthCheckUrl: input.healthCheckUrl ?? buildDefaultUrl(desiredPort, null)
    };
  }

  private resolveSelector(selector: ServiceSelector): ManagedService | null {
    if (selector.managedServiceId) {
      return this.dataStore.repositories.managedServices.get(selector.managedServiceId);
    }

    if (selector.projectPath && selector.serviceName) {
      return this.findByIdentity(resolve(selector.projectPath), selector.serviceName.trim());
    }

    return null;
  }

  private findByIdentity(
    projectPath: string,
    serviceName: string
  ): ManagedService | null {
    const candidates = this.dataStore.repositories.managedServices
      .list()
      .filter(
        (service) =>
          service.projectPath === projectPath && service.serviceName === serviceName
      )
      .sort((left, right) =>
        (right.lastActivityAt ?? "").localeCompare(left.lastActivityAt ?? "")
      );

    return candidates[0] ?? null;
  }

  private async findRunningByIdentity(
    projectPath: string,
    serviceName: string
  ): Promise<ManagedService | null> {
    const candidates = this.dataStore.repositories.managedServices
      .list()
      .filter(
        (service) =>
          service.projectPath === projectPath && service.serviceName === serviceName
      );

    for (const candidate of candidates) {
      const refreshed = await this.refreshManagedService(candidate);
      if (this.isLiveService(refreshed)) {
        return refreshed;
      }
    }

    return null;
  }

  private async buildManagedServiceRecord(
    existing: ManagedService | null,
    input: ReturnType<ManagedServiceManager["normalizeRegistration"]>,
    overrides: Partial<ManagedService>
  ): Promise<ManagedService> {
    const id = existing?.id ?? randomUUID();
    const logPaths = existing
      ? this.toManagedServiceView(existing).logPaths
      : buildManagedServiceLogPaths(
          this.dataStore.paths.logsDir,
          input.projectPath,
          input.serviceName,
          id
        );

    await ensureManagedServiceLogDirectory(logPaths);

    const base: ManagedService = existing ?? {
      id,
      serviceId: null,
      projectPath: input.projectPath,
      serviceName: input.serviceName,
      displayName: input.displayName ?? null,
      command: input.command,
      cwd: input.cwd,
      envKeys: Object.keys(input.env ?? {}).sort(),
      desiredPort: input.desiredPort,
      actualPort: null,
      pid: null,
      status: "registered",
      healthStatus: "unknown",
      healthStatusCode: null,
      url: input.url ?? null,
      healthCheckUrl: input.healthCheckUrl ?? null,
      logPath: logPaths.directory,
      stdoutTail: null,
      stderrTail: null,
      agentName: input.agent.agentName,
      agentSessionId: input.agent.agentSessionId ?? null,
      startedBy: null,
      startedAt: null,
      stoppedAt: null,
      lastHealthCheckAt: null,
      lastStatusChangedAt: new Date().toISOString(),
      lastActivityAt: new Date().toISOString(),
      lastHeartbeatAt: null
    };

    return {
      ...base,
      projectPath: input.projectPath,
      serviceName: input.serviceName,
      displayName: input.displayName ?? base.displayName,
      command: input.command,
      cwd: input.cwd,
      envKeys: Object.keys(input.env ?? {}).sort(),
      desiredPort: input.desiredPort,
      url: input.url ?? base.url,
      healthCheckUrl: input.healthCheckUrl ?? base.healthCheckUrl,
      agentName: input.agent.agentName,
      agentSessionId: input.agent.agentSessionId ?? null,
      logPath: logPaths.directory,
      lastActivityAt: new Date().toISOString(),
      ...overrides
    };
  }

  private async refreshManagedService(service: ManagedService): Promise<ManagedService> {
    const logPaths = this.toManagedServiceView(service).logPaths;
    const stdoutTail = await readLogTail(logPaths.stdout);
    const stderrTail = await readLogTail(logPaths.stderr);
    const running = isProcessRunning(service.pid);
    const health = await this.checkHealth(service.healthCheckUrl ?? service.url, running);

    let status = service.status;

    if (running) {
      status = service.status === "registered" ? "running" : service.status;
      if (status === "starting") {
        status = "running";
      }
    } else if (service.pid && service.status !== "stopped" && service.status !== "failed") {
      status = service.status === "registered" ? "registered" : "orphaned";
    }

    let refreshed = this.dataStore.repositories.managedServices.save({
      ...service,
      status,
      stdoutTail,
      stderrTail,
      healthStatus: health.status,
      healthStatusCode: health.statusCode,
      lastHealthCheckAt: health.checkedAt,
      lastActivityAt: new Date().toISOString()
    });

    refreshed = this.syncManagedServiceMirror(refreshed);
    return refreshed;
  }

  private syncManagedServiceMirror(service: ManagedService): ManagedService {
    const port = service.actualPort ?? service.desiredPort;

    if (!port) {
      return service;
    }

    const protocol = parseProtocol(service.url ?? service.healthCheckUrl);
    const serviceId = `127.0.0.1:${port}:${protocol}`;
    const now = new Date().toISOString();
    this.ensureLocalhostRecord(now);

    this.dataStore.repositories.services.upsertDiscoveredService({
      id: serviceId,
      hostAddress: "127.0.0.1",
      port,
      protocol,
      url: service.url ?? buildDefaultUrl(port, service.healthCheckUrl) ?? `http://127.0.0.1:${port}`,
      displayName: service.displayName,
      statusCode: service.healthStatusCode,
      title: service.displayName,
      serverHeader: null,
      serviceType: service.serviceName,
      confidence: 100,
      evidence: "lsm-mcp",
      sources: ["lsm-mcp"],
      bindAddress: "127.0.0.1",
      processName: service.command.split(/\s+/).filter(Boolean)[0] ?? null,
      processCommand: service.command,
      processStartedAt: service.startedAt,
      iconUrl: null,
      iconSource: "none",
      firstSeen: now,
      lastSeen: now,
      lastOpenedAt: null,
      lastStatus: service.status === "running" ? "online" : "unknown",
      managedBy: "lsm-mcp",
      projectPath: service.projectPath,
      serviceName: service.serviceName,
      processId: service.pid,
      desiredPort: service.desiredPort,
      healthCheckUrl: service.healthCheckUrl
    });

    if (service.serviceId !== serviceId) {
      return this.dataStore.repositories.managedServices.save({
        ...service,
        serviceId
      });
    }

    return service;
  }

  private ensureLocalhostRecord(timestamp: string): Host {
    const existing = this.dataStore.repositories.hosts.get("127.0.0.1");
    const host: Host = {
      address: "127.0.0.1",
      hostname: "localhost",
      aliases: ["localhost"],
      mac: null,
      vendor: null,
      osName: null,
      osVersion: null,
      sources: ["lsm-mcp"],
      lastStatus: "online",
      firstSeen: existing?.firstSeen ?? timestamp,
      lastSeen: timestamp
    };

    return this.dataStore.repositories.hosts.upsertDiscoveredHost(host);
  }

  private toManagedServiceView(service: ManagedService): ManagedServiceView {
    const logPaths = buildManagedServiceLogPaths(
      this.dataStore.paths.logsDir,
      service.projectPath,
      service.serviceName,
      service.id
    );

    return {
      ...service,
      logPaths
    };
  }

  private isLiveService(service: ManagedService): boolean {
    return service.status === "running" || service.status === "starting";
  }

  private async checkHealth(
    url: string | null,
    running: boolean
  ): Promise<{
    status: HealthStatus;
    statusCode: number | null;
    checkedAt: string | null;
  }> {
    if (!running || !url) {
      return {
        status: "unknown",
        statusCode: null,
        checkedAt: null
      };
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1200);
      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);

      return {
        status: response.ok ? "passing" : "failing",
        statusCode: response.status,
        checkedAt: new Date().toISOString()
      };
    } catch {
      return {
        status: "failing",
        statusCode: null,
        checkedAt: new Date().toISOString()
      };
    }
  }

  private async terminateProcess(
    pid: number,
    signal: NodeJS.Signals
  ): Promise<void> {
    try {
      process.kill(pid, signal);
    } catch (error) {
      const errno = error as NodeJS.ErrnoException;
      if (errno.code === "ESRCH") {
        return;
      }
      throw error;
    }

    for (let index = 0; index < 15; index += 1) {
      await delay(100);
      if (!isProcessRunning(pid)) {
        return;
      }
    }

    if (isProcessRunning(pid)) {
      process.kill(pid, "SIGKILL");
    }
  }

  private async findPortOccupant(
    port: number | null,
    projectPath: string,
    serviceName: string,
    pid?: number | null
  ): Promise<OccupiedServiceInfo | null> {
    if (pid) {
      for (const managed of this.dataStore.repositories.managedServices.list()) {
        if (managed.pid === pid) {
          return this.toOccupiedFromManaged(
            await this.refreshManagedService(managed),
            projectPath,
            serviceName
          );
        }
      }
    }

    if (port === null) {
      return null;
    }

    for (const managed of this.dataStore.repositories.managedServices.list()) {
      const refreshed = await this.refreshManagedService(managed);
      if (!this.isLiveService(refreshed)) {
        continue;
      }
      if (refreshed.actualPort === port || refreshed.desiredPort === port) {
        return this.toOccupiedFromManaged(refreshed, projectPath, serviceName);
      }
    }

    const processInfo = await inspectListeningPort(port);
    const discovered = this.dataStore.repositories.services
      .list()
      .find((service) => service.port === port && service.lastStatus !== "offline");

    if (
      discovered &&
      (
        processInfo ||
        (discovered.processId !== null && isProcessRunning(discovered.processId))
      )
    ) {
      return this.toOccupiedFromDiscovered(discovered, projectPath, serviceName);
    }

    if (!processInfo) {
      return null;
    }

    return {
      source: "unknown",
      managedServiceId: null,
      serviceId: null,
      displayName: processInfo?.command ?? null,
      serviceName: null,
      projectPath: null,
      pid: processInfo?.pid ?? pid ?? null,
      port,
      url: buildDefaultUrl(port, null),
      healthCheckUrl: null,
      logPath: null,
      stdoutTail: null,
      stderrTail: null,
      bindAddress: processInfo?.bindAddress ?? null,
      command: processInfo?.command ?? null,
      sameProject: false,
      sameService: false
    };
  }

  private toOccupiedFromManaged(
    service: ManagedService,
    projectPath: string,
    serviceName: string
  ): OccupiedServiceInfo {
    const view = this.toManagedServiceView(service);
    return {
      source: "managed",
      managedServiceId: service.id,
      serviceId: service.serviceId,
      displayName: service.displayName,
      serviceName: service.serviceName,
      projectPath: service.projectPath,
      pid: service.pid,
      port: service.actualPort ?? service.desiredPort ?? 0,
      url: service.url,
      healthCheckUrl: service.healthCheckUrl,
      logPath: service.logPath,
      stdoutTail: service.stdoutTail,
      stderrTail: service.stderrTail,
      bindAddress: "127.0.0.1",
      command: service.command,
      sameProject: service.projectPath === projectPath,
      sameService: service.serviceName === serviceName
    };
  }

  private toOccupiedFromDiscovered(
    service: Service,
    projectPath: string,
    serviceName: string
  ): OccupiedServiceInfo {
    return {
      source: "discovered",
      managedServiceId: null,
      serviceId: service.id,
      displayName: service.displayName,
      serviceName: service.serviceName,
      projectPath: service.projectPath,
      pid: service.processId,
      port: service.port,
      url: service.url,
      healthCheckUrl: service.healthCheckUrl,
      logPath: null,
      stdoutTail: null,
      stderrTail: null,
      bindAddress: service.bindAddress,
      command: service.processCommand,
      sameProject: service.projectPath === projectPath,
      sameService: service.serviceName === serviceName
    };
  }

  private buildNextActions(occupiedBy: OccupiedServiceInfo): NextAction[] {
    if (occupiedBy.sameProject && occupiedBy.sameService) {
      return occupiedBy.source === "managed"
        ? ["reuse_existing"]
        : ["reuse_existing", "claim_existing"];
    }

    return occupiedBy.source === "unknown"
      ? ["retry_with_new_port"]
      : ["retry_with_new_port", "claim_existing"];
  }

  private createEmptyManagedService(
    input: ReturnType<ManagedServiceManager["normalizeRegistration"]>,
    id: string
  ): ManagedService {
    return {
      id,
      serviceId: null,
      projectPath: input.projectPath,
      serviceName: input.serviceName,
      displayName: input.displayName ?? null,
      command: input.command,
      cwd: input.cwd,
      envKeys: Object.keys(input.env ?? {}).sort(),
      desiredPort: input.desiredPort,
      actualPort: input.desiredPort,
      pid: null,
      status: "registered",
      healthStatus: "unknown",
      healthStatusCode: null,
      url: input.url,
      healthCheckUrl: input.healthCheckUrl,
      logPath: buildManagedServiceLogPaths(
        this.dataStore.paths.logsDir,
        input.projectPath,
        input.serviceName,
        id
      ).directory,
      stdoutTail: null,
      stderrTail: null,
      agentName: input.agent.agentName,
      agentSessionId: input.agent.agentSessionId ?? null,
      startedBy: null,
      startedAt: null,
      stoppedAt: null,
      lastHealthCheckAt: null,
      lastStatusChangedAt: new Date().toISOString(),
      lastActivityAt: new Date().toISOString(),
      lastHeartbeatAt: null
    };
  }
}

function parsePortFromUrl(url: string | null): number | null {
  if (!url) {
    return null;
  }

  try {
    const parsed = new URL(url);
    if (parsed.port) {
      const port = Number(parsed.port);
      return Number.isFinite(port) ? port : null;
    }

    return parsed.protocol === "https:" ? 443 : 80;
  } catch {
    return null;
  }
}

function parseProtocol(url: string | null): ServiceProtocol {
  try {
    return new URL(url ?? "http://127.0.0.1").protocol === "https:"
      ? "https"
      : "http";
  } catch {
    return "http";
  }
}

function buildDefaultUrl(port: number | null, fallback: string | null): string | null {
  if (fallback) {
    return fallback;
  }

  if (port === null) {
    return null;
  }

  return `http://127.0.0.1:${port}`;
}
