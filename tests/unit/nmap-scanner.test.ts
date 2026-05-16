import { describe, expect, it } from "vitest";
import { NmapScanner } from "../../src/scanners/index.js";
import type { CommandRunner } from "../../src/scanners/system.js";

const hostDiscoveryXml = `<?xml version="1.0"?>
<nmaprun>
  <host>
    <status state="up"/>
    <address addr="192.168.31.10" addrtype="ipv4"/>
    <address addr="AA:BB:CC:DD:EE:FF" addrtype="mac" vendor="Acme"/>
    <hostnames>
      <hostname name="grafana.local"/>
    </hostnames>
  </host>
</nmaprun>`;

const portScanXml = `<?xml version="1.0"?>
<nmaprun>
  <host>
    <status state="up"/>
    <address addr="192.168.31.10" addrtype="ipv4"/>
    <ports>
      <port protocol="tcp" portid="3000">
        <state state="open"/>
        <service name="http" product="Vite dev server"/>
      </port>
      <port protocol="tcp" portid="8443">
        <state state="open"/>
        <service name="https" tunnel="ssl" product="Grafana"/>
      </port>
    </ports>
  </host>
</nmaprun>`;

const runner: CommandRunner = {
  async run(command, args = []) {
    if (command !== "nmap") {
      throw new Error(`unexpected command: ${command}`);
    }

    if (args.includes("-sn")) {
      return {
        stdout: hostDiscoveryXml,
        stderr: "",
        exitCode: 0
      };
    }

    return {
      stdout: portScanXml,
      stderr: "",
      exitCode: 0
    };
  }
};

describe("NmapScanner", () => {
  it("会解析主机发现与开放端口 XML", async () => {
    const scanner = new NmapScanner(runner);
    const context = {
      mode: "quick" as const,
      tcpConnectTimeoutMs: 800,
      httpRequestTimeoutMs: 1500,
      lanConcurrency: 32,
      discoveryPorts: [80, 443]
    };

    const hosts = await scanner.discoverHosts(["192.168.31.0/24"], context);
    const ports = await scanner.scanPorts(["192.168.31.10"], [3000, 8443], context);

    expect(hosts).toEqual([
      {
        address: "192.168.31.10",
        hostname: "grafana.local",
        aliases: ["grafana.local"],
        mac: "AA:BB:CC:DD:EE:FF",
        vendor: "Acme",
        source: "nmap:host-discovery"
      }
    ]);
    expect(ports).toEqual([
      {
        address: "192.168.31.10",
        port: 3000,
        source: "nmap:port-scan",
        hostname: null,
        preferredProtocol: "http",
        serviceHint: "http",
        serviceProduct: "Vite dev server"
      },
      {
        address: "192.168.31.10",
        port: 8443,
        source: "nmap:port-scan",
        hostname: null,
        preferredProtocol: "https",
        serviceHint: "https",
        serviceProduct: "Grafana"
      }
    ]);
  });
});

