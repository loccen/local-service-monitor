import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { RuntimeStatus, ScanRun } from "../../src/core/contracts.js";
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

function createScan(status: ScanRun["status"]): ScanRun {
  return {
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
}

function createRuntimeStub(): LsmRuntimeOperations {
  return {
    async createScanTask() {
      return {
        scanId: "scan-test-1",
        scan: createScan("pending")
      };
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
    async getRuntimeStatus() {
      return createRuntimeStatus();
    },
    async getScan() {
      return createScan("running");
    },
    async installAgentRules() {
      return {
        targets: [],
        writes: []
      };
    },
    async listGroups() {
      return {
        groups: [
          {
            id: "group-1",
            name: "本地开发",
            description: null,
            createdAt: "2026-05-17T10:00:00.000Z",
            updatedAt: "2026-05-17T10:00:00.000Z",
            services: []
          }
        ]
      };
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
            services: [],
            serviceCount: 0
          }
        ]
      };
    },
    async listManagedServices() {
      return {
        managedServices: []
      };
    },
    async listMcpCalls() {
      return {
        mcpCalls: [
          {
            id: "call-1",
            managedServiceId: null,
            agentName: "codex",
            agentSessionId: "thread-1",
            toolName: "list_services",
            status: "ok",
            requestSummary: "{\"service\":\"frontend\"}",
            responseSummary: "{\"status\":\"ok\"}",
            createdAt: "2026-05-17T10:00:00.000Z"
          }
        ]
      };
    },
    async listServices() {
      return {
        services: []
      };
    },
    async requestScanCancellation() {
      return createScan("cancelled");
    },
    async restartManagedService() {
      throw new Error("unused");
    },
    async runDoctor() {
      return createRuntimeStatus();
    },
    async runScan() {
      throw new Error("unused");
    },
    async startManagedService() {
      throw new Error("unused");
    },
    async stopManagedService() {
      throw new Error("unused");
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
});
