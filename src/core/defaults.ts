import type { AppConfig } from "./contracts.js";

export const DEFAULT_COMMON_WEB_PORTS = [
  80, 443, 3000, 3001, 5000, 5173, 5174, 8000, 8080, 8081, 8443, 9000, 9090,
  18080, 18081
] as const;

export const DEFAULT_PANEL_PORT = 3210;
export const DEFAULT_PANEL_HOST = "127.0.0.1";

export function createDefaultAppConfig(now = new Date()): AppConfig {
  const timestamp = now.toISOString();

  return {
    id: "default",
    activeCidr: "127.0.0.1/32",
    scannerBackendPreference: "auto",
    quickScanIntervalSeconds: 600,
    uiRefreshIntervalSeconds: 10,
    defaultPorts: [...DEFAULT_COMMON_WEB_PORTS],
    tcpConnectTimeoutMs: 800,
    httpRequestTimeoutMs: 1500,
    lanConcurrency: 128,
    createdAt: timestamp,
    updatedAt: timestamp
  };
}

export function mergeAppConfig(
  value: Partial<AppConfig>,
  now = new Date()
): AppConfig {
  const defaults = createDefaultAppConfig(now);

  return {
    ...defaults,
    ...value,
    id: "default",
    defaultPorts: Array.isArray(value.defaultPorts)
      ? [...value.defaultPorts]
      : defaults.defaultPorts
  };
}
