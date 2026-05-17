import { PassThrough } from "node:stream";
import { EventEmitter } from "node:events";
import { describe, expect, it } from "vitest";
import {
  DnsSdMdnsDiscovery,
  parseDnsSdBrowseOutput,
  parseDnsSdResolveOutput
} from "../../src/scanners/index.js";

class FakeSpawnedCommand extends EventEmitter {
  readonly stdout = new PassThrough();
  readonly stderr = new PassThrough();
  readonly killSignals: Array<NodeJS.Signals | number | undefined> = [];
  private closed = false;

  constructor(stdout = "", stderr = "") {
    super();

    queueMicrotask(() => {
      if (stdout) {
        this.stdout.write(stdout, "utf8");
      }

      if (stderr) {
        this.stderr.write(stderr, "utf8");
      }
    });
  }

  kill(signal?: NodeJS.Signals | number): boolean {
    this.killSignals.push(signal);

    queueMicrotask(() => {
      this.close();
    });

    return true;
  }

  close(): void {
    if (this.closed) {
      return;
    }

    this.closed = true;
    this.stdout.end();
    this.stderr.end();
    this.emit("close", 0, null);
  }
}

describe("mDNS 辅助发现", () => {
  it("会解析 dns-sd 浏览与解析输出", () => {
    const browseOutput = `
Browsing for _http._tcp.local.
Timestamp     A/R Flags if Domain               Service Type         Instance Name
10:03:12.111  Add     2  15 local.               _http._tcp.         Local UI
10:03:12.222  Add     2  15 local.               _http._tcp.         Local UI
`;
    const resolveOutput = `
Lookup Local UI._http._tcp.local.
10:03:12.333  Local UI._http._tcp.local. can be reached at devbox.local.:4317 (interface 15)
 path=/app
`;

    expect(parseDnsSdBrowseOutput(browseOutput, "_http._tcp")).toEqual([
      {
        serviceType: "_http._tcp",
        instanceName: "Local UI"
      }
    ]);
    expect(parseDnsSdResolveOutput(resolveOutput, "_http._tcp", "Local UI")).toEqual({
      serviceType: "_http._tcp",
      instanceName: "Local UI",
      hostname: "devbox.local",
      port: 4317,
      pathHint: "/app"
    });
  });

  it("会在超时后结束 dns-sd 子进程，并产出主机和端口结果", async () => {
    const children: FakeSpawnedCommand[] = [];
    const discovery = new DnsSdMdnsDiscovery({
      browseTypes: ["_http._tcp", "_https._tcp"],
      browseTimeoutMs: 20,
      resolveTimeoutMs: 20,
      resolveConcurrency: 1,
      killGraceMs: 10,
      lookupIpv4Addresses: async (hostname) =>
        hostname === "devbox.local" ? ["192.168.31.88"] : [],
      spawnCommand: (_command, args) => {
        const key = args.join(" ");
        let stdout = "";

        if (key === "-B _http._tcp local") {
          stdout = `
Browsing for _http._tcp.local.
Timestamp     A/R Flags if Domain               Service Type         Instance Name
10:03:12.111  Add     2  15 local.               _http._tcp.         Local UI
`;
        } else if (key === "-L Local UI _http._tcp local") {
          stdout = `
Lookup Local UI._http._tcp.local.
10:03:12.333  Local UI._http._tcp.local. can be reached at devbox.local.:4317 (interface 15)
 path=/app
`;
        }

        const child = new FakeSpawnedCommand(stdout);
        children.push(child);
        return child;
      }
    });

    const result = await discovery.discover(["192.168.31.0/24"]);

    expect(result.hosts).toEqual([
      {
        address: "192.168.31.88",
        hostname: "devbox.local",
        aliases: ["Local UI"],
        mac: null,
        vendor: null,
        source: "mdns"
      }
    ]);
    expect(result.openPorts).toEqual([
      {
        address: "192.168.31.88",
        port: 4317,
        source: "mdns",
        sources: ["mdns"],
        hostname: "devbox.local",
        preferredProtocol: "http",
        pathHint: "/app",
        serviceHint: "http"
      }
    ]);
    expect(children).toHaveLength(3);
    expect(children.every((child) => child.killSignals[0] === "SIGTERM")).toBe(true);
  });
});
