import { createServer } from "node:http";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { probeServiceEndpoint } from "../../src/scanners/index.js";
import { createServerApp } from "../../src/server/app.js";

const tempRoots: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempRoots.splice(0).map((rootDir) => rm(rootDir, { recursive: true, force: true }))
  );
});

async function createTempRoot(): Promise<string> {
  const rootDir = await mkdtemp(resolve(tmpdir(), "lsm-detection-"));
  tempRoots.push(rootDir);
  return rootDir;
}

async function prepareWebDist(rootDir: string): Promise<void> {
  const webDistDir = resolve(rootDir, "dist/web");
  await mkdir(webDistDir, { recursive: true });
  await writeFile(
    resolve(webDistDir, "index.html"),
    await readFile(resolve(process.cwd(), "src/web/index.html"), "utf8"),
    "utf8"
  );
}

describe("本项目面板识别回归", () => {
  it("不会把 Local Service Monitor 面板识别成 spring-boot", async () => {
    const rootDir = await createTempRoot();
    await prepareWebDist(rootDir);
    const app = createServerApp(rootDir);
    const server = createServer(app);

    await new Promise<void>((resolvePromise) => {
      server.listen(0, "127.0.0.1", () => resolvePromise());
    });

    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("无法获取测试服务端口");
    }

    try {
      const result = await probeServiceEndpoint(
        {
          address: "127.0.0.1",
          port: address.port,
          source: "local-listen",
          bindAddress: "127.0.0.1",
          preferredProtocol: "http"
        },
        1500
      );

      expect(result).not.toBeNull();
      expect(result?.serviceType).toBe("unknown-web-service");
      expect(result?.evidence).toContain("HTTP 200");
    } finally {
      await new Promise<void>((resolvePromise, reject) => {
        server.close((error) => (error ? reject(error) : resolvePromise()));
      });
    }
  });
});
