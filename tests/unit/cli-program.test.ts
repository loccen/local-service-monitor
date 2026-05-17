import { Writable } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createProgram } from "../../src/cli/program.js";
import type { RuntimeStatus, Service } from "../../src/core/contracts.js";
import type { ManagedServiceOperationResult } from "../../src/mcp/contracts.js";
import type { AgentStatusItem, HostListItem, LsmRuntimeOperations } from "../../src/server/runtime.js";

class CaptureStream extends Writable {
  output = "";

  override _write(
    chunk: Buffer | string,
    _encoding: BufferEncoding,
    callback: (error?: Error | null) => void
  ): void {
    this.output += chunk.toString();
    callback();
  }
}

const originalArgv = process.argv.slice();

afterEach(() => {
  process.argv = [...originalArgv];
});

function createRuntimeStatus(): RuntimeStatus {
  return {
    activeCidr: "127.0.0.1/32",
    backendPreference: "builtin",
    lastScanAt: null,
    runningScan: null,
    environmentChecks: []
  };
}

function createService(overrides: Partial<Service> = {}): Service {
  return {
    id: "svc-1",
    hostAddress: "127.0.0.1",
    port: 3000,
    protocol: "http",
    url: "http://127.0.0.1:3000",
    displayName: "本地面板",
    statusCode: 200,
    title: "控制台",
    serverHeader: "vite",
    serviceType: "vite",
    confidence: 0.92,
    evidence: "http-title",
    sources: ["scan"],
    bindAddress: "0.0.0.0",
    processName: "node",
    processCommand: "npm run dev",
    processStartedAt: "2026-05-17T10:00:00.000Z",
    iconUrl: null,
    iconSource: "none",
    firstSeen: "2026-05-17T09:00:00.000Z",
    lastSeen: "2026-05-17T10:00:00.000Z",
    lastOpenedAt: null,
    lastStatus: "online",
    managedBy: "scan",
    projectPath: "/tmp/project-a",
    serviceName: "frontend",
    processId: 4321,
    desiredPort: 3000,
    healthCheckUrl: null,
    ...overrides
  };
}

function createHostListItem(overrides: Partial<HostListItem> = {}): HostListItem {
  return {
    address: "127.0.0.1",
    hostname: "localhost",
    aliases: [],
    mac: null,
    vendor: null,
    osName: "macOS",
    osVersion: "15.0",
    sources: ["scan"],
    lastStatus: "online",
    firstSeen: "2026-05-17T09:00:00.000Z",
    lastSeen: "2026-05-17T10:00:00.000Z",
    serviceCount: 1,
    services: [createService()],
    ...overrides
  };
}

function createRuntimeStub() {
  const detectedAgent: AgentStatusItem = {
    id: "codex-project",
    agentName: "codex",
    scope: "project",
    path: "/tmp/project/AGENTS.md",
    exists: true,
    hasManagedBlock: false,
    managedBlockHash: null,
    status: "detected",
    lastCheckedAt: "2026-05-17T10:00:00.000Z"
  };
  const startedResult: ManagedServiceOperationResult = {
    status: "started",
    message: "ok",
    managedService: null
  };
  const stoppedResult: ManagedServiceOperationResult = {
    status: "stopped",
    message: "ok",
    managedService: null
  };
  const restartedResult: ManagedServiceOperationResult = {
    status: "restarted",
    message: "ok",
    managedService: null
  };
  const restartManagedService = vi.fn(
    async (_input: Parameters<LsmRuntimeOperations["restartManagedService"]>[0]) => restartedResult
  );
  const startManagedService = vi.fn(
    async (_input: Parameters<LsmRuntimeOperations["startManagedService"]>[0]) => startedResult
  );
  const stopManagedService = vi.fn(
    async (_input: Parameters<LsmRuntimeOperations["stopManagedService"]>[0]) => stoppedResult
  );

  return {
    addServiceToGroup: vi.fn(),
    claimManagedService: vi.fn(),
    createGroup: vi.fn(),
    createScanTask: vi.fn(),
    deleteGroup: vi.fn(),
    detectAgents: vi.fn(async () => ({
      agents: [detectedAgent]
    })),
    getConfig: vi.fn(),
    getHost: vi.fn(),
    getIconAssetContent: vi.fn(),
    getManagedService: vi.fn(),
    getManagedServiceLogs: vi.fn(),
    getRuntimeStatus: vi.fn(async () => createRuntimeStatus()),
    getScan: vi.fn(),
    installAgentRules: vi.fn(async () => ({
      targets: [],
      writes: []
    })),
    listGroups: vi.fn(),
    listHosts: vi.fn(),
    listManagedServices: vi.fn(),
    listMcpCalls: vi.fn(),
    listScans: vi.fn(async () => ({
      currentScan: null,
      queue: [],
      recentScans: []
    })),
    listServices: vi.fn(),
    openService: vi.fn(),
    reconcileIconAssets: vi.fn(),
    registerManagedService: vi.fn(),
    releaseManagedService: vi.fn(),
    removeServiceFromGroup: vi.fn(),
    requestScanCancellation: vi.fn(),
    restartManagedService,
    runDoctor: vi.fn(async () => createRuntimeStatus()),
    runScan: vi.fn(),
    startManagedService,
    stopManagedService,
    syncServiceAutoIcon: vi.fn(),
    uploadServiceIcon: vi.fn(),
    updateConfig: vi.fn(),
    updateGroup: vi.fn(),
    updateService: vi.fn()
  } satisfies LsmRuntimeOperations & Record<string, ReturnType<typeof vi.fn>>;
}

