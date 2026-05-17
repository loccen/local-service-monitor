import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { AppConfig, RuntimeStatus, ScanRun, Service } from "../../src/core/contracts.js";
import { createServerApp } from "../../src/server/app.js";
import type { LsmRuntimeOperations } from "../../src/server/runtime.js";

const tempRoots: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempRoots.splice(0).map((rootDir) => rm(rootDir, { recursive: true, force: true }))
  );
});

async function createTempRoot(): Promise<string> {
  const rootDir = await mkdtemp(resolve(tmpdir(), "lsm-server-api-"));
  tempRoots.push(rootDir);
  return rootDir;
}

function createRuntimeStatus(): RuntimeStatus {
  return {
    activeCidr: "127.0.0.1/32",
    backendPreference: "builtin",
    lastScanAt: "2026-05-17T10:00:00.000Z",
    runningScan: null,
    environmentChecks: []
  };
}

function createScan(
  status: ScanRun["status"],
  overrides: Partial<ScanRun> = {}
): ScanRun {
  const baseScan: ScanRun = {
    id: "scan-test-1",
    mode: "quick",
    targets: ["127.0.0.1/32"],
    scannerBackend: "builtin",
    status,
    currentPhase: status === "running" ? "scan-ports" : "completed",
    startedAt: "2026-05-17T10:00:00.000Z",
    finishedAt: status === "completed" ? "2026-05-17T10:00:10.000Z" : null,
    cancelRequestedAt: status === "running" ? null : "2026-05-17T10:00:05.000Z",
    progress: {
      current: 2,
      total: 4,
      percent: 50,
      message: "扫描中"
    },
    counts: {
      hostsDiscovered: 1,
      servicesDiscovered: 2,
      failures: 0
    },
    errorMessage: null
  };

  return {
    ...baseScan,
    ...overrides
  };
}

function createConfig(): AppConfig {
  return {
    id: "default",
    activeCidr: "127.0.0.1/32",
    scannerBackendPreference: "builtin",
    quickScanIntervalSeconds: 600,
    uiRefreshIntervalSeconds: 10,
    defaultPorts: [3000, 5173],
    tcpConnectTimeoutMs: 800,
    httpRequestTimeoutMs: 1500,
    lanConcurrency: 128,
    createdAt: "2026-05-17T10:00:00.000Z",
    updatedAt: "2026-05-17T10:00:00.000Z"
  };
}

function createService(): Service {
  return {
    id: "service-1",
    hostAddress: "127.0.0.1",
    port: 5173,
    protocol: "http",
    url: "http://127.0.0.1:5173",
    displayName: "商城前端",
    statusCode: 200,
    title: "Vite + React + TS",
    serverHeader: "vite",
    serviceType: "vite-dev",
    confidence: 92,
    evidence: "命中 Vite 开发页特征",
    sources: ["local-listen"],
    bindAddress: "127.0.0.1",
    processName: "node",
    processCommand: "npm run dev",
    processStartedAt: "2026-05-17T09:59:00.000Z",
    iconUrl: "http://127.0.0.1:5173/favicon.ico",
    iconSource: "auto",
    firstSeen: "2026-05-17T10:00:00.000Z",
    lastSeen: "2026-05-17T10:00:00.000Z",
    lastOpenedAt: null,
    lastStatus: "online",
    managedBy: "lsm-mcp",
    projectPath: "/tmp/project",
    serviceName: "frontend",
    processId: 4321,
    desiredPort: 5173,
    healthCheckUrl: "http://127.0.0.1:5173/health"
  };
}

