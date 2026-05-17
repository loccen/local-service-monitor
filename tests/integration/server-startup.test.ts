import type { Server as HttpServer } from "node:http";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createRuntimePaths } from "../../src/core/paths.js";
import { openSqliteDataStore } from "../../src/db/index.js";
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

async function waitForServiceIconUrl(
  rootDir: string,
  serviceId: string,
  expectedIconUrl: string,
  attempts = 30
): Promise<string> {
  let lastIconUrl: string | null = null;

  for (let index = 0; index < attempts; index += 1) {
    const store = openSqliteDataStore({ rootDir });

    try {
      lastIconUrl = store.repositories.services.get(serviceId)?.iconUrl ?? null;
      if (lastIconUrl === expectedIconUrl) {
        return lastIconUrl;
      }
    } finally {
      store.close();
    }

    await delay(100);
  }

  throw new Error(
    `未等到服务图标回写，serviceId=${serviceId} current=${String(lastIconUrl)} expected=${expectedIconUrl}`
  );
}

describe("服务启动链路", () => {
  it("lsm serve 启动后会回写历史 remote icon 并复用已落库资产", async () => {
    const rootDir = await createTempRoot();
    const paths = createRuntimePaths(rootDir);
    const serviceId = "service-startup-reuse";
    const assetId = "asset-startup-reuse";
    const remoteIconUrl = "http://127.0.0.1:9/history-favicon.ico";
    const expectedIconUrl = `/api/icon-assets/${assetId}/content`;
    const assetPath = resolve(paths.iconsDir, "startup-reuse-icon.png");

    await writeFile(assetPath, "startup-reuse-icon", "utf8");

    const store = openSqliteDataStore({ rootDir });

    try {
      store.repositories.hosts.upsertDiscoveredHost({
        address: "127.0.0.1",
        hostname: "localhost",
        aliases: ["localhost"],
        mac: null,
        vendor: null,
        osName: null,
        osVersion: null,
        sources: ["test"],
        lastStatus: "online",
        firstSeen: "2026-05-17T10:00:00.000Z",
        lastSeen: "2026-05-17T10:00:00.000Z"
      });
      store.repositories.services.upsertDiscoveredService({
        id: serviceId,
        hostAddress: "127.0.0.1",
        port: 4311,
        protocol: "http",
        url: "http://127.0.0.1:4311",
        displayName: "启动回写图标服务",
        statusCode: 200,
        title: "启动回写图标服务",
        serverHeader: "test",
        serviceType: "test-http",
        confidence: 100,
        evidence: "startup-test",
        sources: ["test"],
        bindAddress: "127.0.0.1",
        processName: "node",
        processCommand: "node server.js",
        processStartedAt: "2026-05-17T10:00:00.000Z",
        iconUrl: remoteIconUrl,
        iconSource: "auto",
        firstSeen: "2026-05-17T10:00:00.000Z",
        lastSeen: "2026-05-17T10:00:00.000Z",
        lastOpenedAt: null,
        lastStatus: "online",
        managedBy: "scan",
        projectPath: null,
        serviceName: null,
        processId: 1234,
        desiredPort: 4311,
        healthCheckUrl: null
      });
      store.repositories.iconAssets.save({
        id: assetId,
        serviceId,
        source: "auto-favicon",
        sourceUrl: remoteIconUrl,
        localPath: assetPath,
        mimeType: "image/png",
        hash: "startup-reuse-hash",
        createdAt: "2026-05-17T10:00:00.000Z"
      });
    } finally {
      store.close();
    }

    const server = await startServer({
      host: "127.0.0.1",
      port: 0,
      rootDir
    });
    tempServers.push(server);

    await expect(waitForServiceIconUrl(rootDir, serviceId, expectedIconUrl)).resolves.toBe(
      expectedIconUrl
    );

    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("无法获取服务启动端口");
    }

    const response = await fetch(`http://127.0.0.1:${address.port}${expectedIconUrl}`);
    expect(response.status).toBe(200);
    expect(Buffer.from(await response.arrayBuffer()).toString("utf8")).toBe("startup-reuse-icon");
  });
});
