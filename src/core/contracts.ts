export type ScannerBackend = "auto" | "nmap" | "builtin";
export type ScanMode = "quick" | "full" | "refresh";
export type HostStatus = "online" | "offline" | "unknown";
export type ServiceProtocol = "http" | "https";
export type ServiceStatus = "online" | "offline" | "unknown";
export type ServiceIconSource = "auto" | "custom" | "none";
export type ServiceManagedBy = "scan" | "lsm-mcp" | "manual";
export type EnvironmentInstallDecision = "accepted" | "declined" | "unknown";
export type ScanBackend = Exclude<ScannerBackend, "auto">;
export type ScanRunStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "cancelled";
export type IconAssetSource = "auto-favicon" | "custom-upload";
export type ManagedServiceStatus =
  | "registered"
  | "starting"
  | "running"
  | "stopped"
  | "failed"
  | "orphaned";
export type HealthStatus = "passing" | "failing" | "unknown";
export type McpCallStatus =
  | "ok"
  | "started"
  | "stopped"
  | "restarted"
  | "claimed"
  | "released"
  | "already_running"
  | "port_conflict"
  | "not_found"
  | "failed";
export type AgentIntegrationStatus =
  | "detected"
  | "configured"
  | "skipped"
  | "failed";

export interface AppConfig {
  id: "default";
  activeCidr: string;
  scannerBackendPreference: ScannerBackend;
  quickScanIntervalSeconds: number;
  uiRefreshIntervalSeconds: number;
  defaultPorts: number[];
  tcpConnectTimeoutMs: number;
  httpRequestTimeoutMs: number;
  lanConcurrency: number;
  createdAt: string;
  updatedAt: string;
}

export interface EnvironmentCheck {
  id: string;
  dependencyName: string;
  available: boolean;
  version: string | null;
  executablePath: string | null;
  installDecision: EnvironmentInstallDecision;
  checkedAt: string;
}

export interface Host {
  address: string;
  hostname: string | null;
  aliases: string[];
  mac: string | null;
  vendor: string | null;
  osName: string | null;
  osVersion: string | null;
  sources: string[];
  lastStatus: HostStatus;
  firstSeen: string;
  lastSeen: string;
}

export interface Service {
  id: string;
  hostAddress: string;
  port: number;
  protocol: ServiceProtocol;
  url: string;
  displayName: string | null;
  statusCode: number | null;
  title: string | null;
  serverHeader: string | null;
  serviceType: string | null;
  confidence: number;
  evidence: string | null;
  sources: string[];
  bindAddress: string | null;
  processName: string | null;
  processCommand: string | null;
  processStartedAt: string | null;
  iconUrl: string | null;
  iconSource: ServiceIconSource;
  firstSeen: string;
  lastSeen: string;
  lastOpenedAt: string | null;
  lastStatus: ServiceStatus;
  managedBy: ServiceManagedBy;
  projectPath: string | null;
  serviceName: string | null;
  processId: number | null;
  desiredPort: number | null;
  healthCheckUrl: string | null;
}

export interface ServiceGroup {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceGroupMember {
  groupId: string;
  serviceId: string;
  sortOrder: number;
  createdAt: string;
}

export interface IconAsset {
  id: string;
  serviceId: string | null;
  source: IconAssetSource;
  sourceUrl: string | null;
  localPath: string;
  mimeType: string;
  hash: string;
  createdAt: string;
}

export interface ScanRunProgress {
  current: number;
  total: number;
  percent: number;
  message: string | null;
}

export interface ScanRunCounts {
  hostsDiscovered: number;
  servicesDiscovered: number;
  failures: number;
}

export interface ScanRun {
  id: string;
  mode: ScanMode;
  targets: string[];
  scannerBackend: ScanBackend;
  status: ScanRunStatus;
  currentPhase: string;
  startedAt: string;
  finishedAt: string | null;
  cancelRequestedAt: string | null;
  progress: ScanRunProgress | null;
  counts: ScanRunCounts | null;
  errorMessage: string | null;
}

export interface ManagedService {
  id: string;
  serviceId: string | null;
  projectPath: string;
  serviceName: string;
  displayName: string | null;
  command: string;
  cwd: string;
  envKeys: string[];
  desiredPort: number | null;
  actualPort: number | null;
  pid: number | null;
  status: ManagedServiceStatus;
  healthStatus: HealthStatus;
  healthStatusCode: number | null;
  url: string | null;
  healthCheckUrl: string | null;
  logPath: string;
  stdoutTail: string | null;
  stderrTail: string | null;
  agentName: string;
  agentSessionId: string | null;
  startedBy: string | null;
  startedAt: string | null;
  stoppedAt: string | null;
  lastHealthCheckAt: string | null;
  lastStatusChangedAt: string | null;
  lastActivityAt: string | null;
  lastHeartbeatAt: string | null;
}

export interface McpCallRecord {
  id: string;
  managedServiceId: string | null;
  agentName: string;
  agentSessionId: string | null;
  toolName: string;
  status: McpCallStatus;
  requestSummary: string;
  responseSummary: string;
  responseJson: Record<string, unknown> | null;
  createdAt: string;
}

export interface AgentIntegration {
  id: string;
  agentName: string;
  configPath: string;
  status: AgentIntegrationStatus;
  managedBlockHash: string | null;
  lastCheckedAt: string;
}

export interface RuntimeStatus {
  activeCidr: string;
  backendPreference: ScannerBackend;
  lastScanAt: string | null;
  runningScan: {
    mode: ScanMode;
    phase: string;
  } | null;
  environmentChecks: EnvironmentCheck[];
}
