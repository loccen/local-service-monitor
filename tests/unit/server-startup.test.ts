import type { Server as HttpServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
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
});
