import { createConnection } from "node:net";
import type {
  DetectedServiceRecord,
  DiscoveredHost,
  OpenPortRecord,
  ScannerContext,
  ServiceScanner
} from "./contracts.js";
import { probeServiceEndpoint } from "./http.js";
import { expandTargetCidr } from "./network.js";
import { mapWithConcurrency } from "./utils.js";

async function probeTcpPort(
  address: string,
  port: number,
  timeoutMs: number
): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = createConnection({
      host: address,
      port
    });
    let settled = false;

    const finalize = (value: boolean) => {
      if (settled) {
        return;
      }

      settled = true;
      socket.destroy();
      resolve(value);
    };

    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finalize(true));
    socket.once("timeout", () => finalize(false));
    socket.once("error", () => finalize(false));
  });
}

export class BuiltinScanner implements ServiceScanner {
  readonly backend = "builtin" as const;

  async discoverHosts(
    targetCidrs: string[],
    context: ScannerContext
  ): Promise<DiscoveredHost[]> {
    const targets = targetCidrs.flatMap((target) => expandTargetCidr(target));
    const probes = await mapWithConcurrency<string, DiscoveredHost | null>(
      targets,
      context.lanConcurrency,
      async (address) => {
        for (const port of context.discoveryPorts) {
          if (await probeTcpPort(address, port, context.tcpConnectTimeoutMs)) {
            return {
              address,
              hostname: null,
              aliases: [],
              mac: null,
              vendor: null,
              source: "builtin:tcp-connect"
            } satisfies DiscoveredHost;
          }
        }

        return null;
      }
    );

    return probes.filter((probe): probe is DiscoveredHost => probe !== null);
  }

  async scanPorts(
    targets: string[],
    ports: number[],
    context: ScannerContext
  ): Promise<OpenPortRecord[]> {
    const combinations = targets.flatMap((address) =>
      ports.map((port) => ({ address, port }))
    );
    const results = await mapWithConcurrency<
      { address: string; port: number },
      OpenPortRecord | null
    >(
      combinations,
      context.lanConcurrency,
      async ({ address, port }) => {
        const open = await probeTcpPort(address, port, context.tcpConnectTimeoutMs);

        if (!open) {
          return null;
        }

        return {
          address,
          port,
          source: "builtin:tcp-connect",
          preferredProtocol: port === 443 || port === 8443 ? "https" : null
        } satisfies OpenPortRecord;
      }
    );

    return results.filter((item): item is OpenPortRecord => item !== null);
  }

  async detectServices(
    openPorts: OpenPortRecord[],
    context: ScannerContext
  ): Promise<DetectedServiceRecord[]> {
    const detected = await mapWithConcurrency<
      OpenPortRecord,
      DetectedServiceRecord | null
    >(
      openPorts,
      Math.max(1, Math.min(16, context.lanConcurrency)),
      (openPort) => probeServiceEndpoint(openPort, context.httpRequestTimeoutMs)
    );

    return detected.filter((item): item is DetectedServiceRecord => item !== null);
  }
}
