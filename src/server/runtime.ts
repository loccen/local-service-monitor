import { randomUUID } from "node:crypto";
import { openSqliteDataStore } from "../db/index.js";
import type {
  Host,
  McpCallRecord,
  ScanMode,
  ScanRun,
  ScanRunStatus,
  ScannerBackend,
  Service,
  ServiceGroup
} from "../core/contracts.js";
import { buildRuntimeStatus } from "../install/index.js";
import {
  detectAgentRuleTargets,
  type AgentRuleTarget,
  type WriteAgentRuleBlockResult,
  writeAgentRuleBlock
} from "../mcp/agent-rules.js";
import type {
  ManagedServiceOperationResult,
  ManagedServiceView,
  RestartServiceInput,
  StartServiceInput,
  StopServiceInput
} from "../mcp/contracts.js";
import { ManagedServiceManager } from "../mcp/managed-service-manager.js";
import type { ScanExecutionResult, ScanRequest } from "../scanners/contracts.js";
import { runScan } from "../scanners/index.js";

export interface HostListItem extends Host {
  services: Service[];
  serviceCount: number;
}

export interface GroupListItem extends ServiceGroup {
  services: Service[];
}

export interface McpCallSummary {
  id: string;
  managedServiceId: string | null;
  agentName: string;
  agentSessionId: string | null;
  toolName: string;
  status: McpCallRecord["status"];
  requestSummary: string;
  responseSummary: string;
  createdAt: string;
}

export interface ManagedServiceListItem extends ManagedServiceView {
  lastMcpCall: McpCallSummary | null;
}

export interface AgentStatusItem extends AgentRuleTarget {
  status: "detected" | "configured" | "missing";
  lastCheckedAt: string;
}

export interface CreateScanTaskInput {
  mode: ScanMode;
  scannerPreference?: ScannerBackend;
  targetCidrs?: string[];
  ports?: number[];
}

export interface CreateScanTaskResult {
  scanId: string;
  scan: ScanRun;
}

export interface InstallAgentRulesInput {
  projectPath?: string;
  targetIds?: string[];
  createIfMissing?: boolean;
}

export interface InstallAgentRulesResult {
  targets: AgentRuleTarget[];
  writes: WriteAgentRuleBlockResult[];
}

export interface LsmRuntimeOperations {
  createScanTask(input: CreateScanTaskInput): Promise<CreateScanTaskResult>;
  detectAgents(projectPath?: string): Promise<{ agents: AgentStatusItem[] }>;
  getRuntimeStatus(): Promise<Awaited<ReturnType<typeof buildRuntimeStatus>>>;
  getScan(scanId: string): Promise<ScanRun | null>;
  installAgentRules(input: InstallAgentRulesInput): Promise<InstallAgentRulesResult>;
  listGroups(): Promise<{ groups: GroupListItem[] }>;
  listHosts(): Promise<{ hosts: HostListItem[] }>;
  listManagedServices(): Promise<{ managedServices: ManagedServiceListItem[] }>;
  listMcpCalls(filter?: {
    managedServiceId?: string;
    agentName?: string;
    status?: string;
    limit?: number;
  }): Promise<{ mcpCalls: McpCallSummary[] }>;
  listServices(): Promise<{ services: Service[] }>;
  requestScanCancellation(scanId: string): Promise<ScanRun | null>;
  restartManagedService(input: RestartServiceInput): Promise<ManagedServiceOperationResult>;
  runDoctor(): Promise<Awaited<ReturnType<typeof buildRuntimeStatus>>>;
  runScan(input: CreateScanTaskInput): Promise<ScanExecutionResult>;
  startManagedService(input: StartServiceInput): Promise<ManagedServiceOperationResult>;
  stopManagedService(input: StopServiceInput): Promise<ManagedServiceOperationResult>;
}

interface ActiveScanTask {
  controller: AbortController;
  promise: Promise<void>;
}

function toMcpSummary(record: McpCallRecord): McpCallSummary {
  return {
    id: record.id,
    managedServiceId: record.managedServiceId,
    agentName: record.agentName,
    agentSessionId: record.agentSessionId,
    toolName: record.toolName,
    status: record.status,
    requestSummary: record.requestSummary,
    responseSummary: record.responseSummary,
    createdAt: record.createdAt
  };
}

function createScanId(): string {
  const timestamp = new Date().toISOString().replaceAll(/[-:.]/g, "").replace("T", "-").replace("Z", "");
  return `scan-${timestamp}-${randomUUID().slice(0, 8)}`;
}