function createRuntimeStub(): LsmRuntimeOperations {
  const config = createConfig();
  const service = createService();
  const runningScan = createScan("running");
  const queuedScan = createScan("pending", {
    id: "scan-queue-1",
    currentPhase: "queued",
    startedAt: "2026-05-17T10:01:00.000Z",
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
    }
  });
  const failedScan = createScan("failed", {
    id: "scan-failed-1",
    currentPhase: "detect-hosts",
    startedAt: "2026-05-17T09:55:00.000Z",
    finishedAt: "2026-05-17T09:55:12.000Z",
    cancelRequestedAt: null,
    progress: {
      current: 1,
      total: 4,
      percent: 25,
      message: "探测主机"
    },
    counts: {
      hostsDiscovered: 3,
      servicesDiscovered: 1,
      failures: 1
    },
    errorMessage: "网段探测超时"
  });
  const group = {
    id: "group-1",
    name: "本地开发",
    description: null,
    createdAt: "2026-05-17T10:00:00.000Z",
    updatedAt: "2026-05-17T10:00:00.000Z",
    services: [service]
  };
  const managedService = {
    id: "managed-1",
    serviceId: service.id,
    projectPath: "/tmp/project",
    serviceName: "frontend",
    displayName: "商城前端",
    command: "npm run dev",
    cwd: "/tmp/project",
    envKeys: ["PORT"],
    desiredPort: 5173,
    actualPort: 5173,
    pid: 4321,
    status: "running" as const,
    healthStatus: "passing" as const,
    healthStatusCode: 200,
    url: "http://127.0.0.1:5173",
    healthCheckUrl: "http://127.0.0.1:5173/health",
    logPath: "/tmp/project/.data/logs/frontend",
    stdoutTail: "ready",
    stderrTail: "",
    agentName: "codex",
    agentSessionId: "thread-1",
    startedBy: "lsm-rest",
    startedAt: "2026-05-17T10:00:00.000Z",
    stoppedAt: null,
    lastHealthCheckAt: "2026-05-17T10:00:00.000Z",
    lastStatusChangedAt: "2026-05-17T10:00:00.000Z",
    lastActivityAt: "2026-05-17T10:00:00.000Z",
    lastHeartbeatAt: null,
    logPaths: {
      directory: "/tmp/project/.data/logs/frontend",
      stdout: "/tmp/project/.data/logs/frontend/stdout.log",
      stderr: "/tmp/project/.data/logs/frontend/stderr.log"
    }
  };
  const mcpCall = {
    id: "call-1",
    managedServiceId: "managed-1",
    agentName: "codex",
    agentSessionId: "thread-1",
    toolName: "list_services",
    status: "ok" as const,
    requestSummary: "{\"service\":\"frontend\"}",
    responseSummary: "{\"status\":\"ok\"}",
    createdAt: "2026-05-17T10:00:00.000Z"
  };

  return {
    async addServiceToGroup() {
      return group;
    },
    async claimManagedService() {
      return {
        status: "claimed",
        message: "已纳入管理。",
        managedService
      };
    },
    async createGroup(input) {
      return {
        ...group,
        id: "group-created",
        name: input.name,
        description: input.description ?? null
      };
    },
    async createScanTask() {
      return {
        scanId: "scan-test-1",
        scan: createScan("pending")
      };
    },
    async deleteGroup() {
      return true;
    },
    async detectAgents() {
      return {
        agents: [
          {
            id: "codex-project",
            agentName: "codex",
            scope: "project",
            path: "/tmp/project/AGENTS.md",
            exists: true,
            hasManagedBlock: true,
            managedBlockHash: "abc",
            status: "configured",
            lastCheckedAt: "2026-05-17T10:00:00.000Z"
          }
        ]
      };
    },
    async getConfig() {
      return config;
    },
    async getHost() {
      return {
        address: "127.0.0.1",
        hostname: "localhost",
        aliases: ["localhost"],
        mac: null,
        vendor: null,
        osName: null,
        osVersion: null,
        sources: ["local-listen"],
        lastStatus: "online",
        firstSeen: "2026-05-17T10:00:00.000Z",
        lastSeen: "2026-05-17T10:00:00.000Z",
        services: [service],
        serviceCount: 1,
        openPorts: [5173],
        processes: [
          {
            port: 5173,
            processId: 4321,
            processName: "node",
            processCommand: "npm run dev",
            startedAt: "2026-05-17T09:59:00.000Z"
          }
        ]
      };
    },
    async getIconAssetContent() {
      return {
        asset: {
          id: "icon-1",
          serviceId: "service-1",
          source: "custom-upload",
          sourceUrl: null,
          localPath: "/tmp/icon.png",
          mimeType: "image/png",
          hash: "hash-1",
          createdAt: "2026-05-17T10:00:00.000Z"
        },
        bytes: Buffer.from("icon")
      };
    },
    async getManagedService() {
      return {
        managedService,
        recentMcpCalls: [mcpCall]
      };
    },
    async getManagedServiceLogs(_id, options) {
      return {
        managedServiceId: "managed-1",
        stdout: "ready",
        stderr: "",
        maxLines: options?.maxLines ?? 20,
        maxBytes: options?.maxBytes ?? 4096
      };
    },
    async getRuntimeStatus() {
      return createRuntimeStatus();
    },
    async getScan() {
      return runningScan;
    },
    async installAgentRules() {
      return {
        targets: [],
        writes: []
      };
    },
    async listGroups() {
      return { groups: [group] };
    },
    async listHosts() {
      return {
        hosts: [
          {
            address: "127.0.0.1",
            hostname: "localhost",
            aliases: ["localhost"],
            mac: null,
            vendor: null,
            osName: null,
            osVersion: null,
            sources: ["local-listen"],
            lastStatus: "online",
            firstSeen: "2026-05-17T10:00:00.000Z",
            lastSeen: "2026-05-17T10:00:00.000Z",
            services: [service],
            serviceCount: 1
          }
        ]
      };
    },
    async listManagedServices() {
      return {
        managedServices: [
          {
            ...managedService,
            lastMcpCall: mcpCall
          }
        ]
      };
    },
    async listMcpCalls() {
      return {
        mcpCalls: [mcpCall]
      };
    },
    async listScans() {
      return {
        currentScan: runningScan,
        queue: [queuedScan],
        recentScans: [failedScan]
      };
    },
    async listServices() {
      return {
        services: [service]
      };
    },
    async openService() {
      return {
        service,
        url: service.url,
        openedAt: "2026-05-17T10:01:00.000Z"
      };
    },
    async reconcileIconAssets() {
      return {
        servicesScanned: 1,
        servicesMigrated: 1,
        assetsRemoved: 0
      };
    },
    async registerManagedService() {
      return {
        status: "ok",
        message: "已登记服务。",
        managedService
      };
    },
    async releaseManagedService() {
      return {
        status: "released",
        message: "已解除管理。",
        managedService
      };
    },
    async removeServiceFromGroup() {
      return group;
    },
    async requestScanCancellation() {
      return createScan("cancelled");
    },
    async restartManagedService() {
      return {
        status: "restarted",
        message: "已重启。",
        managedService
      };
    },
    async runDoctor() {
      return createRuntimeStatus();
    },
    async runScan() {
      throw new Error("unused");
    },
    async startManagedService() {
      return {
        status: "started",
        message: "已启动。",
        managedService
      };
    },
    async stopManagedService() {
      return {
        status: "stopped",
        message: "已停止。",
        managedService
      };
    },
    async syncServiceAutoIcon() {
      return {
        ...service,
        iconUrl: "/api/icon-assets/icon-1/content",
        iconSource: "auto"
      };
    },
    async uploadServiceIcon() {
      return {
        asset: {
          id: "icon-1",
          serviceId: "service-1",
          source: "custom-upload",
          sourceUrl: null,
          localPath: "/tmp/icon.png",
          mimeType: "image/png",
          hash: "hash-1",
          createdAt: "2026-05-17T10:00:00.000Z"
        },
        service: {
          ...service,
          iconUrl: "/api/icon-assets/icon-1/content",
          iconSource: "custom"
        }
      };
    },
    async updateConfig(input) {
      return {
        ...config,
        ...input,
        updatedAt: "2026-05-17T10:05:00.000Z"
      };
    },
    async updateGroup(groupId, input) {
      return {
        ...group,
        id: groupId,
        name: input.name ?? group.name,
        description: input.description === undefined ? group.description : input.description
      };
    },
    async updateService(serviceId, input) {
      return {
        ...service,
        id: serviceId,
        displayName: input.displayName === undefined ? service.displayName : input.displayName,
        iconUrl: input.iconUrl === undefined ? service.iconUrl : input.iconUrl,
        iconSource: input.iconSource === undefined ? service.iconSource : input.iconSource
      };
    }
  };
}

