import { createServer } from "node:http";
import { access, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Host, ManagedService, Service } from "../../src/core/contracts.js";
import { openSqliteDataStore } from "../../src/db/index.js";
import { LsmRuntime } from "../../src/server/runtime.js";

const tempRoots: string[] = [];
const tempServers: Array<ReturnType<typeof createServer>> = [];

afterEach(async () => {
  await Promise.all(
    tempServers.splice(0).map(
      (server) =>
        new Promise<void>((resolvePromise, reject) => {
          server.close((error) => (error ? reject(error) : resolvePromise()));
        })
    )
  );
  await Promise.all(
    tempRoots.splice(0).map((rootDir) => rm(rootDir, { recursive: true, force: true }))
  );
});

async function createTempRoot(): Promise<string> {
  const rootDir = await mkdtemp(resolve(tmpdir(), "lsm-runtime-"));
  tempRoots.push(rootDir);
  return rootDir;
}

function createManagedMirrorService(overrides: Partial<Service> = {}): Service {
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
    healthCheckUrl: "http://127.0.0.1:4315",
    ...overrides
  };
}

async function createIconServer(
  responseBody = Buffer.from("icon")
): Promise<{ server: ReturnType<typeof createServer>; url: string }> {
  const server = createServer((_request, response) => {
    response.writeHead(200, {
      "content-type": "image/png"
    });
    response.end(responseBody);
  });
  tempServers.push(server);

  await new Promise<void>((resolvePromise) => {
    server.listen(0, "127.0.0.1", () => resolvePromise());
  });

  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("无法获取图标测试服务端口");
  }

  return {
    server,
    url: `http://127.0.0.1:${address.port}/favicon.png`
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

  it("会迁移历史 remote/data 图标并清理同服务旧资产", async () => {
    const rootDir = await createTempRoot();
    const { url } = await createIconServer(Buffer.from("remote-icon"));
    const store = openSqliteDataStore({ rootDir });

    try {
      store.repositories.hosts.upsertDiscoveredHost(createHost());
      store.repositories.services.upsertDiscoveredService(
        createManagedMirrorService({
          id: "service-auto",
          port: 4301,
          url: "http://127.0.0.1:4301",
          iconUrl: url,
          iconSource: "auto",
          managedBy: "scan",
          serviceName: null,
          displayName: "自动图标服务"
        })
      );
      store.repositories.services.upsertDiscoveredService(
        createManagedMirrorService({
          id: "service-custom",
          port: 4302,
          url: "http://127.0.0.1:4302",
          iconUrl: "data:image/png;base64,aWNvbg==",
          iconSource: "custom",
          managedBy: "manual",
          serviceName: null,
          displayName: "自定义图标服务"
        })
      );

      const stalePath = resolve(store.paths.iconsDir, "stale-custom-icon.bin");
      await writeFile(stalePath, "stale", "utf8");
      store.repositories.iconAssets.save({
        id: "stale-custom-asset",
        serviceId: "service-custom",
        source: "custom-upload",
        sourceUrl: null,
        localPath: stalePath,
        mimeType: "application/octet-stream",
        hash: "stale-hash",
        createdAt: "2026-05-17T05:20:00.000Z"
      });
    } finally {
      store.close();
    }

    const runtime = new LsmRuntime(rootDir);
    const summary = await runtime.reconcileIconAssets();

    expect(summary.servicesScanned).toBe(2);
    expect(summary.servicesMigrated).toBe(2);
    expect(summary.assetsRemoved).toBe(1);

    const verifiedStore = openSqliteDataStore({ rootDir });

    try {
      expect(verifiedStore.repositories.services.get("service-auto")?.iconUrl).toMatch(/^\/api\/icon-assets\/.+\/content$/);
      expect(verifiedStore.repositories.services.get("service-custom")?.iconUrl).toMatch(/^\/api\/icon-assets\/.+\/content$/);
      expect(verifiedStore.repositories.iconAssets.get("stale-custom-asset")).toBeNull();
      expect(verifiedStore.repositories.iconAssets.listByService("service-auto")).toHaveLength(1);
      expect(verifiedStore.repositories.iconAssets.listByService("service-custom")).toHaveLength(1);
    } finally {
      verifiedStore.close();
    }
  });

  it("清理重复图标记录时会保留当前引用文件", async () => {
    const rootDir = await createTempRoot();
    const store = openSqliteDataStore({ rootDir });

    try {
      store.repositories.hosts.upsertDiscoveredHost(createHost());

      const sharedPath = resolve(store.paths.iconsDir, "shared-icon.png");
      await writeFile(sharedPath, "shared-icon", "utf8");

      store.repositories.services.upsertDiscoveredService(
        createManagedMirrorService({
          id: "service-duplicate-icon",
          port: 4303,
          url: "http://127.0.0.1:4303",
          iconUrl: "/api/icon-assets/active-custom-asset/content",
          iconSource: "custom",
          managedBy: "manual",
          serviceName: null,
          displayName: "重复图标服务"
        })
      );

      store.repositories.iconAssets.save({
        id: "active-custom-asset",
        serviceId: "service-duplicate-icon",
        source: "custom-upload",
        sourceUrl: "http://127.0.0.1:4303/logo.png",
        localPath: sharedPath,
        mimeType: "image/png",
        hash: "shared-hash",
        createdAt: "2026-05-17T05:20:00.000Z"
      });
      store.repositories.iconAssets.save({
        id: "duplicate-custom-asset",
        serviceId: "service-duplicate-icon",
        source: "custom-upload",
        sourceUrl: "http://127.0.0.1:4303/logo.png?v=2",
        localPath: sharedPath,
        mimeType: "image/png",
        hash: "shared-hash",
        createdAt: "2026-05-17T05:21:00.000Z"
      });
    } finally {
      store.close();
    }

    const runtime = new LsmRuntime(rootDir);
    const summary = await runtime.reconcileIconAssets();

    expect(summary.servicesScanned).toBe(1);
    expect(summary.servicesMigrated).toBe(0);
    expect(summary.assetsRemoved).toBe(1);

    const verifiedStore = openSqliteDataStore({ rootDir });

    try {
      expect(
        verifiedStore.repositories.iconAssets.listByService("service-duplicate-icon")
      ).toHaveLength(1);
      expect(verifiedStore.repositories.iconAssets.get("active-custom-asset")).not.toBeNull();
      expect(verifiedStore.repositories.iconAssets.get("duplicate-custom-asset")).toBeNull();
      await access(resolve(verifiedStore.paths.iconsDir, "shared-icon.png"));
    } finally {
      verifiedStore.close();
    }
  });
});
