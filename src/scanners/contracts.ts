import type { NetworkInterfaceInfo } from "node:os";
import type {
  Host,
  ScanBackend,
  ScanMode,
  ScanRun,
  Service,
  ServiceProtocol
} from "../core/contracts.js";
import type { DataStore } from "../db/index.js";
import type { CommandRunner } from "./system.js";

export interface RouteNetwork {
  interfaceName: string;
  address: string;
  cidr: string;
  prefixLength: number;
  netmask: string;
}

export interface LocalListeningPort {
  bindAddress: string;
  port: number;
  processId: number;
  processName: string;
}

export interface DiscoveredHost {
  address: string;
  hostname: string | null;
  aliases: string[];
  mac: string | null;
  vendor: string | null;
  source: string;
  isLocal?: boolean;
}

export interface OpenPortRecord {
  address: string;
  port: number;
  source: string;
  sources?: string[];
  pathHint?: string | null;
  hostname?: string | null;
  bindAddress?: string | null;
  processId?: number | null;
  processName?: string | null;
  processCommand?: string | null;
  preferredProtocol?: ServiceProtocol | null;
  serviceHint?: string | null;
  serviceProduct?: string | null;
}

export interface PathProbeSummary {
  path: string;
  statusCode: number | null;
  matched: boolean;
  note: string | null;
}

export interface DetectedServiceRecord {
  address: string;
  port: number;
  protocol: ServiceProtocol;
  url: string;
  statusCode: number | null;
  title: string | null;
  serverHeader: string | null;
  serviceType: string | null;
  confidence: number;
  evidence: string | null;
  iconUrl: string | null;
  source: string;
  sources: string[];
  bindAddress: string | null;
  processId: number | null;
  processName: string | null;
  processCommand: string | null;
  pathProbes: PathProbeSummary[];
}

export interface MdnsDiscoveryResult {
  hosts: DiscoveredHost[];
  openPorts: OpenPortRecord[];
}

export interface MdnsDiscovery {
  discover(
    targetCidrs: string[],
    abortSignal?: AbortSignal
  ): Promise<MdnsDiscoveryResult>;
}

export interface ScannerContext {
  mode: ScanMode;
  tcpConnectTimeoutMs: number;
  httpRequestTimeoutMs: number;
  lanConcurrency: number;
  discoveryPorts: number[];
}

export interface ServiceScanner {
  readonly backend: ScanBackend;
  discoverHosts(
    targetCidrs: string[],
    context: ScannerContext
  ): Promise<DiscoveredHost[]>;
  scanPorts(
    targets: string[],
    ports: number[],
    context: ScannerContext
  ): Promise<OpenPortRecord[]>;
  detectServices(
    openPorts: OpenPortRecord[],
    context: ScannerContext
  ): Promise<DetectedServiceRecord[]>;
}

export interface ScanRequest {
  scanRunId?: string;
  mode: ScanMode;
  scannerPreference?: ScanBackend | "auto";
  targetCidrs?: string[];
  ports?: number[];
  rootDir?: string;
  store?: DataStore;
  commandRunner?: CommandRunner;
  networkInterfacesProvider?: () => NodeJS.Dict<NetworkInterfaceInfo[]>;
  now?: () => Date;
  abortSignal?: AbortSignal;
  mdnsDiscovery?: MdnsDiscovery;
}

export interface ScanExecutionResult {
  backendUsed: ScanBackend;
  fallbackReason: string | null;
  ports: number[];
  run: ScanRun;
  services: Service[];
  hosts: Host[];
  targetCidrs: string[];
}
