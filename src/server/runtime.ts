import { randomUUID } from "node:crypto";
import { openSqliteDataStore } from "../db/index.js";
import type {
  AppConfig,
  Host,
  IconAsset,
  McpCallRecord,
  ScanMode,
  ScanRun,
  ScanRunStatus,
  ScannerBackend,
  Service,
  ServiceGroup
} from "../core/contracts.js";
import { mergeAppConfig } from "../core/defaults.js";
import {
  ensureAutoIconAsset,
  reconcileAllServiceIconAssets,
  readIconAssetContent,
  saveCustomIconAsset
} from "../core/icon-assets.js";
import { buildRuntimeStatus } from "../install/index.js";
import {
  detectAgentRuleTargets,
  type AgentRuleTarget,
  type WriteAgentRuleBlockResult,
  writeAgentRuleBlock
} from "../mcp/agent-rules.js";
import { readLogTail } from "../mcp/logs.js";
import type {
  ClaimExistingServiceInput,
  ManagedServiceOperationResult,
  ManagedServiceView,
  RegisterServiceIntentInput,
  RestartServiceInput,
  ServiceSelector,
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

export interface HostProcessSummary {
  port: number;
  processId: number | null;
  processName: string | null;
  processCommand: string | null;
  startedAt: string | null;
}

export interface HostDetailItem extends HostListItem {
  openPorts: number[];
  processes: HostProcessSummary[];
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

export interface BackgroundScanDispatchResult {
  action: "started" | "skipped";
  mode?: ScanMode;
  reason?: "scan-running" | "scan-pending";
  scanId?: string;
}

export interface ListScansResult {
  currentScan: ScanRun | null;
  queue: ScanRun[];
  recentScans: ScanRun[];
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

export interface UpdateServiceInput {
  displayName?: string | null;
  iconUrl?: string | null;
  iconSource?: Service["iconSource"];
}

export interface UploadedServiceIconResult {
  asset: IconAsset;
  service: Service;
}

export interface OpenServiceResult {
  service: Service;
  url: string;
  openedAt: string;
}

export interface CreateGroupInput {
  name: string;
  description?: string | null;
}

export interface UpdateGroupInput {
  name?: string;
  description?: string | null;
}

export interface ManagedServiceDetailResult {
  managedService: ManagedServiceView;
  recentMcpCalls: McpCallSummary[];
}

export interface ManagedServiceLogSummary {
  managedServiceId: string;
  stdout: string | null;
  stderr: string | null;
  maxLines: number;
  maxBytes: number;
}

export interface UpdateConfigInput {
  activeCidr?: string;
  scannerBackendPreference?: ScannerBackend;
  quickScanIntervalSeconds?: number;
  uiRefreshIntervalSeconds?: number;
  defaultPorts?: number[];
  tcpConnectTimeoutMs?: number;
  httpRequestTimeoutMs?: number;
  lanConcurrency?: number;
}

export interface IconAssetReconcileResult {
  servicesScanned: number;
  servicesMigrated: number;
  assetsRemoved: number;
}

export type ConfigUpdateListener = (config: AppConfig) => void;

export interface LsmRuntimeOperations {
  addServiceToGroup(groupId: string, serviceId: string): Promise<GroupListItem | null>;
  claimManagedService(input: ClaimExistingServiceInput): Promise<ManagedServiceOperationResult>;
  createGroup(input: CreateGroupInput): Promise<GroupListItem>;
  createScanTask(input: CreateScanTaskInput): Promise<CreateScanTaskResult>;
  deleteGroup(groupId: string): Promise<boolean>;
  detectAgents(projectPath?: string): Promise<{ agents: AgentStatusItem[] }>;
  getConfig(): Promise<AppConfig>;
  getHost(address: string): Promise<HostDetailItem | null>;
  getManagedService(managedServiceId: string): Promise<ManagedServiceDetailResult | null>;
  getManagedServiceLogs(
    managedServiceId: string,
    options?: { maxLines?: number; maxBytes?: number }
  ): Promise<ManagedServiceLogSummary | null>;
  getIconAssetContent(
    assetId: string
  ): Promise<{ asset: IconAsset; bytes: Buffer } | null>;
  reconcileIconAssets(): Promise<IconAssetReconcileResult>;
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
  listScans(limit?: number): Promise<ListScansResult>;
  listServices(): Promise<{ services: Service[] }>;
  openService(serviceId: string): Promise<OpenServiceResult | null>;
  registerManagedService(input: RegisterServiceIntentInput): Promise<ManagedServiceOperationResult>;
  releaseManagedService(selector: ServiceSelector): Promise<ManagedServiceOperationResult>;
  removeServiceFromGroup(groupId: string, serviceId: string): Promise<GroupListItem | null>;
  requestScanCancellation(scanId: string): Promise<ScanRun | null>;
  restartManagedService(input: RestartServiceInput): Promise<ManagedServiceOperationResult>;
  runDoctor(): Promise<Awaited<ReturnType<typeof buildRuntimeStatus>>>;
  runScan(input: CreateScanTaskInput): Promise<ScanExecutionResult>;
  startManagedService(input: StartServiceInput): Promise<ManagedServiceOperationResult>;
  stopManagedService(input: StopServiceInput): Promise<ManagedServiceOperationResult>;
  syncServiceAutoIcon(serviceId: string): Promise<Service | null>;
  uploadServiceIcon(serviceId: string, dataUrl: string): Promise<UploadedServiceIconResult | null>;
  updateConfig(input: UpdateConfigInput): Promise<AppConfig>;
  updateGroup(groupId: string, input: UpdateGroupInput): Promise<GroupListItem | null>;
  updateService(serviceId: string, input: UpdateServiceInput): Promise<Service | null>;
}

interface ActiveScanTask {
  controller: AbortController;
  promise: Promise<void>;
}

export interface LsmRuntimeDependencies {
  scanExecutor?: typeof runScan;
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

function sortByStartedAsc<T extends { startedAt: string | null }>(items: T[]): T[] {
  return items.sort(
    (left, right) => (left.startedAt ?? "").localeCompare(right.startedAt ?? "")
  );
}

function pickCurrentScan(scans: ScanRun[]): ScanRun | null {
  return scans.find((scan) => scan.status === "running")
    ?? scans.find((scan) => scan.status === "pending")
    ?? null;
}

function decideBackgroundScanMode(services: Service[]): ScanMode {
  return services.length > 0 ? "refresh" : "quick";
}

function buildHostServices(services: Service[]): Map<string, Service[]> {
  const servicesByHost = new Map<string, Service[]>();

  for (const service of services) {
    const items = servicesByHost.get(service.hostAddress) ?? [];
    items.push(service);
    servicesByHost.set(service.hostAddress, items);
  }

  return servicesByHost;
}

function sortServicesByLastSeen(services: Service[]): Service[] {
  return sortByStartedDesc(
    services.map((service) => ({
      ...service,
      startedAt: service.lastSeen
    }))
  ).map(({ startedAt: _startedAt, ...service }) => service);
}

function toHostListItems(hosts: Host[], services: Service[]): HostListItem[] {
  const servicesByHost = buildHostServices(services);

  return hosts.map((host) => {
    const hostServices = sortServicesByLastSeen(servicesByHost.get(host.address) ?? []);

    return {
      ...host,
      services: hostServices,
      serviceCount: hostServices.length
    };
  }).sort((left, right) => left.address.localeCompare(right.address));
}

function toHostProcesses(services: Service[]): HostProcessSummary[] {
  const processMap = new Map<string, HostProcessSummary>();

  for (const service of services) {
    if (service.processId === null && !service.processName && !service.processCommand) {
      continue;
    }

    const key = [
      service.port,
      service.processId ?? "none",
      service.processName ?? "none",
      service.processCommand ?? "none"
    ].join(":");

    if (!processMap.has(key)) {
      processMap.set(key, {
        port: service.port,
        processId: service.processId,
        processName: service.processName,
        processCommand: service.processCommand,
        startedAt: service.processStartedAt
      });
    }
  }

  return [...processMap.values()].sort((left, right) => left.port - right.port);
}

function createRestAgentContext() {
  return {
    agentName: "rest-api",
    agentSessionId: null,
    startedBy: "lsm-rest"
  };
}

export class LsmRuntime implements LsmRuntimeOperations {
  private readonly activeScans = new Map<string, ActiveScanTask>();
  private readonly configUpdateListeners = new Set<ConfigUpdateListener>();
  private readonly scanExecutor: typeof runScan;

  constructor(
    private readonly rootDir = process.cwd(),
    dependencies: LsmRuntimeDependencies = {}
  ) {
    this.scanExecutor = dependencies.scanExecutor ?? runScan;
  }

  async getRuntimeStatus() {
    return buildRuntimeStatus(this.rootDir);
  }

  async runDoctor() {
    return this.getRuntimeStatus();
  }

  async getConfig(): Promise<AppConfig> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      return store.repositories.appConfig.get();
    } finally {
      store.close();
    }
  }

  async updateConfig(input: UpdateConfigInput): Promise<AppConfig> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      const existing = store.repositories.appConfig.get();
      const now = new Date();
      const saved = store.repositories.appConfig.save(
        mergeAppConfig(
          {
            ...existing,
            ...input,
            createdAt: existing.createdAt,
            updatedAt: now.toISOString()
          },
          now
        )
      );
      for (const listener of this.configUpdateListeners) {
        listener(saved);
      }
      return saved;
    } finally {
      store.close();
    }
  }

  onConfigUpdated(listener: ConfigUpdateListener): () => void {
    this.configUpdateListeners.add(listener);
    return () => {
      this.configUpdateListeners.delete(listener);
    };
  }

  async listHosts(): Promise<{ hosts: HostListItem[] }> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      await reconcileAllServiceIconAssets(store);
      return {
        hosts: toHostListItems(
          store.repositories.hosts.list(),
          store.repositories.services.list()
        )
      };
    } finally {
      store.close();
    }
  }

  async getHost(address: string): Promise<HostDetailItem | null> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      await reconcileAllServiceIconAssets(store);
      const host = store.repositories.hosts.get(address);

      if (!host) {
        return null;
      }

      const services = sortServicesByLastSeen(
        store.repositories.services.list().filter((service) => service.hostAddress === address)
      );

      return {
        ...host,
        services,
        serviceCount: services.length,
        openPorts: [...new Set(services.map((service) => service.port))].sort((left, right) => left - right),
        processes: toHostProcesses(services)
      };
    } finally {
      store.close();
    }
  }

  async listServices(): Promise<{ services: Service[] }> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      await reconcileAllServiceIconAssets(store);
      return {
        services: sortServicesByLastSeen(store.repositories.services.list())
      };
    } finally {
      store.close();
    }
  }

  async listScans(limit = 20): Promise<ListScansResult> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      const scans = store.repositories.scanRuns.list(limit);
      const currentScan = pickCurrentScan(scans);

      return {
        currentScan,
        queue: sortByStartedAsc(
          scans.filter((scan) => scan.status === "pending" && scan.id !== currentScan?.id)
        ),
        recentScans: scans.filter((scan) => scan.id !== currentScan?.id && scan.status !== "pending")
      };
    } finally {
      store.close();
    }
  }

  async updateService(serviceId: string, input: UpdateServiceInput): Promise<Service | null> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      const existing = store.repositories.services.get(serviceId);
      if (!existing) {
        return null;
      }

      const preferences: {
        displayName?: string | null;
        iconUrl?: string | null;
        iconSource?: Service["iconSource"];
      } = {};

      if (input.displayName !== undefined) {
        preferences.displayName = input.displayName;
      }
      if (input.iconUrl !== undefined) {
        preferences.iconUrl = input.iconUrl;
      }
      if (input.iconSource !== undefined) {
        preferences.iconSource = input.iconSource;
      }

      const updatedService = store.repositories.services.updateUserPreferences(serviceId, preferences);

      if (
        existing.managedBy === "lsm-mcp" &&
        existing.serviceName &&
        input.displayName !== undefined
      ) {
        const managedService = store.repositories.managedServices
          .list()
          .find((candidate) => candidate.serviceId === serviceId);

        if (managedService) {
          store.repositories.managedServices.save({
            ...managedService,
            displayName: input.displayName,
            lastActivityAt: new Date().toISOString()
          });
        }
      }

      return updatedService;
    } finally {
      store.close();
    }
  }

  async uploadServiceIcon(
    serviceId: string,
    dataUrl: string
  ): Promise<UploadedServiceIconResult | null> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      const existing = store.repositories.services.get(serviceId);

      if (!existing) {
        return null;
      }

      if (existing.iconSource === "auto") {
        try {
          await ensureAutoIconAsset(store, existing);
        } catch {
          // 自定义图标上传不应因为自动图标缓存失败而中断。
        }
      }

      const saved = await saveCustomIconAsset(store, serviceId, dataUrl);
      const service = store.repositories.services.updateUserPreferences(serviceId, {
        iconSource: "custom",
        iconUrl: saved.publicUrl
      });

      if (!service) {
        return null;
      }

      return {
        asset: saved.asset,
        service
      };
    } finally {
      store.close();
    }
  }

  async syncServiceAutoIcon(serviceId: string): Promise<Service | null> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      const service = store.repositories.services.get(serviceId);

      if (!service) {
        return null;
      }

      let synced = await ensureAutoIconAsset(store, service);
      if (!synced && /^https?:\/\//.test(service.url)) {
        const fallbackService = {
          ...service,
          iconUrl: new URL("/favicon.ico", service.url).toString()
        };
        synced = await ensureAutoIconAsset(store, fallbackService);
      }
      if (!synced) {
        return service;
      }

      return store.repositories.services.updateUserPreferences(serviceId, {
        iconSource: "auto",
        iconUrl: synced.publicUrl
      });
    } finally {
      store.close();
    }
  }

  async getIconAssetContent(
    assetId: string
  ): Promise<{ asset: IconAsset; bytes: Buffer } | null> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      try {
        return await readIconAssetContent(store, assetId);
      } catch {
        return null;
      }
    } finally {
      store.close();
    }
  }

  async reconcileIconAssets(): Promise<IconAssetReconcileResult> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      return await reconcileAllServiceIconAssets(store);
    } finally {
      store.close();
    }
  }

  async openService(serviceId: string): Promise<OpenServiceResult | null> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      const openedAt = new Date().toISOString();
      const service = store.repositories.services.updateUserPreferences(serviceId, {
        lastOpenedAt: openedAt
      });

      if (!service) {
        return null;
      }

      return {
        service,
        url: service.url,
        openedAt
      };
    } finally {
      store.close();
    }
  }

  async listGroups(): Promise<{ groups: GroupListItem[] }> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      await reconcileAllServiceIconAssets(store);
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

  async createGroup(input: CreateGroupInput): Promise<GroupListItem> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      const timestamp = new Date().toISOString();
      const groupId = randomUUID();
      store.repositories.serviceGroups.save({
        id: groupId,
        name: input.name,
        description: input.description ?? null,
        createdAt: timestamp,
        updatedAt: timestamp
      });

      return (await this.listGroups()).groups.find((group) => group.id === groupId)!;
    } finally {
      store.close();
    }
  }

  async updateGroup(groupId: string, input: UpdateGroupInput): Promise<GroupListItem | null> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      const existing = store.repositories.serviceGroups.get(groupId);

      if (!existing) {
        return null;
      }

      store.repositories.serviceGroups.save({
        ...existing,
        name: input.name ?? existing.name,
        description: input.description === undefined ? existing.description : input.description,
        updatedAt: new Date().toISOString()
      });

      return (await this.listGroups()).groups.find((group) => group.id === groupId) ?? null;
    } finally {
      store.close();
    }
  }

  async deleteGroup(groupId: string): Promise<boolean> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      return store.repositories.serviceGroups.delete(groupId);
    } finally {
      store.close();
    }
  }

  async addServiceToGroup(groupId: string, serviceId: string): Promise<GroupListItem | null> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      const group = store.repositories.serviceGroups.get(groupId);
      const service = store.repositories.services.get(serviceId);

      if (!group || !service) {
        return null;
      }

      const existingMembers = store.repositories.serviceGroupMembers.listByGroup(groupId);

      if (!existingMembers.some((member) => member.serviceId === serviceId)) {
        store.repositories.serviceGroupMembers.replaceMembers(groupId, [
          ...existingMembers,
          {
            groupId,
            serviceId,
            sortOrder: existingMembers.length,
            createdAt: new Date().toISOString()
          }
        ]);
      }

      return (await this.listGroups()).groups.find((item) => item.id === groupId) ?? null;
    } finally {
      store.close();
    }
  }

  async removeServiceFromGroup(groupId: string, serviceId: string): Promise<GroupListItem | null> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });

    try {
      const group = store.repositories.serviceGroups.get(groupId);

      if (!group) {
        return null;
      }

      const remainingMembers = store.repositories.serviceGroupMembers
        .listByGroup(groupId)
        .filter((member) => member.serviceId !== serviceId)
        .map((member, index) => ({
          ...member,
          sortOrder: index
        }));

      store.repositories.serviceGroupMembers.replaceMembers(groupId, remainingMembers);
      return (await this.listGroups()).groups.find((item) => item.id === groupId) ?? null;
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

  async getManagedService(managedServiceId: string): Promise<ManagedServiceDetailResult | null> {
    const manager = new ManagedServiceManager({ rootDir: this.rootDir });

    try {
      const status = await manager.getServiceStatus({ managedServiceId });

      if (status.status === "not_found" || !status.managedService) {
        return null;
      }

      const recentMcpCalls = manager.dataStore.repositories.mcpCallRecords
        .listByManagedService(managedServiceId)
        .slice(0, 20)
        .map(toMcpSummary);

      return {
        managedService: status.managedService,
        recentMcpCalls
      };
    } finally {
      manager.close();
    }
  }

  async getManagedServiceLogs(
    managedServiceId: string,
    options: { maxLines?: number; maxBytes?: number } = {}
  ): Promise<ManagedServiceLogSummary | null> {
    const manager = new ManagedServiceManager({ rootDir: this.rootDir });

    try {
      const status = await manager.getServiceStatus({ managedServiceId });

      if (status.status === "not_found" || !status.managedService) {
        return null;
      }

      const maxLines = options.maxLines ?? 20;
      const maxBytes = options.maxBytes ?? 4096;

      return {
        managedServiceId,
        stdout: await readLogTail(status.managedService.logPaths.stdout, { maxLines, maxBytes }),
        stderr: await readLogTail(status.managedService.logPaths.stderr, { maxLines, maxBytes }),
        maxLines,
        maxBytes
      };
    } finally {
      manager.close();
    }
  }

  async registerManagedService(
    input: RegisterServiceIntentInput
  ): Promise<ManagedServiceOperationResult> {
    const manager = new ManagedServiceManager({ rootDir: this.rootDir });

    try {
      return await manager.registerServiceIntent(input);
    } finally {
      manager.close();
    }
  }

  async claimManagedService(
    input: ClaimExistingServiceInput
  ): Promise<ManagedServiceOperationResult> {
    const manager = new ManagedServiceManager({ rootDir: this.rootDir });

    try {
      return await manager.claimExistingService(input);
    } finally {
      manager.close();
    }
  }

  async releaseManagedService(
    selector: ServiceSelector
  ): Promise<ManagedServiceOperationResult> {
    const manager = new ManagedServiceManager({ rootDir: this.rootDir });

    try {
      return await manager.releaseService(selector);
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
    return this.scanExecutor({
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
      const promise = this.scanExecutor({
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

  async scheduleBackgroundScan(): Promise<BackgroundScanDispatchResult> {
    const store = openSqliteDataStore({ rootDir: this.rootDir });
    let mode: ScanMode;

    try {
      const currentScan = pickCurrentScan(store.repositories.scanRuns.list(20));

      if (currentScan?.status === "running") {
        return {
          action: "skipped",
          reason: "scan-running"
        };
      }

      if (currentScan?.status === "pending") {
        if (this.activeScans.has(currentScan.id)) {
          return {
            action: "skipped",
            reason: "scan-pending"
          };
        }

        const cancelledAt = new Date().toISOString();
        store.repositories.scanRuns.save({
          ...currentScan,
          status: "cancelled",
          finishedAt: cancelledAt,
          cancelRequestedAt: currentScan.cancelRequestedAt ?? cancelledAt,
          errorMessage: "后台调度清理遗留排队任务。"
        });
      }

      mode = decideBackgroundScanMode(store.repositories.services.list());
    } finally {
      store.close();
    }

    const result = await this.createScanTask({ mode });

    return {
      action: "started",
      mode,
      scanId: result.scanId
    };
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