describe("CLI 聚合命令", () => {
  it("hosts 会复用 runtime.listHosts 输出稳定 JSON", async () => {
    const runtime = createRuntimeStub();
    const stdout = new CaptureStream();
    const stderr = new CaptureStream();
    runtime.listHosts.mockResolvedValue({
      hosts: [createHostListItem()]
    });
    const program = createProgram({
      runtime,
      stdout,
      stderr
    });

    await program.parseAsync(["node", "lsm", "hosts"]);

    expect(runtime.listHosts).toHaveBeenCalledTimes(1);
    expect(JSON.parse(stdout.output)).toEqual({
      hosts: [createHostListItem()]
    });
    expect(stderr.output).toBe("");
  });

  it("services 会复用 runtime.listServices 输出稳定 JSON", async () => {
    const runtime = createRuntimeStub();
    const stdout = new CaptureStream();
    const stderr = new CaptureStream();
    runtime.listServices.mockResolvedValue({
      services: [createService()]
    });
    const program = createProgram({
      runtime,
      stdout,
      stderr
    });

    await program.parseAsync(["node", "lsm", "services"]);

    expect(runtime.listServices).toHaveBeenCalledTimes(1);
    expect(JSON.parse(stdout.output)).toEqual({
      services: [createService()]
    });
    expect(stderr.output).toBe("");
  });

  it("export --format json 会同时导出 hosts 和 services", async () => {
    const runtime = createRuntimeStub();
    const stdout = new CaptureStream();
    const stderr = new CaptureStream();
    runtime.listHosts.mockResolvedValue({
      hosts: [createHostListItem()]
    });
    runtime.listServices.mockResolvedValue({
      services: [createService()]
    });
    const program = createProgram({
      runtime,
      stdout,
      stderr
    });

    await program.parseAsync(["node", "lsm", "export", "--format", "json"]);

    expect(runtime.listHosts).toHaveBeenCalledTimes(1);
    expect(runtime.listServices).toHaveBeenCalledTimes(1);
    expect(JSON.parse(stdout.output)).toEqual({
      hosts: [createHostListItem()],
      services: [createService()]
    });
    expect(stderr.output).toBe("");
  });

  it("export --format csv 会导出服务维度 CSV", async () => {
    const runtime = createRuntimeStub();
    const stdout = new CaptureStream();
    const stderr = new CaptureStream();
    runtime.listServices.mockResolvedValue({
      services: [
        createService({
          displayName: "前端, 控制台",
          title: "控制台 \"首页\""
        })
      ]
    });
    const program = createProgram({
      runtime,
      stdout,
      stderr
    });

    await program.parseAsync(["node", "lsm", "export", "--format", "csv"]);

    expect(runtime.listHosts).not.toHaveBeenCalled();
    expect(runtime.listServices).toHaveBeenCalledTimes(1);
    expect(stdout.output).toBe(
      "id,hostAddress,port,protocol,url,displayName,title,serviceType,statusCode,lastStatus,managedBy,serviceName,projectPath,processName,processId,firstSeen,lastSeen,lastOpenedAt\n" +
      "svc-1,127.0.0.1,3000,http,http://127.0.0.1:3000,\"前端, 控制台\",\"控制台 \"\"首页\"\"\",vite,200,online,scan,frontend,/tmp/project-a,node,4321,2026-05-17T09:00:00.000Z,2026-05-17T10:00:00.000Z,\n"
    );
    expect(stderr.output).toBe("");
  });

  it("service start 会把命令和服务元数据转成受管服务启动输入", async () => {
    const runtime = createRuntimeStub();
    const stdout = new CaptureStream();
    const stderr = new CaptureStream();
    const program = createProgram({
      runtime,
      stdout,
      stderr
    });

    await program.parseAsync([
      "node",
      "lsm",
      "service",
      "start",
      "--name",
      "frontend",
      "--project-path",
      "/tmp/project-a",
      "--cwd",
      "/tmp/project-a/apps/web",
      "--port",
      "5173",
      "--env",
      "PORT=5173",
      "--",
      "npm",
      "run",
      "dev"
    ]);

    expect(runtime.startManagedService).toHaveBeenCalledTimes(1);
    expect(runtime.startManagedService.mock.calls[0]?.[0]).toMatchObject({
      projectPath: "/tmp/project-a",
      serviceName: "frontend",
      cwd: "/tmp/project-a/apps/web",
      desiredPort: 5173,
      env: {
        PORT: "5173"
      },
      command: "npm run dev",
      agent: {
        agentName: "cli",
        startedBy: "lsm-cli"
      }
    });
    expect(stdout.output).toContain("\"status\": \"started\"");
    expect(stderr.output).toBe("");
  });

  it("agents install-rules 会先检测目标再把选中的 id 交给安装入口", async () => {
    const runtime = createRuntimeStub();
    const stdout = new CaptureStream();
    const stderr = new CaptureStream();
    const program = createProgram({
      runtime,
      stdout,
      stderr
    });

    await program.parseAsync([
      "node",
      "lsm",
      "agents",
      "install-rules",
      "--project-path",
      "/tmp/project-a",
      "--target",
      "codex-project",
      "--yes"
    ]);

    expect(runtime.detectAgents).toHaveBeenCalledWith("/tmp/project-a");
    expect(runtime.installAgentRules).toHaveBeenCalledWith({
      projectPath: "/tmp/project-a",
      targetIds: ["codex-project"],
      createIfMissing: false
    });
    expect(stdout.output).toContain("\"writes\": []");
    expect(stderr.output).toBe("");
  });
});
