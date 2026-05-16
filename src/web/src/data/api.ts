import type {
  Host,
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

export async function getRuntimeStatus(signal: AbortSignal): Promise<RuntimeStatus> {
  return readJson<RuntimeStatus>(await fetch("/api/runtime/status", { signal }));
}

export async function listHosts(signal: AbortSignal): Promise<{ hosts: ApiHost[] }> {
  return readJson<{ hosts: ApiHost[] }>(await fetch("/api/hosts", { signal }));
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
  return readJson<{ scanId: string }>(
    await fetch("/api/scans", {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({ mode })
    })
  );
}
