import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { PassThrough } from "node:stream";
import { EventEmitter } from "node:events";
import { afterEach, describe, expect, it } from "vitest";
import { openSqliteDataStore } from "../../src/db/index.js";
import { DnsSdMdnsDiscovery, runScan } from "../../src/scanners/index.js";
import type { MdnsDiscovery } from "../../src/scanners/index.js";
import type { CommandRunner } from "../../src/scanners/system.js";

const tempRoots: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempRoots.splice(0).map((rootDir) => rm(rootDir, { recursive: true, force: true }))
  );
});

async function createTempRoot(): Promise<string> {
  const rootDir = await mkdtemp(resolve(tmpdir(), "lsm-scanning-"));
  tempRoots.push(rootDir);
  return rootDir;
}

class FakeSpawnedCommand extends EventEmitter {
  readonly stdout = new PassThrough();
  readonly stderr = new PassThrough();

  constructor(stdout = "", stderr = "") {
    super();

    queueMicrotask(() => {
      if (stdout) {
        this.stdout.write(stdout, "utf8");
      }

      if (stderr) {
        this.stderr.write(stderr, "utf8");
      }

      this.stdout.end();
      this.stderr.end();
      this.emit("close", 0, null);
    });
  }

  kill(): boolean {
    return true;
  }
}

function createHandler(): (
  request: IncomingMessage,
  response: ServerResponse
) => void {
  return (request, response) => {
    if (request.url === "/favicon.ico") {
      response.writeHead(200, {
        "content-type": "image/x-icon"
      });
      response.end("icon");
      return;
    }

    if (request.url === "/actuator/health") {
      response.writeHead(404, {
        "content-type": "application/json"
      });
      response.end("{\"status\":\"NOT_FOUND\"}");
      return;
    }

    response.writeHead(200, {
      "content-type": "text/html; charset=utf-8",
      server: "vite"
    });
    response.end(`<!doctype html>
<html>
  <head>
    <title>Vite + React + TS</title>
    <link rel="icon" href="/favicon.ico" />
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/@vite/client"></script>
  </body>
</html>`);
  };
}

async function startTestServer(): Promise<{ server: ReturnType<typeof createServer>; port: number }> {
  const server = createServer(createHandler());

  await new Promise<void>((resolvePromise) => {
    server.listen(0, "127.0.0.1", () => resolvePromise());
  });

  const address = server.address();

  if (!address || typeof address === "string") {
    throw new Error("无法获取测试服务端口");
  }

  return {
    server,
    port: address.port
  };
}

