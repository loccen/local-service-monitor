import type { Server as HttpServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LsmRuntimeOperations } from "../../src/server/runtime.js";
import { startServer } from "../../src/server/index.js";

const tempRoots: string[] = [];
const tempServers: HttpServer[] = [];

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
  const rootDir = await mkdtemp(resolve(tmpdir(), "lsm-server-startup-"));
  tempRoots.push(rootDir);
  return rootDir;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
}

function createDeferred() {
  let resolvePromise: (() => void) | null = null;
  const promise = new Promise<void>((resolve) => {
    resolvePromise = resolve;
  });

  return {
    promise,
    resolve() {
      resolvePromise?.();
    }
  };
}

describe("服务启动轻量检测", () => {
  it("startServer 会在后台执行轻量检测而不是阻塞监听", async () => {
    const rootDir = await createTempRoot();
    const deferred = createDeferred();
    const startupWarmup = vi.fn(() => deferred.promise);

    const result = await Promise.race([
      startServer({
        host: "127.0.0.1",
        port: 0,
        rootDir,
        startupWarmup
      }),
      delay(300).then(() => "timeout" as const)
    ]);

    expect(result).not.toBe("timeout");
    expect(startupWarmup).toHaveBeenCalledWith(rootDir);

    const server = result as HttpServer;
    tempServers.push(server);
    deferred.resolve();
  });

  it("startServer 会启动并在关闭时停止后台扫描调度器", async () => {
    const rootDir = await createTempRoot();
    const scheduler = {
      start: vi.fn(),
      reschedule: vi.fn(),
      stop: vi.fn()
    };

    const server = await startServer({
      host: "127.0.0.1",
      port: 0,
      rootDir,
      schedulerFactory: () => scheduler
    });

    expect(scheduler.start).toHaveBeenCalledTimes(1);

    await new Promise<void>((resolvePromise, reject) => {
      server.close((error) => (error ? reject(error) : resolvePromise()));
    });

    expect(scheduler.stop).toHaveBeenCalledTimes(1);
  });

  it("startServer 会在配置更新时重排后台扫描调度器", async () => {
    const rootDir = await createTempRoot();
    const scheduler = {
      start: vi.fn(),
      reschedule: vi.fn(),
      stop: vi.fn()
    };
    const unsubscribe = vi.fn();
    const onConfigUpdated = vi.fn((_listener: () => void) => unsubscribe);
    const runtime = {
      getConfig: vi.fn().mockResolvedValue({
        quickScanIntervalSeconds: 60
      }),
      scheduleBackgroundScan: vi.fn().mockResolvedValue({
        action: "skipped",
        reason: "scan-pending"
      }),
      onConfigUpdated
    } as unknown as LsmRuntimeOperations & {
      getConfig: () => Promise<{ quickScanIntervalSeconds: number }>;
      scheduleBackgroundScan: () => Promise<{
        action: "started" | "skipped";
        mode?: "quick" | "refresh" | "full";
        reason?: string;
        scanId?: string;
      }>;
      onConfigUpdated: (listener: () => void) => () => void;
    };

    const server = await startServer({
      host: "127.0.0.1",
      port: 0,
      rootDir,
      runtime,
      startupWarmup: vi.fn(async () => undefined),
      schedulerFactory: () => scheduler
    });

    expect(onConfigUpdated).toHaveBeenCalledTimes(1);
    const triggerConfigChange = onConfigUpdated.mock.calls[0]?.[0] as (() => void) | undefined;
    if (!triggerConfigChange) {
      throw new Error("未注册配置更新监听。");
    }
    triggerConfigChange();
    expect(scheduler.reschedule).toHaveBeenCalledTimes(1);

    await new Promise<void>((resolvePromise, reject) => {
      server.close((error) => (error ? reject(error) : resolvePromise()));
    });

    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(scheduler.stop).toHaveBeenCalledTimes(1);
  });

  it("startServer 会按 quickScanIntervalSeconds 触发后台扫描", async () => {
    const rootDir = await createTempRoot();
    const scheduleBackgroundScan = vi.fn().mockResolvedValue({
      action: "started",
      mode: "quick",
      scanId: "scan-background-1"
    });
    const runtime = {
      getConfig: vi.fn().mockResolvedValue({
        quickScanIntervalSeconds: 1
      }),
      scheduleBackgroundScan
    } as unknown as LsmRuntimeOperations & {
      getConfig: () => Promise<{ quickScanIntervalSeconds: number }>;
      scheduleBackgroundScan: () => Promise<{
        action: "started" | "skipped";
        mode?: "quick" | "refresh" | "full";
        reason?: string;
        scanId?: string;
      }>;
    };

    const server = await startServer({
      host: "127.0.0.1",
      port: 0,
      rootDir,
      runtime,
      startupWarmup: vi.fn(async () => undefined)
    });
    tempServers.push(server);

    await vi.waitFor(() => {
      expect(scheduleBackgroundScan).toHaveBeenCalledTimes(1);
    }, {
      timeout: 2_500,
      interval: 50
    });
  });
});
