import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Host, ManagedService, Service } from "../../src/core/contracts.js";
import { openSqliteDataStore } from "../../src/db/index.js";
import { LsmRuntime } from "../../src/server/runtime.js";

const tempRoots: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempRoots.splice(0).map((rootDir) => rm(rootDir, { recursive: true, force: true }))
  );
});

async function createTempRoot(): Promise<string> {
  const rootDir = await mkdtemp(resolve(tmpdir(), "lsm-runtime-"));
  tempRoots.push(rootDir);
  return rootDir;
}

function createManagedMirrorService(): Service {
  return {
    id: "127.0.0.1:4315:http",
    hostAddress: "127.0.0.1",
    port: 4315,
    protocol: "http",
    url: "http://127.0.0.1:4315",
    displayName: "QA HTTP",
    statusCode: 200,
    title: "QA HTTP",
    serverHeader: null,
    serviceType: "qa-http",
    confidence: 100,
    evidence: "lsm-mcp",
    sources: ["lsm-mcp"],
    bindAddress: "127.0.0.1",
    processName: "python3",
    processCommand: "python3 -m http.server 4315",
    processStartedAt: "2026-05-17T05:20:00.000Z",
    iconUrl: null,
    iconSource: "none",
    firstSeen: "2026-05-17T05:20:00.000Z",
    lastSeen: "2026-05-17T05:20:00.000Z",
    lastOpenedAt: null,
    lastStatus: "online",
    managedBy: "lsm-mcp",
    projectPath: "/tmp/project",
    serviceName: "qa-http",
    processId: 12345,
    desiredPort: 4315,
    healthCheckUrl: "http://127.0.0.1:4315"
  };
}

function createHost(): Host {
  return {
    address: "127.0.0.1",
    hostname: "localhost",
    aliases: ["localhost"],
    mac: null,
    vendor: null,
    osName: null,
    osVersion: null,
    sources: ["lsm-mcp"],
    lastStatus: "online",
    firstSeen: "2026-05-17T05:20:00.000Z",
    lastSeen: "2026-05-17T05:20:00.000Z"
  };
}

function createManagedService(): ManagedService {
  return {
    id: "managed-qa-http",
    serviceId: "127.0.0.1:4315:http",
    projectPath: "/tmp/project",
    serviceName: "qa-http",
    displayName: "QA HTTP",
    command: "python3 -m http.server 4315",
    cwd: "/tmp/project",
    envKeys: [],
    desiredPort: 4315,
    actualPort: 4315,
    pid: 12345,
    status: "running",
    healthStatus: "passing",
    healthStatusCode: 200,
    url: "http://127.0.0.1:4315",
    healthCheckUrl: "http://127.0.0.1:4315",
    logPath: "/tmp/project/.data/logs/qa-http",
    stdoutTail: null,
    stderrTail: null,
    agentName: "rest-api",
    agentSessionId: null,
    startedBy: "lsm-rest",
    startedAt: "2026-05-17T05:20:00.000Z",
    stoppedAt: null,
    lastHealthCheckAt: "2026-05-17T05:20:00.000Z",
    lastStatusChangedAt: "2026-05-17T05:20:00.000Z",
    lastActivityAt: "2026-05-17T05:20:00.000Z",
    lastHeartbeatAt: null
  };
}

describe("运行时写接口", () => {
  it("更新受管服务镜像名称时会同步 managed service 的 displayName", async () => {
    const rootDir = await createTempRoot();
    const store = openSqliteDataStore({ rootDir });

    try {
      store.repositories.hosts.upsertDiscoveredHost(createHost());
      store.repositories.services.upsertDiscoveredService(createManagedMirrorService());
      store.repositories.managedServices.save(createManagedService());
    } finally {
      store.close();
    }

    const runtime = new LsmRuntime(rootDir);
    await runtime.updateService("127.0.0.1:4315:http", {
      displayName: "QA HTTP 持久"
    });

    const verifiedStore = openSqliteDataStore({ rootDir });

    try {
      expect(verifiedStore.repositories.services.get("127.0.0.1:4315:http")?.displayName).toBe("QA HTTP 持久");
      expect(verifiedStore.repositories.managedServices.get("managed-qa-http")?.displayName).toBe("QA HTTP 持久");
    } finally {
      verifiedStore.close();
    }
  });
});
