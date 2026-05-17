import { access, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { mkdtemp } from "node:fs/promises";
import { afterEach, describe, expect, it } from "vitest";
import type {
  AppConfig,
  EnvironmentCheck,
  Host,
  ScanRun,
  Service
} from "../../src/core/contracts.js";
import { mergeAppConfig } from "../../src/core/defaults.js";
import { createRuntimePaths } from "../../src/core/paths.js";
import { ensureAppConfig, loadAppConfig } from "../../src/core/config.js";
import { openSqliteDataStore } from "../../src/db/index.js";
import {
  ensureEnvironmentChecks,
  loadEnvironmentChecks,
  refreshEnvironmentChecks
} from "../../src/install/environment.js";
import { buildRuntimeStatus } from "../../src/install/index.js";

const tempRoots: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempRoots.splice(0).map(async (rootDir) => {
      await rm(rootDir, { recursive: true, force: true });
    })
  );
});

async function createTempRoot(): Promise<string> {
  const rootDir = await mkdtemp(resolve(tmpdir(), "lsm-data-foundation-"));
  tempRoots.push(rootDir);
  return rootDir;
}

function createHost(now = "2026-05-17T10:00:00.000Z"): Host {
  return {
    address: "127.0.0.1",
    hostname: "localhost",
    aliases: ["localhost"],
    mac: null,
    vendor: null,
    osName: "macOS",
    osVersion: "15",
    sources: ["local-listen"],
    lastStatus: "online",
    firstSeen: now,
    lastSeen: now
  };
}

function createService(overrides: Partial<Service> = {}): Service {
  return {
    id: "127.0.0.1:3000:http",
    hostAddress: "127.0.0.1",
    port: 3000,
    protocol: "http",
    url: "http://127.0.0.1:3000",
    displayName: null,
    statusCode: 200,
    title: "初始标题",
    serverHeader: "vite",
    serviceType: "vite",
    confidence: 90,
    evidence: "title=vite",
    sources: ["local-listen"],
    bindAddress: "127.0.0.1",
    processName: "node",
    processCommand: "npm run dev",
    processStartedAt: "2026-05-17T10:00:00.000Z",
    iconUrl: "http://127.0.0.1:3000/favicon.ico",
    iconSource: "auto",
    firstSeen: "2026-05-17T10:00:00.000Z",
    lastSeen: "2026-05-17T10:00:00.000Z",
    lastOpenedAt: null,
    lastStatus: "online",
    managedBy: "scan",
    projectPath: null,
    serviceName: null,
    processId: 1234,
    desiredPort: 3000,
    healthCheckUrl: null,
    ...overrides
  };
}

function createEnvironmentCheck(): EnvironmentCheck {
  return {
    id: "nmap",
    dependencyName: "nmap",
    available: true,
    version: "Nmap version 7.95",
    executablePath: "/opt/homebrew/bin/nmap",
    installDecision: "accepted",
    checkedAt: "2026-05-17T09:00:00.000Z"
  };
}

function createScanRun(overrides: Partial<ScanRun> = {}): ScanRun {
  return {
    id: "scan-1",
    mode: "quick",
    targets: ["127.0.0.1/32"],
    scannerBackend: "builtin",
    status: "completed",
    currentPhase: "detect-services",
    startedAt: "2026-05-17T09:30:00.000Z",
    finishedAt: "2026-05-17T09:31:00.000Z",
    cancelRequestedAt: null,
    progress: {
      current: 1,
      total: 1,
      percent: 100,
      message: "完成"
    },
    counts: {
      hostsDiscovered: 1,
      servicesDiscovered: 1,
      failures: 0
    },
    errorMessage: null,
    ...overrides
  };
}