async function withServer<T>(
  rootDir: string,
  runtime: LsmRuntimeOperations,
  callback: (baseUrl: string) => Promise<T>
): Promise<T> {
  const app = createServerApp(rootDir, runtime);
  const server = createServer(app);

  await new Promise<void>((resolvePromise) => {
    server.listen(0, "127.0.0.1", () => resolvePromise());
  });

  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("无法获取测试服务地址");
  }

  try {
    return await callback(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolvePromise, reject) => {
      server.close((error) => (error ? reject(error) : resolvePromise()));
    });
  }
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

describe("REST API 聚合层", () => {
  it("会暴露首批聚合接口并返回稳定结构", async () => {
    const rootDir = await createTempRoot();

    await withServer(rootDir, createRuntimeStub(), async (baseUrl) => {
      const runtimeResponse = await fetch(`${baseUrl}/api/runtime/status`);
      expect(runtimeResponse.status).toBe(200);
      expect((await readJson(runtimeResponse)).activeCidr).toBe("127.0.0.1/32");

      const hostsResponse = await fetch(`${baseUrl}/api/hosts`);
      expect(hostsResponse.status).toBe(200);
      expect(((await readJson(hostsResponse)).hosts as unknown[])).toHaveLength(1);

      const groupsResponse = await fetch(`${baseUrl}/api/groups`);
      expect(groupsResponse.status).toBe(200);
      expect((((await readJson(groupsResponse)).groups as Array<Record<string, unknown>>)[0])?.name).toBe("本地开发");

      const mcpResponse = await fetch(`${baseUrl}/api/mcp-calls?agentName=codex&limit=10`);
      expect(mcpResponse.status).toBe(200);
      expect((((await readJson(mcpResponse)).mcpCalls as Array<Record<string, unknown>>)[0])?.toolName).toBe("list_services");

      const agentResponse = await fetch(`${baseUrl}/api/agents`);
      expect(agentResponse.status).toBe(200);
      expect((((await readJson(agentResponse)).agents as Array<Record<string, unknown>>)[0])?.status).toBe("configured");

      const createScanResponse = await fetch(`${baseUrl}/api/scans`, {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({
          mode: "quick",
          scannerPreference: "builtin",
          targetCidrs: ["127.0.0.1/32"],
          ports: [3000]
        })
      });
      expect(createScanResponse.status).toBe(202);
      expect((await readJson(createScanResponse)).scanId).toBe("scan-test-1");

      const scansResponse = await fetch(`${baseUrl}/api/scans?limit=10`);
      expect(scansResponse.status).toBe(200);
      const scansPayload = await readJson(scansResponse);
      expect((scansPayload.currentScan as Record<string, unknown>).status).toBe("running");
      expect((((scansPayload.currentScan as Record<string, unknown>).progress as Record<string, unknown>).percent)).toBe(50);
      expect((((scansPayload.queue as Array<Record<string, unknown>>)[0])?.status)).toBe("pending");
      expect((((scansPayload.recentScans as Array<Record<string, unknown>>)[0])?.errorMessage)).toBe("网段探测超时");

      const invalidScansResponse = await fetch(`${baseUrl}/api/scans?limit=bad`);
      expect(invalidScansResponse.status).toBe(400);

      const invalidCreateResponse = await fetch(`${baseUrl}/api/scans`, {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({
          mode: "bad-mode"
        })
      });
      expect(invalidCreateResponse.status).toBe(400);

      const scanResponse = await fetch(`${baseUrl}/api/scans/scan-test-1`);
      expect(scanResponse.status).toBe(200);
      expect(((await readJson(scanResponse)).scan as Record<string, unknown>).status).toBe("running");

      const cancelResponse = await fetch(`${baseUrl}/api/scans/scan-test-1/cancel`, {
        method: "POST"
      });
      expect(cancelResponse.status).toBe(200);
      expect(((await readJson(cancelResponse)).scan as Record<string, unknown>).status).toBe("cancelled");
    });
  });

  it("会暴露详情与写接口", async () => {
    const rootDir = await createTempRoot();

    await withServer(rootDir, createRuntimeStub(), async (baseUrl) => {
      const configResponse = await fetch(`${baseUrl}/api/config`);
      expect(configResponse.status).toBe(200);
      expect((await readJson(configResponse)).activeCidr).toBe("127.0.0.1/32");

      const updateConfigResponse = await fetch(`${baseUrl}/api/config`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({
          activeCidr: "192.168.1.0/24",
          defaultPorts: [80, 443, 3000]
        })
      });
      expect(updateConfigResponse.status).toBe(200);
      expect((await readJson(updateConfigResponse)).activeCidr).toBe("192.168.1.0/24");

      const hostDetailResponse = await fetch(`${baseUrl}/api/hosts/127.0.0.1`);
      expect(hostDetailResponse.status).toBe(200);
      expect((((await readJson(hostDetailResponse)).host as Record<string, unknown>).openPorts as unknown[])).toEqual([5173]);

      const patchServiceResponse = await fetch(`${baseUrl}/api/services/service-1`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({
          displayName: "商城前端（已整理）",
          iconSource: "custom"
        })
      });
      expect(patchServiceResponse.status).toBe(200);
      expect((((await readJson(patchServiceResponse)).service as Record<string, unknown>).displayName)).toBe("商城前端（已整理）");

      const openServiceResponse = await fetch(`${baseUrl}/api/services/service-1/open`, {
        method: "POST"
      });
      expect(openServiceResponse.status).toBe(200);
      expect((await readJson(openServiceResponse)).url).toBe("http://127.0.0.1:5173");

      const uploadIconResponse = await fetch(`${baseUrl}/api/services/service-1/icon-upload`, {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({
          dataUrl: "data:image/png;base64,aWNvbg=="
        })
      });
      expect(uploadIconResponse.status).toBe(201);
      expect((((await readJson(uploadIconResponse)).service as Record<string, unknown>).iconSource)).toBe("custom");

      const syncAutoIconResponse = await fetch(`${baseUrl}/api/services/service-1/icon-sync-auto`, {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({})
      });
      expect(syncAutoIconResponse.status).toBe(200);
      expect((((await readJson(syncAutoIconResponse)).service as Record<string, unknown>).iconSource)).toBe("auto");

      const createGroupResponse = await fetch(`${baseUrl}/api/groups`, {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({
          name: "商城开发"
        })
      });
      expect(createGroupResponse.status).toBe(201);
      expect((((await readJson(createGroupResponse)).group as Record<string, unknown>).name)).toBe("商城开发");

      const updateGroupResponse = await fetch(`${baseUrl}/api/groups/group-1`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({
          description: "核心服务"
        })
      });
      expect(updateGroupResponse.status).toBe(200);
      expect((((await readJson(updateGroupResponse)).group as Record<string, unknown>).description)).toBe("核心服务");

      const addMemberResponse = await fetch(`${baseUrl}/api/groups/group-1/services`, {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({
          serviceId: "service-1"
        })
      });
      expect(addMemberResponse.status).toBe(200);

      const removeMemberResponse = await fetch(`${baseUrl}/api/groups/group-1/services/service-1`, {
        method: "DELETE"
      });
      expect(removeMemberResponse.status).toBe(200);

      const deleteGroupResponse = await fetch(`${baseUrl}/api/groups/group-1`, {
        method: "DELETE"
      });
      expect(deleteGroupResponse.status).toBe(204);

      const managedDetailResponse = await fetch(`${baseUrl}/api/managed-services/managed-1`);
      expect(managedDetailResponse.status).toBe(200);
      expect((((await readJson(managedDetailResponse)).managedService as Record<string, unknown>).serviceName)).toBe("frontend");

      const managedLogsResponse = await fetch(`${baseUrl}/api/managed-services/managed-1/logs?maxLines=10&maxBytes=2048`);
      expect(managedLogsResponse.status).toBe(200);
      expect((await readJson(managedLogsResponse)).maxLines).toBe(10);

      const iconContentResponse = await fetch(`${baseUrl}/api/icon-assets/icon-1/content`);
      expect(iconContentResponse.status).toBe(200);

      const registerManagedResponse = await fetch(`${baseUrl}/api/managed-services`, {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({
          projectPath: "/tmp/project",
          serviceName: "frontend",
          command: "npm run dev"
        })
      });
      expect(registerManagedResponse.status).toBe(201);

      const startResponse = await fetch(`${baseUrl}/api/managed-services/managed-1/start`, {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({})
      });
      expect(startResponse.status).toBe(200);
      expect((await readJson(startResponse)).status).toBe("started");

      const restartResponse = await fetch(`${baseUrl}/api/managed-services/managed-1/restart`, {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({})
      });
      expect(restartResponse.status).toBe(200);
      expect((await readJson(restartResponse)).status).toBe("restarted");

      const claimResponse = await fetch(`${baseUrl}/api/managed-services/managed-1/claim`, {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({
          pid: 4321,
          actualPort: 5173
        })
      });
      expect(claimResponse.status).toBe(200);
      expect((await readJson(claimResponse)).status).toBe("claimed");

      const stopResponse = await fetch(`${baseUrl}/api/managed-services/managed-1/stop`, {
        method: "POST"
      });
      expect(stopResponse.status).toBe(200);
      expect((await readJson(stopResponse)).status).toBe("stopped");

      const releaseResponse = await fetch(`${baseUrl}/api/managed-services/managed-1/release`, {
        method: "POST"
      });
      expect(releaseResponse.status).toBe(200);
      expect((await readJson(releaseResponse)).status).toBe("released");

      const installRulesResponse = await fetch(`${baseUrl}/api/agents/install-rules`, {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({
          targetIds: ["codex-project"],
          createIfMissing: true
        })
      });
      expect(installRulesResponse.status).toBe(200);
    });
  });
});
