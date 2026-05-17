import { Writable } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createProgram } from "../../src/cli/program.js";
import type { RuntimeStatus } from "../../src/core/contracts.js";
import type { ManagedServiceOperationResult } from "../../src/mcp/contracts.js";
import type { AgentStatusItem, LsmRuntimeOperations } from "../../src/server/runtime.js";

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
