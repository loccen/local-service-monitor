export type ScannerBackend = "auto" | "nmap" | "builtin";
export type ScanMode = "quick" | "full" | "refresh";
export type HostStatus = "online" | "offline" | "unknown";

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
  installDecision: "accepted" | "declined" | "unknown";
  checkedAt: string;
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