function createQueuedScanRun(id: string, input: CreateScanTaskInput): ScanRun {
  const startedAt = new Date().toISOString();

  return {
    id,
    mode: input.mode,
    targets: input.targetCidrs ?? [],
    scannerBackend: input.scannerPreference === "builtin" ? "builtin" : "nmap",
    status: "pending",
    currentPhase: "queued",
    startedAt,
    finishedAt: null,
    cancelRequestedAt: null,
    progress: {
      current: 0,
      total: 4,
      percent: 0,
      message: "等待开始"
    },
    counts: {
      hostsDiscovered: 0,
      servicesDiscovered: 0,
      failures: 0
    },
    errorMessage: null
  };
}

function sortByCreatedDesc<T extends { createdAt: string }>(items: T[]): T[] {
  return items.sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

function sortByStartedDesc<T extends { startedAt: string | null }>(items: T[]): T[] {
  return items.sort(
    (left, right) => (right.startedAt ?? "").localeCompare(left.startedAt ?? "")
  );
}

export class LsmRuntime implements LsmRuntimeOperations {
  private readonly activeScans = new Map<string, ActiveScanTask>();

  constructor(private readonly rootDir = process.cwd()) {}

  async getRuntimeStatus() {
    return buildRuntimeStatus(this.rootDir);
  }

  async runDoctor() {
    return this.getRuntimeStatus();
  }

  async listHosts(): Promise<{ hosts: HostListItem[] }> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      const servicesByHost = new Map<string, Service[]>();

      for (const service of store.repositories.services.list()) {
        const items = servicesByHost.get(service.hostAddress) ?? [];
        items.push(service);
        servicesByHost.set(service.hostAddress, items);
      }

      const hosts = store.repositories.hosts.list().map((host) => {
        const services = sortByStartedDesc(
          [...(servicesByHost.get(host.address) ?? [])].map((service) => ({
            ...service,
            startedAt: service.lastSeen
          }))
        ).map(({ startedAt: _startedAt, ...service }) => service);

        return {
          ...host,
          services,
          serviceCount: services.length
        };
      });

      return {
        hosts: hosts.sort((left, right) => left.address.localeCompare(right.address))
      };
    } finally {
      store.close();
    }
  }

  async listServices(): Promise<{ services: Service[] }> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      return {
        services: sortByStartedDesc(
          store.repositories.services.list().map((service) => ({
            ...service,
            startedAt: service.lastSeen
          }))
        ).map(({ startedAt: _startedAt, ...service }) => service)
      };
    } finally {
      store.close();
    }
  }

  async listGroups(): Promise<{ groups: GroupListItem[] }> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      const servicesById = new Map(
        store.repositories.services.list().map((service) => [service.id, service] as const)
      );
      const groups = store.repositories.serviceGroups.list().map((group) => {
        const members = store.repositories.serviceGroupMembers.listByGroup(group.id);
        const services = members
          .sort((left, right) => left.sortOrder - right.sortOrder)
          .map((member) => servicesById.get(member.serviceId))
          .filter((service): service is Service => Boolean(service));

        return {
          ...group,
          services
        };
      });

      return {
        groups: groups.sort((left, right) => left.name.localeCompare(right.name))
      };
    } finally {
      store.close();
    }
  }

  async listManagedServices(): Promise<{ managedServices: ManagedServiceListItem[] }> {
    const manager = new ManagedServiceManager({ rootDir: this.rootDir });

    try {
      const listed = await manager.listServices();
      const managedServices = listed.managedServices.map((service) => ({
        ...service,
        lastMcpCall: manager.dataStore.repositories.mcpCallRecords.listByManagedService(service.id)[0]
          ? toMcpSummary(
              manager.dataStore.repositories.mcpCallRecords.listByManagedService(service.id)[0]!
            )
          : null
      }));

      return {
        managedServices: sortByStartedDesc(managedServices)
      };
    } finally {
      manager.close();
    }
  }

  async listMcpCalls(filter: {
    managedServiceId?: string;
    agentName?: string;
    status?: string;
    limit?: number;
  } = {}): Promise<{ mcpCalls: McpCallSummary[] }> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      const records = new Map<string, McpCallRecord>();
      const managedServiceIds = store.repositories.managedServices.list().map((service) => service.id);

      for (const serviceId of [null, ...managedServiceIds]) {
        for (const record of store.repositories.mcpCallRecords.listByManagedService(serviceId)) {
          records.set(record.id, record);
        }
      }

      let result = sortByCreatedDesc([...records.values()]).map(toMcpSummary);

      if (filter.managedServiceId) {
        result = result.filter((record) => record.managedServiceId === filter.managedServiceId);
      }
      if (filter.agentName) {
        result = result.filter((record) => record.agentName === filter.agentName);
      }
      if (filter.status) {
        result = result.filter((record) => record.status === filter.status);
      }
      if (typeof filter.limit === "number") {
        result = result.slice(0, filter.limit);
      }

      return { mcpCalls: result };
    } finally {
      store.close();
    }
  }

  async detectAgents(projectPath = this.rootDir): Promise<{ agents: AgentStatusItem[] }> {
    const targets = await detectAgentRuleTargets({ projectPath });
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      const checkedAt = new Date().toISOString();
      const agents = targets.map((target) => {
        const status: AgentStatusItem["status"] = target.hasManagedBlock
          ? "configured"
          : target.exists
            ? "detected"
            : "missing";

        store.repositories.agentIntegrations.save({
          id: `${target.agentName}:${target.path}`,
          agentName: target.agentName,
          configPath: target.path,
          status: status === "configured" ? "configured" : status === "detected" ? "detected" : "failed",
          managedBlockHash: target.managedBlockHash,
          lastCheckedAt: checkedAt
        });

        return {
          ...target,
          status,
          lastCheckedAt: checkedAt
        };
      });

      return { agents };
    } finally {
      store.close();
    }
  }

  async installAgentRules(input: InstallAgentRulesInput): Promise<InstallAgentRulesResult> {
    const detected = await detectAgentRuleTargets({
      projectPath: input.projectPath ?? this.rootDir
    });
    const selected = input.targetIds?.length
      ? detected.filter((target) => input.targetIds?.includes(target.id))
      : detected.filter((target) => target.exists || Boolean(input.createIfMissing));
    const writes: WriteAgentRuleBlockResult[] = [];

    for (const target of selected) {
      writes.push(
        await writeAgentRuleBlock({
          targetPath: target.path,
          createIfMissing: input.createIfMissing ?? false
        })
      );
    }

    await this.detectAgents(input.projectPath ?? this.rootDir);

    return {
      targets: selected,
      writes
    };
  }

  async runScan(input: CreateScanTaskInput): Promise<ScanExecutionResult> {
    return runScan({
      rootDir: this.rootDir,
      mode: input.mode,
      scannerPreference: input.scannerPreference,
      targetCidrs: input.targetCidrs,
      ports: input.ports
    });
  }

  async createScanTask(input: CreateScanTaskInput): Promise<CreateScanTaskResult> {
    const scanId = createScanId();
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      const scan = store.repositories.scanRuns.save(createQueuedScanRun(scanId, input));
      const controller = new AbortController();
      const promise = runScan({
        rootDir: this.rootDir,
        scanRunId: scanId,
        mode: input.mode,
        scannerPreference: input.scannerPreference,
        targetCidrs: input.targetCidrs,
        ports: input.ports,
        abortSignal: controller.signal
      })
        .then(() => undefined)
        .catch(() => undefined)
        .finally(() => {
          this.activeScans.delete(scanId);
        });

      this.activeScans.set(scanId, {
        controller,
        promise
      });

      return {
        scanId,
        scan
      };
    } finally {
      store.close();
    }
  }

  async getScan(scanId: string): Promise<ScanRun | null> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      return store.repositories.scanRuns.get(scanId);
    } finally {
      store.close();
    }
  }

  async requestScanCancellation(scanId: string): Promise<ScanRun | null> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      const run = store.repositories.scanRuns.get(scanId);

      if (!run) {
        return null;
      }

      if (["completed", "failed", "cancelled"].includes(run.status)) {
        return run;
      }

      const cancelRequestedAt = new Date().toISOString();
      const updated = store.repositories.scanRuns.save({
        ...run,
        cancelRequestedAt
      });
      this.activeScans.get(scanId)?.controller.abort(cancelRequestedAt);

      if (!this.activeScans.has(scanId) && updated.status === "pending") {
        return store.repositories.scanRuns.save({
          ...updated,
          status: "cancelled",
          finishedAt: cancelRequestedAt,
          errorMessage: "扫描已取消。"
        });
      }

      return updated;
    } finally {
      store.close();
    }
  }

  async startManagedService(input: StartServiceInput): Promise<ManagedServiceOperationResult> {
    const manager = new ManagedServiceManager({ rootDir: this.rootDir });

    try {
      return await manager.startService(input);
    } finally {
      manager.close();
    }
  }

  async stopManagedService(input: StopServiceInput): Promise<ManagedServiceOperationResult> {
    const manager = new ManagedServiceManager({ rootDir: this.rootDir });

    try {
      return await manager.stopService(input);
    } finally {
      manager.close();
    }
  }

  async restartManagedService(input: RestartServiceInput): Promise<ManagedServiceOperationResult> {
    const manager = new ManagedServiceManager({ rootDir: this.rootDir });

    try {
      return await manager.restartService(input);
    } finally {
      manager.close();
    }
  }
}