describe("SQLite 数据层", () => {
  it("会初始化数据目录、数据库文件和默认配置", async () => {
    const rootDir = await createTempRoot();
    const store = openSqliteDataStore({ rootDir });

    try {
      const config = store.repositories.appConfig.get();
      const paths = createRuntimePaths(rootDir);

      await access(paths.dataDir);
      await access(paths.installDir);
      await access(paths.iconsDir);
      await access(paths.logsDir);
      await access(paths.databasePath);

      expect(config.id).toBe("default");
      expect(config.defaultPorts.length).toBeGreaterThan(0);
    } finally {
      store.close();
    }
  });

  it("会把旧 config.json 导入 SQLite 并作为统一配置入口", async () => {
    const rootDir = await createTempRoot();
    const paths = createRuntimePaths(rootDir);
    const legacyConfig: AppConfig = mergeAppConfig({
      activeCidr: "192.168.31.0/24",
      scannerBackendPreference: "nmap",
      quickScanIntervalSeconds: 120,
      uiRefreshIntervalSeconds: 5,
      defaultPorts: [80, 443, 3000],
      lanConcurrency: 64,
      createdAt: "2026-05-17T08:00:00.000Z",
      updatedAt: "2026-05-17T08:10:00.000Z"
    });

    await writeFile(
      resolve(paths.dataDir, "config.json"),
      JSON.stringify(legacyConfig, null, 2),
      "utf8"
    );

    const loaded = await loadAppConfig(rootDir);
    const store = openSqliteDataStore({ rootDir });

    try {
      expect(loaded.activeCidr).toBe("192.168.31.0/24");
      expect(store.repositories.appConfig.find()).toEqual(loaded);
    } finally {
      store.close();
    }
  });

  it("会把旧环境检查 JSON 导入 SQLite", async () => {
    const rootDir = await createTempRoot();
    const paths = createRuntimePaths(rootDir);
    const legacyChecks = [createEnvironmentCheck()];

    await mkdir(paths.installDir, { recursive: true });
    await writeFile(
      resolve(paths.installDir, "environment-checks.json"),
      JSON.stringify({ checks: legacyChecks }, null, 2),
      "utf8"
    );

    const checks = await loadEnvironmentChecks(rootDir);
    const store = openSqliteDataStore({ rootDir });

    try {
      expect(checks).toEqual(legacyChecks);
      expect(store.repositories.environmentChecks.list()).toEqual(legacyChecks);
    } finally {
      store.close();
    }
  });

  it("会兼容没有 id 的旧环境检查 JSON", async () => {
    const rootDir = await createTempRoot();
    const paths = createRuntimePaths(rootDir);
    const legacyChecks = [
      {
        dependencyName: "nmap",
        available: true,
        version: "Nmap version 7.95",
        executablePath: "/opt/homebrew/bin/nmap",
        installDecision: "accepted",
        checkedAt: "2026-05-17T09:00:00.000Z"
      }
    ];

    await mkdir(paths.installDir, { recursive: true });
    await writeFile(
      resolve(paths.installDir, "environment-checks.json"),
      JSON.stringify({ checks: legacyChecks }, null, 2),
      "utf8"
    );

    const checks = await loadEnvironmentChecks(rootDir);

    expect(checks).toEqual([
      {
        id: "nmap",
        ...legacyChecks[0]
      }
    ]);
  });

  it("依赖后续已可用时，会把旧的 declined installDecision 刷新成 accepted", async () => {
    const rootDir = await createTempRoot();
    const store = openSqliteDataStore({ rootDir });

    try {
      store.repositories.environmentChecks.replaceAll([
        {
          ...createEnvironmentCheck(),
          available: false,
          version: null,
          executablePath: null,
          installDecision: "declined"
        }
      ]);

      const checks = await refreshEnvironmentChecks(rootDir, store);
      const nmap = checks.find((check) => check.id === "nmap");

      expect(nmap?.available).toBe(true);
      expect(nmap?.installDecision).toBe("accepted");
    } finally {
      store.close();
    }
  });

  it("扫描刷新服务时会保留用户编辑名称和自定义图标", async () => {
    const rootDir = await createTempRoot();
    const store = openSqliteDataStore({ rootDir });

    try {
      store.repositories.hosts.upsertDiscoveredHost(createHost());
      store.repositories.services.upsertDiscoveredService(createService());
      store.repositories.services.updateUserPreferences("127.0.0.1:3000:http", {
        displayName: "用户改名后的服务",
        iconUrl: "/custom-icons/frontend.png",
        iconSource: "custom"
      });

      const refreshed = store.repositories.services.upsertDiscoveredService(
        createService({
          title: "扫描后的新标题",
          iconUrl: "http://127.0.0.1:3000/new-favicon.ico",
          iconSource: "auto",
          lastSeen: "2026-05-17T10:05:00.000Z"
        })
      );

      expect(refreshed.displayName).toBe("用户改名后的服务");
      expect(refreshed.iconUrl).toBe("/custom-icons/frontend.png");
      expect(refreshed.iconSource).toBe("custom");
      expect(refreshed.title).toBe("扫描后的新标题");
      expect(refreshed.lastSeen).toBe("2026-05-17T10:05:00.000Z");
    } finally {
      store.close();
    }
  });

  it("运行状态会从统一数据入口聚合配置、环境和扫描记录", async () => {
    const rootDir = await createTempRoot();
    const store = openSqliteDataStore({ rootDir });

    try {
      await ensureAppConfig(rootDir, store);
      store.repositories.appConfig.save(
        mergeAppConfig({
          activeCidr: "10.0.0.0/24",
          scannerBackendPreference: "builtin",
          createdAt: "2026-05-17T08:00:00.000Z",
          updatedAt: "2026-05-17T08:05:00.000Z"
        })
      );
      store.repositories.environmentChecks.replaceAll([createEnvironmentCheck()]);
      store.repositories.scanRuns.save(createScanRun());
      store.repositories.scanRuns.save(
        createScanRun({
          id: "scan-running",
          status: "running",
          currentPhase: "scan-ports",
          startedAt: "2026-05-17T09:40:00.000Z",
          finishedAt: null,
          progress: {
            current: 4,
            total: 10,
            percent: 40,
            message: "进行中"
          }
        })
      );
    } finally {
      store.close();
    }

    const status = await buildRuntimeStatus(rootDir);

    expect(status.activeCidr).toBe("10.0.0.0/24");
    expect(status.backendPreference).toBe("builtin");
    expect(status.environmentChecks).toHaveLength(4);
    expect(status.environmentChecks.map((check) => check.id).sort()).toEqual([
      "data-dir",
      "nmap",
      "node",
      "npm"
    ]);
    expect(status.lastScanAt).toBe("2026-05-17T09:31:00.000Z");
    expect(status.runningScan).toEqual({
      mode: "quick",
      phase: "scan-ports"
    });
  });

  it("buildRuntimeStatus 会顺带迁移历史 remote/data 图标", async () => {
    const rootDir = await createTempRoot();
    const paths = createRuntimePaths(rootDir);
    const { createServer } = await import("node:http");
    const httpServer = createServer((_request, response) => {
      response.writeHead(200, {
        "content-type": "image/png"
      });
      response.end("icon");
    });

    await new Promise<void>((resolvePromise) => {
      httpServer.listen(0, "127.0.0.1", () => resolvePromise());
    });

    const address = httpServer.address();
    if (!address || typeof address === "string") {
      throw new Error("无法获取图标测试服务端口");
    }

    const remoteIconUrl = `http://127.0.0.1:${address.port}/favicon.ico`;
    const store = openSqliteDataStore({ rootDir });

    try {
      await ensureAppConfig(rootDir, store);
      store.repositories.hosts.upsertDiscoveredHost(createHost());
      store.repositories.services.upsertDiscoveredService(
        createService({
          id: "service-auto",
          port: address.port,
          url: `http://127.0.0.1:${address.port}`,
          iconUrl: remoteIconUrl,
          iconSource: "auto"
        })
      );
      store.repositories.services.upsertDiscoveredService(
        createService({
          id: "service-custom",
          port: 4302,
          url: "http://127.0.0.1:4302",
          iconUrl: "data:image/png;base64,aWNvbg==",
          iconSource: "custom"
        })
      );
    } finally {
      store.close();
    }

    try {
      await buildRuntimeStatus(rootDir);
    } finally {
      await new Promise<void>((resolvePromise, reject) => {
        httpServer.close((error) => (error ? reject(error) : resolvePromise()));
      });
    }

    const verifiedStore = openSqliteDataStore({ rootDir });

    try {
      expect(verifiedStore.repositories.services.get("service-auto")?.iconUrl).toMatch(/^\/api\/icon-assets\/.+\/content$/);
      expect(verifiedStore.repositories.services.get("service-custom")?.iconUrl).toMatch(/^\/api\/icon-assets\/.+\/content$/);
      expect(verifiedStore.repositories.iconAssets.listByService("service-auto")).toHaveLength(1);
      expect(verifiedStore.repositories.iconAssets.listByService("service-custom")).toHaveLength(1);
      await access(paths.iconsDir);
    } finally {
      verifiedStore.close();
    }
  });

  it("buildRuntimeStatus 会复用已落库的历史 remote icon 资产", async () => {
    const rootDir = await createTempRoot();
    const paths = createRuntimePaths(rootDir);
    const autoRemoteUrl = "http://127.0.0.1:4311/favicon.ico";
    const customRemoteUrl = "http://127.0.0.1:4312/logo.png";
    const store = openSqliteDataStore({ rootDir });

    try {
      await ensureAppConfig(rootDir, store);
      store.repositories.hosts.upsertDiscoveredHost(createHost());

      const autoAssetPath = resolve(paths.iconsDir, "auto-existing.png");
      const customAssetPath = resolve(paths.iconsDir, "custom-existing.png");
      await writeFile(autoAssetPath, "auto-icon", "utf8");
      await writeFile(customAssetPath, "custom-icon", "utf8");

      store.repositories.services.upsertDiscoveredService(
        createService({
          id: "service-auto-existing",
          port: 4311,
          url: "http://127.0.0.1:4311",
          iconUrl: autoRemoteUrl,
          iconSource: "auto"
        })
      );
      store.repositories.services.upsertDiscoveredService(
        createService({
          id: "service-custom-existing",
          port: 4312,
          url: "http://127.0.0.1:4312",
          iconUrl: customRemoteUrl,
          iconSource: "custom"
        })
      );

      store.repositories.iconAssets.save({
        id: "auto-existing-asset",
        serviceId: "service-auto-existing",
        source: "auto-favicon",
        sourceUrl: autoRemoteUrl,
        localPath: autoAssetPath,
        mimeType: "image/png",
        hash: "auto-existing-hash",
        createdAt: "2026-05-17T10:00:00.000Z"
      });
      store.repositories.iconAssets.save({
        id: "custom-existing-asset",
        serviceId: "service-custom-existing",
        source: "custom-upload",
        sourceUrl: customRemoteUrl,
        localPath: customAssetPath,
        mimeType: "image/png",
        hash: "custom-existing-hash",
        createdAt: "2026-05-17T10:00:00.000Z"
      });
    } finally {
      store.close();
    }

    await expect(buildRuntimeStatus(rootDir)).resolves.toMatchObject({
      activeCidr: expect.any(String),
      environmentChecks: expect.any(Array)
    });

    const verifiedStore = openSqliteDataStore({ rootDir });

    try {
      expect(verifiedStore.repositories.services.get("service-auto-existing")?.iconUrl).toBe(
        "/api/icon-assets/auto-existing-asset/content"
      );
      expect(verifiedStore.repositories.services.get("service-custom-existing")?.iconUrl).toBe(
        "/api/icon-assets/custom-existing-asset/content"
      );
      await access(resolve(paths.iconsDir, "auto-existing.png"));
      await access(resolve(paths.iconsDir, "custom-existing.png"));
    } finally {
      verifiedStore.close();
    }
  });

  it("buildRuntimeStatus 遇到不可访问的历史 remote icon 时不会整体失败", async () => {
    const rootDir = await createTempRoot();
    const store = openSqliteDataStore({ rootDir });

    try {
      await ensureAppConfig(rootDir, store);
      store.repositories.hosts.upsertDiscoveredHost(createHost());
      store.repositories.services.upsertDiscoveredService(
        createService({
          id: "service-unreachable-icon",
          port: 4310,
          url: "http://127.0.0.1:4310",
          iconUrl: "http://127.0.0.1:4310/favicon.ico",
          iconSource: "auto"
        })
      );
    } finally {
      store.close();
    }

    await expect(buildRuntimeStatus(rootDir)).resolves.toMatchObject({
      activeCidr: expect.any(String),
      environmentChecks: expect.any(Array)
    });

    const verifiedStore = openSqliteDataStore({ rootDir });

    try {
      expect(verifiedStore.repositories.services.get("service-unreachable-icon")?.iconUrl).toBe("http://127.0.0.1:4310/favicon.ico");
    } finally {
      verifiedStore.close();
    }
  });
});
