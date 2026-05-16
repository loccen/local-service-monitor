import { describe, expect, it } from "vitest";
import type { CommandRunner } from "../../src/scanners/system.js";
import {
  parseLsofListenOutput,
  parsePortExpression,
  resolveDefaultRouteNetwork,
  resolveTargetPorts
} from "../../src/scanners/index.js";

const routeRunner: CommandRunner = {
  async run(command) {
    if (command === "route") {
      return {
        stdout: `   route to: default
destination: default
    gateway: 192.168.31.1
  interface: en0
`,
        stderr: "",
        exitCode: 0
      };
    }

    throw new Error(`unexpected command: ${command}`);
  }
};

describe("扫描网络辅助函数", () => {
  it("会解析端口表达式与默认端口集合", () => {
    expect(parsePortExpression("80,443,3000-3002,443")).toEqual([
      80,
      443,
      3000,
      3001,
      3002
    ]);

    expect(
      resolveTargetPorts({
        mode: "quick",
        defaultPorts: [80, 443],
        localListeningPorts: [5173],
        knownPorts: [3000]
      })
    ).toEqual([80, 443, 3000, 5173]);
  });

  it("会解析 lsof 监听端口输出", () => {
    const parsed = parseLsofListenOutput(`
p123
cnode
n127.0.0.1:3000
n*:8080
p456
cnginx
n[::1]:8443
`);

    expect(parsed).toEqual([
      {
        bindAddress: "127.0.0.1",
        port: 3000,
        processId: 123,
        processName: "node"
      },
      {
        bindAddress: "*",
        port: 8080,
        processId: 123,
        processName: "node"
      },
      {
        bindAddress: "::1",
        port: 8443,
        processId: 456,
        processName: "nginx"
      }
    ]);
  });

  it("会根据默认路由网卡推导 CIDR", async () => {
    const route = await resolveDefaultRouteNetwork({
      commandRunner: routeRunner,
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
        ],
        en0: [
          {
            address: "192.168.31.52",
            netmask: "255.255.255.0",
            family: "IPv4",
            mac: "de:ad:be:ef:00:01",
            internal: false,
            cidr: "192.168.31.52/24"
          }
        ]
      })
    });

    expect(route).toEqual({
      interfaceName: "en0",
      address: "192.168.31.52",
      cidr: "192.168.31.0/24",
      prefixLength: 24,
      netmask: "255.255.255.0"
    });
  });
});

