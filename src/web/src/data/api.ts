import type {
  AppConfig,
  Host,
  ScanRun,
  ManagedService,
  McpCallStatus,
  RuntimeStatus,
  ScanMode,
  Service,
  ServiceGroup
} from "../../../core/contracts";

export interface ApiHost extends Host {
  services: Service[];
  serviceCount: number;
}

export interface ApiGroup extends ServiceGroup {
  services: Service[];
}

export interface ApiMcpCall {
  id: string;
  managedServiceId: string | null;
  agentName: string;
  agentSessionId: string | null;
  toolName: string;
  status: McpCallStatus;
  requestSummary: string;
  responseSummary: string;
  createdAt: string;
}

export interface ApiManagedServiceLogPaths {
  directory: string;
  stdout: string;
  stderr: string;
}

export interface ApiManagedService extends ManagedService {
  logPaths: ApiManagedServiceLogPaths;
  lastMcpCall: ApiMcpCall | null;
}

export interface ApiManagedServiceOperationResult {
  status: string;
  message: string;
  managedService: ApiManagedService | null;
}

export interface ApiScansResponse {
  currentScan: ScanRun | null;
  queue: ScanRun[];
  recentScans: ScanRun[];
}

interface ApiErrorPayload {
  message?: string;
  status?: string;
}

async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let payload: ApiErrorPayload | null = null;

    try {
      payload = (await response.json()) as ApiErrorPayload;
    } catch {
      payload = null;
    }

    throw new Error(payload?.message ?? payload?.status ?? `请求失败：${response.status}`);
  }

  return (await response.json()) as T;
}

async function sendJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  return readJson<T>(
    await fetch(url, {
      ...init,
      headers: {
        "content-type": "application/json",
        ...(init.headers ?? {})
      }
    })
  );
}

export async function getRuntimeStatus(signal: AbortSignal): Promise<RuntimeStatus> {
  return readJson<RuntimeStatus>(await fetch("/api/runtime/status", { signal }));
}

export async function getConfig(signal: AbortSignal): Promise<AppConfig> {
  return readJson<AppConfig>(await fetch("/api/config", { signal }));
}

export async function updateConfig(
  input: {
    activeCidr?: string;
    scannerBackendPreference?: AppConfig["scannerBackendPreference"];
    quickScanIntervalSeconds?: number;
    uiRefreshIntervalSeconds?: number;
    defaultPorts?: number[];
    tcpConnectTimeoutMs?: number;
    httpRequestTimeoutMs?: number;
    lanConcurrency?: number;
  }
): Promise<AppConfig> {
  return sendJson<AppConfig>("/api/config", {
    method: "PATCH",
    body: JSON.stringify(input)
  });
}

export async function listHosts(signal: AbortSignal): Promise<{ hosts: ApiHost[] }> {
  return readJson<{ hosts: ApiHost[] }>(await fetch("/api/hosts", { signal }));
}

export async function listServices(signal: AbortSignal): Promise<{ services: Service[] }> {
  return readJson<{ services: Service[] }>(await fetch("/api/services", { signal }));
}

export async function listGroups(signal: AbortSignal): Promise<{ groups: ApiGroup[] }> {
  return readJson<{ groups: ApiGroup[] }>(await fetch("/api/groups", { signal }));
}

export async function listManagedServices(
  signal: AbortSignal
): Promise<{ managedServices: ApiManagedService[] }> {
  return readJson<{ managedServices: ApiManagedService[] }>(
    await fetch("/api/managed-services", { signal })
  );
}

export async function listMcpCalls(
  signal: AbortSignal,
  input: { limit?: number; managedServiceId?: string } = {}
): Promise<{ mcpCalls: ApiMcpCall[] }> {
  const search = new URLSearchParams();

  if (typeof input.limit === "number") {
    search.set("limit", String(input.limit));
  }
  if (input.managedServiceId) {
    search.set("managedServiceId", input.managedServiceId);
  }

  const query = search.toString();
  const url = query.length > 0 ? `/api/mcp-calls?${query}` : "/api/mcp-calls";

  return readJson<{ mcpCalls: ApiMcpCall[] }>(await fetch(url, { signal }));
}

export async function createScanTask(mode: ScanMode): Promise<{ scanId: string }> {
  return sendJson<{ scanId: string }>("/api/scans", {
    method: "POST",
    body: JSON.stringify({ mode })
  });
}

export async function listScans(
  signal: AbortSignal,
  input: { limit?: number } = {}
): Promise<ApiScansResponse> {
  const search = new URLSearchParams();
  if (typeof input.limit === "number") {
    search.set("limit", String(input.limit));
  }

  const query = search.toString();
  const url = query ? `/api/scans?${query}` : "/api/scans";

  return readJson<ApiScansResponse>(await fetch(url, { signal }));
}

