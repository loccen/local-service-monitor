import { PassThrough } from "node:stream";
import { EventEmitter } from "node:events";
import { describe, expect, it } from "vitest";
import {
  DnsSdMdnsDiscovery,
  isLikelyWebServiceType,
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

  it("只把保守判断为 Web 面板的 service type 纳入扩展浏览", () => {
    expect(isLikelyWebServiceType("_http-alt._tcp")).toBe(true);
    expect(isLikelyWebServiceType("_web-panel._tcp")).toBe(true);
    expect(isLikelyWebServiceType("_web-dashboard._tcp")).toBe(true);
    expect(isLikelyWebServiceType("_workstation._tcp")).toBe(false);
    expect(isLikelyWebServiceType("_ssh._tcp")).toBe(false);
    expect(isLikelyWebServiceType("_services._dns-sd._udp")).toBe(false);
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
    expect(children).toHaveLength(4);
    expect(children.every((child) => child.killSignals[0] === "SIGTERM")).toBe(true);
  });

  it("会从 _services 枚举里补充 Web 相关 service type", async () => {
    const commands: string[] = [];
    const discovery = new DnsSdMdnsDiscovery({
      browseTypes: ["_http._tcp"],
      browseTimeoutMs: 20,
      resolveTimeoutMs: 20,
      resolveConcurrency: 1,
      killGraceMs: 10,
      lookupIpv4Addresses: async (hostname) =>
        hostname === "panelbox.local" ? ["192.168.31.90"] : [],
      spawnCommand: (_command, args) => {
        const key = args.join(" ");
        commands.push(key);
        let stdout = "";

        if (key === "-B _services._dns-sd._udp local") {
          stdout = `
Browsing for _services._dns-sd._udp.local.
Timestamp     A/R Flags if Domain               Service Type              Instance Name
10:03:12.111  Add     2  15 local.               _services._dns-sd._udp.  _http-alt._tcp
10:03:12.222  Add     2  15 local.               _services._dns-sd._udp.  _workstation._tcp
10:03:12.333  Add     2  15 local.               _services._dns-sd._udp.  _web-panel._tcp
`;
        } else if (key === "-B _http-alt._tcp local") {
          stdout = `
Browsing for _http-alt._tcp.local.
Timestamp     A/R Flags if Domain               Service Type              Instance Name
10:03:12.444  Add     2  15 local.               _http-alt._tcp.          Alt Panel
`;
        } else if (key === "-L Alt Panel _http-alt._tcp local") {
          stdout = `
Lookup Alt Panel._http-alt._tcp.local.
10:03:12.555  Alt Panel._http-alt._tcp.local. can be reached at panelbox.local.:8088 (interface 15)
 path=/console
`;
        } else if (key === "-B _web-panel._tcp local") {
          stdout = `
Browsing for _web-panel._tcp.local.
Timestamp     A/R Flags if Domain               Service Type              Instance Name
10:03:12.666  Add     2  15 local.               _web-panel._tcp.         Ops Panel
`;
        } else if (key === "-L Ops Panel _web-panel._tcp local") {
          stdout = `
Lookup Ops Panel._web-panel._tcp.local.
10:03:12.777  Ops Panel._web-panel._tcp.local. can be reached at panelbox.local.:8090 (interface 15)
 path=dashboard
`;
        }

        return new FakeSpawnedCommand(stdout);
      }
    });

    const result = await discovery.discover(["192.168.31.0/24"]);

    expect(commands).toContain("-B _services._dns-sd._udp local");
    expect(commands).toContain("-B _http-alt._tcp local");
    expect(commands).toContain("-B _web-panel._tcp local");
    expect(commands).not.toContain("-B _workstation._tcp local");
    expect(result.openPorts).toEqual([
      {
        address: "192.168.31.90",
        port: 8088,
        source: "mdns",
        sources: ["mdns"],
        hostname: "panelbox.local",
        preferredProtocol: "http",
        pathHint: "/console",
        serviceHint: "http"
      },
      {
        address: "192.168.31.90",
        port: 8090,
        source: "mdns",
        sources: ["mdns"],
        hostname: "panelbox.local",
        preferredProtocol: "http",
        pathHint: "/dashboard",
        serviceHint: "http"
      }
    ]);
  });
});
