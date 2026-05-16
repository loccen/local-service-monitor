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
import { ensureEnvironmentChecks, loadEnvironmentChecks } from "../../src/install/environment.js";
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
});