describe("扫描写库集成", () => {
  it("会探测本机服务并保留用户编辑字段", async () => {
    const rootDir = await createTempRoot();
    const store = openSqliteDataStore({ rootDir });
    const { server, port } = await startTestServer();
    const runner: CommandRunner = {
      async run(command) {
        if (command === "lsof") {
          return {
            stdout: `p999\ncnode\nn127.0.0.1:${port}\n`,
            stderr: "",
            exitCode: 0
          };
        }

        if (command === "route") {
          return {
            stdout: "interface: lo0\nsource: 127.0.0.1\n",
            stderr: "",
            exitCode: 0
          };
        }

        if (command === "arp") {
          return {
            stdout: `? (127.0.0.1) at aa:bb:cc:dd:ee:ff on lo0 ifscope [ethernet]\n`,
            stderr: "",
            exitCode: 0
          };
        }

        throw new Error(`mock command unavailable: ${command}`);
      }
    };

    try {
      const first = await runScan({
        store,
        rootDir,
        mode: "quick",
        scannerPreference: "builtin",
        targetCidrs: ["127.0.0.1/32"],
        ports: [port],
        commandRunner: runner,
        networkInterfacesProvider: () => ({
          lo0: [
            {
              address: "127.0.0.1",
              netmask: "255.0.0.0",
              family: "IPv4",
              mac: "00:00:00:00:00:00",
              internal: true,
              cidr: "127.0.0.1/8"
            }
          ]
        })
      });

      expect(first.backendUsed).toBe("builtin");
      expect(first.services).toHaveLength(1);
      expect(first.services[0]?.serviceType).toBe("vite-dev");
      expect(first.services[0]?.processName).toBe("node");
      expect(first.services[0]?.iconUrl).toMatch(/^\/api\/icon-assets\/.+\/content$/);
      expect(store.repositories.iconAssets.listByService(first.services[0]!.id)).toHaveLength(1);
      expect(first.run.counts?.servicesDiscovered).toBe(1);
      expect(first.hosts[0]?.mac).toBe("aa:bb:cc:dd:ee:ff");
      expect(first.hosts[0]?.sources).toContain("arp");

      store.repositories.services.updateUserPreferences(first.services[0].id, {
        displayName: "用户手工命名"
      });

      const second = await runScan({
        store,
        rootDir,
        mode: "refresh",
        scannerPreference: "builtin",
        targetCidrs: ["127.0.0.1/32"],
        ports: [port],
        commandRunner: runner,
        networkInterfacesProvider: () => ({
          lo0: [
            {
              address: "127.0.0.1",
              netmask: "255.0.0.0",
              family: "IPv4",
              mac: "00:00:00:00:00:00",
              internal: true,
              cidr: "127.0.0.1/8"
            }
          ]
        })
      });

      expect(second.services[0]?.displayName).toBe("用户手工命名");
      expect(store.repositories.scanRuns.list()).toHaveLength(2);
    } finally {
      store.close();
      await new Promise<void>((resolvePromise, reject) => {
        server.close((error) => (error ? reject(error) : resolvePromise()));
      });
    }
  }, 10_000);

  it("在开始前收到取消信号时会把任务标记为 cancelled", async () => {
    const rootDir = await createTempRoot();
    const store = openSqliteDataStore({ rootDir });
    const controller = new AbortController();
    controller.abort("2026-05-17T10:00:05.000Z");

    try {
      await expect(
        runScan({
          store,
          rootDir,
          scanRunId: "scan-cancelled",
          mode: "quick",
          scannerPreference: "builtin",
          targetCidrs: ["127.0.0.1/32"],
          ports: [3000],
          abortSignal: controller.signal,
          commandRunner: {
            async run(command) {
              throw new Error(`unexpected command: ${command}`);
            }
          }
        })
      ).rejects.toMatchObject({
        code: "SCAN_CANCELLED"
      });

      expect(store.repositories.scanRuns.get("scan-cancelled")).toMatchObject({
        id: "scan-cancelled",
        status: "cancelled",
        cancelRequestedAt: "2026-05-17T10:00:05.000Z"
      });
    } finally {
      store.close();
    }
  });

  it("refresh 未再探测到已发现服务时，会标记为 offline 并保留最近在线时间", async () => {
    const rootDir = await createTempRoot();
    const store = openSqliteDataStore({ rootDir });
    const { server, port } = await startTestServer();
    const onlineRunner: CommandRunner = {
      async run(command) {
        if (command === "lsof") {
          return {
            stdout: `p999\ncnode\nn127.0.0.1:${port}\n`,
            stderr: "",
            exitCode: 0
          };
        }

        if (command === "route") {
          return {
            stdout: "interface: lo0\nsource: 127.0.0.1\n",
            stderr: "",
            exitCode: 0
          };
        }

        if (command === "arp") {
          return {
            stdout: "",
            stderr: "",
            exitCode: 0
          };
        }

        throw new Error(`mock command unavailable: ${command}`);
      }
    };

    try {
      const first = await runScan({
        store,
        rootDir,
        mode: "quick",
        scannerPreference: "builtin",
        targetCidrs: ["127.0.0.1/32"],
        ports: [port],
        commandRunner: onlineRunner,
        networkInterfacesProvider: () => ({
          lo0: [
            {
              address: "127.0.0.1",
              netmask: "255.0.0.0",
              family: "IPv4",
              mac: "00:00:00:00:00:00",
              internal: true,
              cidr: "127.0.0.1/8"
            }
          ]
        })
      });

      const serviceId = first.services[0]?.id;
      const onlineLastSeen = first.services[0]?.lastSeen;

      await new Promise<void>((resolvePromise, reject) => {
        server.close((error) => (error ? reject(error) : resolvePromise()));
      });

      const offlineRunner: CommandRunner = {
        async run(command) {
          if (command === "lsof") {
            return {
              stdout: "",
              stderr: "",
              exitCode: 0
            };
          }

          if (command === "route") {
            return {
              stdout: "interface: lo0\nsource: 127.0.0.1\n",
              stderr: "",
              exitCode: 0
            };
          }

          if (command === "arp") {
            return {
              stdout: "",
              stderr: "",
              exitCode: 0
            };
          }

          throw new Error(`mock command unavailable: ${command}`);
        }
      };

      await runScan({
        store,
        rootDir,
        mode: "refresh",
        scannerPreference: "builtin",
        targetCidrs: ["127.0.0.1/32"],
        ports: [port],
        commandRunner: offlineRunner,
        networkInterfacesProvider: () => ({
          lo0: [
            {
              address: "127.0.0.1",
              netmask: "255.0.0.0",
              family: "IPv4",
              mac: "00:00:00:00:00:00",
              internal: true,
              cidr: "127.0.0.1/8"
            }
          ]
        })
      });

      const offlineService = serviceId
        ? store.repositories.services.get(serviceId)
        : null;

      expect(offlineService?.lastStatus).toBe("offline");
      expect(offlineService?.lastSeen).toBe(onlineLastSeen);
    } finally {
      store.close();
    }
  }, 10_000);

  it("会把 mdns 主机与端口来源并进现有扫描结果", async () => {
    const rootDir = await createTempRoot();
    const store = openSqliteDataStore({ rootDir });
    const { server, port } = await startTestServer();
    const runner: CommandRunner = {
      async run(command) {
        if (command === "lsof") {
          return {
            stdout: "",
            stderr: "",
            exitCode: 0
          };
        }

        if (command === "route") {
          return {
            stdout: "interface: lo0\nsource: 127.0.0.1\n",
            stderr: "",
            exitCode: 0
          };
        }

        if (command === "arp") {
          return {
            stdout: "",
            stderr: "",
            exitCode: 0
          };
        }

        throw new Error(`mock command unavailable: ${command}`);
      }
    };
    const mdnsDiscovery: MdnsDiscovery = {
      async discover() {
        return {
          hosts: [
            {
              address: "127.0.0.1",
              hostname: "devbox.local",
              aliases: ["Local UI"],
              mac: null,
              vendor: null,
              source: "mdns"
            }
          ],
          openPorts: [
            {
              address: "127.0.0.1",
              port,
              source: "mdns",
              preferredProtocol: "http",
              pathHint: "/app"
            }
          ]
        };
      }
    };

    try {
      const result = await runScan({
        store,
        rootDir,
        mode: "quick",
        scannerPreference: "builtin",
        targetCidrs: ["127.0.0.1/32"],
        ports: [port],
        commandRunner: runner,
        mdnsDiscovery,
        networkInterfacesProvider: () => ({
          lo0: [
            {
              address: "127.0.0.1",
              netmask: "255.0.0.0",
              family: "IPv4",
              mac: "00:00:00:00:00:00",
              internal: true,
              cidr: "127.0.0.1/8"
            }
          ]
        })
      });

      expect(result.hosts).toEqual([
        expect.objectContaining({
          address: "127.0.0.1",
          hostname: "devbox.local",
          aliases: expect.arrayContaining(["Local UI"]),
          sources: expect.arrayContaining(["builtin:tcp-connect", "mdns"])
        })
      ]);
      expect(result.services).toEqual([
        expect.objectContaining({
          hostAddress: "127.0.0.1",
          port,
          url: `http://127.0.0.1:${port}/app`,
          sources: expect.arrayContaining(["builtin:tcp-connect", "mdns"])
        })
      ]);
    } finally {
      store.close();
      await new Promise<void>((resolvePromise, reject) => {
        server.close((error) => (error ? reject(error) : resolvePromise()));
      });
    }
  });

  it("会把枚举出的 http-alt 服务带着 path hint 写进最终服务结果", async () => {
    const rootDir = await createTempRoot();
    const store = openSqliteDataStore({ rootDir });
    const { server, port } = await startTestServer();
    const runner: CommandRunner = {
      async run(command) {
        if (command === "lsof") {
          return {
            stdout: "",
            stderr: "",
            exitCode: 0
          };
        }

        if (command === "route") {
          return {
            stdout: "interface: lo0\nsource: 127.0.0.1\n",
            stderr: "",
            exitCode: 0
          };
        }

        if (command === "arp") {
          return {
            stdout: "",
            stderr: "",
            exitCode: 0
          };
        }

        throw new Error(`mock command unavailable: ${command}`);
      }
    };
    const mdnsDiscovery = new DnsSdMdnsDiscovery({
      browseTypes: ["_http._tcp"],
      browseTimeoutMs: 20,
      resolveTimeoutMs: 20,
      lookupIpv4Addresses: async (hostname) =>
        hostname === "devbox.local" ? ["127.0.0.1"] : [],
      spawnCommand: (_command, args) => {
        const key = args.join(" ");
        let stdout = "";

        if (key === "-B _services._dns-sd._udp local") {
          stdout = `
Browsing for _services._dns-sd._udp.local.
Timestamp     A/R Flags if Domain               Service Type              Instance Name
10:03:12.111  Add     2  15 local.               _services._dns-sd._udp.  _http-alt._tcp
`;
        } else if (key === "-B _http-alt._tcp local") {
          stdout = `
Browsing for _http-alt._tcp.local.
Timestamp     A/R Flags if Domain               Service Type              Instance Name
10:03:12.222  Add     2  15 local.               _http-alt._tcp.          Local UI
`;
        } else if (key === "-L Local UI _http-alt._tcp local") {
          stdout = `
Lookup Local UI._http-alt._tcp.local.
10:03:12.333  Local UI._http-alt._tcp.local. can be reached at devbox.local.:${port} (interface 15)
 path=/app
`;
        }

        return new FakeSpawnedCommand(stdout);
      }
    });

    try {
      const result = await runScan({
        store,
        rootDir,
        mode: "quick",
        scannerPreference: "builtin",
        targetCidrs: ["127.0.0.1/32"],
        ports: [port],
        commandRunner: runner,
        mdnsDiscovery,
        networkInterfacesProvider: () => ({
          lo0: [
            {
              address: "127.0.0.1",
              netmask: "255.0.0.0",
              family: "IPv4",
              mac: "00:00:00:00:00:00",
              internal: true,
              cidr: "127.0.0.1/8"
            }
          ]
        })
      });

      expect(result.services).toEqual([
        expect.objectContaining({
          hostAddress: "127.0.0.1",
          port,
          url: `http://127.0.0.1:${port}/app`,
          sources: expect.arrayContaining(["builtin:tcp-connect", "mdns"])
        })
      ]);
    } finally {
      store.close();
      await new Promise<void>((resolvePromise, reject) => {
        server.close((error) => (error ? reject(error) : resolvePromise()));
      });
    }
  });
});
