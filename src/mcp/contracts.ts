import type {
  ManagedService,
  McpCallStatus,
  Service
} from "../core/contracts.js";

export type NextAction =
  | "reuse_existing"
  | "retry_with_new_port"
  | "claim_existing";

export interface AgentContext {
  agentName: string;
  agentSessionId?: string | null;
  startedBy?: string | null;
}

export interface ServiceSelector {
  managedServiceId?: string;
  projectPath?: string;
  serviceName?: string;
}

export interface ManagedServiceLogPaths {
  directory: string;
  stdout: string;
  stderr: string;
}

export interface ManagedServiceView extends ManagedService {
  logPaths: ManagedServiceLogPaths;
}

export interface DiscoveredServiceView extends Service {
  source: "discovered";
}

export interface OccupiedServiceInfo {
  source: "managed" | "discovered" | "unknown";
  managedServiceId: string | null;
  serviceId: string | null;
  displayName: string | null;
  serviceName: string | null;
  projectPath: string | null;
  pid: number | null;
  port: number;
  url: string | null;
  healthCheckUrl: string | null;
  logPath: string | null;
  stdoutTail: string | null;
  stderrTail: string | null;
  bindAddress: string | null;
  command: string | null;
  sameProject: boolean;
  sameService: boolean;
}

export interface RegisterServiceIntentInput {
  projectPath: string;
  serviceName: string;
  displayName?: string | null;
  command: string;
  cwd?: string;
  env?: Record<string, string>;
  desiredPort?: number | null;
  url?: string | null;
  healthCheckUrl?: string | null;
  agent: AgentContext;
}

export interface StartServiceInput extends RegisterServiceIntentInput {
  managedServiceId?: string;
}

export interface ClaimExistingServiceInput extends RegisterServiceIntentInput {
  managedServiceId?: string;
  pid?: number | null;
  actualPort?: number | null;
}

export interface StopServiceInput extends ServiceSelector {
  signal?: NodeJS.Signals;
}

export interface RestartServiceInput extends ServiceSelector {
  command?: string;
  cwd?: string;
  env?: Record<string, string>;
  desiredPort?: number | null;
  url?: string | null;
  healthCheckUrl?: string | null;
  displayName?: string | null;
  agent: AgentContext;
}

export interface ManagedServiceOperationResult {
  status: McpCallStatus;
  message: string;
  managedService: ManagedServiceView | null;
  requestedPort?: number | null;
  occupiedBy?: OccupiedServiceInfo | null;
  nextActions?: NextAction[];
}

export interface ListServicesResult {
  status: "ok";
  managedServices: ManagedServiceView[];
  discoveredServices: DiscoveredServiceView[];
}