export async function cancelScan(scanId: string): Promise<{ scan: ScanRun }> {
  return sendJson<{ scan: ScanRun }>(`/api/scans/${encodeURIComponent(scanId)}/cancel`, {
    method: "POST",
    body: JSON.stringify({})
  });
}

export async function updateService(
  serviceId: string,
  input: {
    displayName?: string | null;
    iconUrl?: string | null;
    iconSource?: Service["iconSource"];
  }
): Promise<{ service: Service }> {
  return sendJson<{ service: Service }>(`/api/services/${encodeURIComponent(serviceId)}`, {
    method: "PATCH",
    body: JSON.stringify(input)
  });
}

export async function uploadServiceIcon(
  serviceId: string,
  dataUrl: string
): Promise<{ service: Service }> {
  const result = await sendJson<{ service: Service } | { service: Service; asset: unknown }>(
    `/api/services/${encodeURIComponent(serviceId)}/icon-upload`,
    {
      method: "POST",
      body: JSON.stringify({ dataUrl })
    }
  );

  return {
    service: result.service
  };
}

export async function syncServiceAutoIcon(
  serviceId: string
): Promise<{ service: Service }> {
  return sendJson<{ service: Service }>(
    `/api/services/${encodeURIComponent(serviceId)}/icon-sync-auto`,
    {
      method: "POST",
      body: JSON.stringify({})
    }
  );
}

export async function updateGroup(
  groupId: string,
  input: {
    name?: string;
    description?: string | null;
  }
): Promise<{ group: ApiGroup }> {
  return sendJson<{ group: ApiGroup }>(`/api/groups/${encodeURIComponent(groupId)}`, {
    method: "PATCH",
    body: JSON.stringify(input)
  });
}

export async function addServiceToGroup(
  groupId: string,
  serviceId: string
): Promise<{ group: ApiGroup }> {
  return sendJson<{ group: ApiGroup }>(`/api/groups/${encodeURIComponent(groupId)}/services`, {
    method: "POST",
    body: JSON.stringify({ serviceId })
  });
}

export async function removeServiceFromGroup(
  groupId: string,
  serviceId: string
): Promise<{ group: ApiGroup }> {
  return sendJson<{ group: ApiGroup }>(
    `/api/groups/${encodeURIComponent(groupId)}/services/${encodeURIComponent(serviceId)}`,
    {
      method: "DELETE",
      body: JSON.stringify({})
    }
  );
}

export async function registerManagedService(input: {
  projectPath: string;
  serviceName: string;
  displayName?: string | null;
  command: string;
  cwd?: string;
  desiredPort?: number | null;
  url?: string | null;
  healthCheckUrl?: string | null;
  env?: Record<string, string>;
}): Promise<ApiManagedServiceOperationResult> {
  return sendJson<ApiManagedServiceOperationResult>("/api/managed-services", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export async function claimManagedService(
  managedServiceId: string,
  input: {
    projectPath: string;
    serviceName: string;
    displayName?: string | null;
    command: string;
    cwd?: string;
    desiredPort?: number | null;
    actualPort?: number | null;
    url?: string | null;
    healthCheckUrl?: string | null;
    pid?: number | null;
    env?: Record<string, string>;
  }
): Promise<ApiManagedServiceOperationResult> {
  return sendJson<ApiManagedServiceOperationResult>(
    `/api/managed-services/${encodeURIComponent(managedServiceId)}/claim`,
    {
      method: "POST",
      body: JSON.stringify(input)
    }
  );
}

export async function startManagedService(
  managedServiceId: string
): Promise<ApiManagedServiceOperationResult> {
  return sendJson<ApiManagedServiceOperationResult>(
    `/api/managed-services/${encodeURIComponent(managedServiceId)}/start`,
    {
      method: "POST",
      body: JSON.stringify({})
    }
  );
}

export async function stopManagedService(
  managedServiceId: string
): Promise<ApiManagedServiceOperationResult> {
  return sendJson<ApiManagedServiceOperationResult>(
    `/api/managed-services/${encodeURIComponent(managedServiceId)}/stop`,
    {
      method: "POST",
      body: JSON.stringify({})
    }
  );
}

export async function restartManagedService(
  managedServiceId: string
): Promise<ApiManagedServiceOperationResult> {
  return sendJson<ApiManagedServiceOperationResult>(
    `/api/managed-services/${encodeURIComponent(managedServiceId)}/restart`,
    {
      method: "POST",
      body: JSON.stringify({})
    }
  );
}

export async function releaseManagedService(
  managedServiceId: string
): Promise<ApiManagedServiceOperationResult> {
  return sendJson<ApiManagedServiceOperationResult>(
    `/api/managed-services/${encodeURIComponent(managedServiceId)}/release`,
    {
      method: "POST",
      body: JSON.stringify({})
    }
  );
}
