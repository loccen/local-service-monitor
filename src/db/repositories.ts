import type {
  AgentIntegration,
  AppConfig,
  EnvironmentCheck,
  Host,
  IconAsset,
  ManagedService,
  McpCallRecord,
  ScanRun,
  Service,
  ServiceGroup,
  ServiceGroupMember
} from "../core/contracts.js";
import type { RuntimePaths } from "../core/paths.js";

export interface ServiceUserPreferences {
  displayName?: string | null;
  iconUrl?: string | null;
  iconSource?: Service["iconSource"];
  lastOpenedAt?: string | null;
}

export interface AppConfigRepository {
  find(): AppConfig | null;
  get(): AppConfig;
  save(config: AppConfig): AppConfig;
}

export interface EnvironmentCheckRepository {
  list(): EnvironmentCheck[];
  replaceAll(checks: EnvironmentCheck[]): EnvironmentCheck[];
  upsert(check: EnvironmentCheck): EnvironmentCheck;
}

export interface HostRepository {
  list(): Host[];
  get(address: string): Host | null;
  upsertDiscoveredHost(host: Host): Host;
}

export interface ServiceRepository {
  list(): Service[];
  get(id: string): Service | null;
  upsertDiscoveredService(service: Service): Service;
  updateUserPreferences(
    serviceId: string,
    preferences: ServiceUserPreferences
  ): Service | null;
}

export interface ServiceGroupRepository {
  get(id: string): ServiceGroup | null;
  list(): ServiceGroup[];
  save(group: ServiceGroup): ServiceGroup;
  delete(id: string): boolean;
}

export interface ServiceGroupMemberRepository {
  listByGroup(groupId: string): ServiceGroupMember[];
  replaceMembers(groupId: string, members: ServiceGroupMember[]): ServiceGroupMember[];
}

export interface IconAssetRepository {
  delete(id: string): boolean;
  get(id: string): IconAsset | null;
  list(): IconAsset[];
  listByService(serviceId: string | null): IconAsset[];
  save(asset: IconAsset): IconAsset;
}

export interface ScanRunRepository {
  list(limit?: number): ScanRun[];
  get(id: string): ScanRun | null;
  getLatestFinished(): ScanRun | null;
  getRunning(): ScanRun | null;
  save(run: ScanRun): ScanRun;
}

export interface ManagedServiceRepository {
  list(): ManagedService[];
  get(id: string): ManagedService | null;
  save(service: ManagedService): ManagedService;
  delete(id: string): boolean;
}

export interface McpCallRecordRepository {
  listByManagedService(managedServiceId: string | null): McpCallRecord[];
  save(record: McpCallRecord): McpCallRecord;
}

export interface AgentIntegrationRepository {
  list(): AgentIntegration[];
  save(integration: AgentIntegration): AgentIntegration;
}

export interface RepositoryBundle {
  agentIntegrations: AgentIntegrationRepository;
  appConfig: AppConfigRepository;
  environmentChecks: EnvironmentCheckRepository;
  hosts: HostRepository;
  iconAssets: IconAssetRepository;
  managedServices: ManagedServiceRepository;
  mcpCallRecords: McpCallRecordRepository;
  scanRuns: ScanRunRepository;
  serviceGroupMembers: ServiceGroupMemberRepository;
  serviceGroups: ServiceGroupRepository;
  services: ServiceRepository;
}

export interface DataStore {
  close(): void;
  paths: RuntimePaths;
  repositories: RepositoryBundle;
}
