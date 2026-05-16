import type {
  CommandRunner,
  CommandRunnerResult
} from "./system.js";
import { defaultCommandRunner } from "./system.js";
import type {
  DetectedServiceRecord,
  DiscoveredHost,
  OpenPortRecord,
  ScannerContext,
  ServiceScanner
} from "./contracts.js";
import { probeServiceEndpoint } from "./http.js";
import { mapWithConcurrency } from "./utils.js";

interface NmapHostPort {
  port: number;
  protocol: string;
  serviceHint: string | null;
  serviceProduct: string | null;
  preferredProtocol: "http" | "https" | null;
}

interface ParsedNmapHost {
  address: string | null;
  hostname: string | null;
  aliases: string[];
  mac: string | null;
  vendor: string | null;
  state: string | null;
  ports: NmapHostPort[];
}

function readAttribute(source: string, attributeName: string): string | null {
  const escaped = attributeName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = source.match(new RegExp(`${escaped}="([^"]*)"`, "i"));
  return match?.[1] ?? null;
}

function parseNmapXml(xml: string): ParsedNmapHost[] {
  const hostMatches = [...xml.matchAll(/<host\b[\s\S]*?<\/host>/gi)];

  return hostMatches.map((match) => {
    const block = match[0];
    const ipv4Address =
      [...block.matchAll(/<address\b([^>]*?)\/>/gi)]
        .map((item) => item[1])
        .find((item) => readAttribute(item, "addrtype") === "ipv4") ?? null;
    const macAddress =
      [...block.matchAll(/<address\b([^>]*?)\/>/gi)]
        .map((item) => item[1])
        .find((item) => readAttribute(item, "addrtype") === "mac") ?? null;
    const hostnameMatches = [...block.matchAll(/<hostname\b([^>]*?)\/>/gi)];
    const portMatches = [...block.matchAll(/<port\b([^>]*?)>([\s\S]*?)<\/port>/gi)];

    return {
      address: ipv4Address ? readAttribute(ipv4Address, "addr") : null,
      hostname: hostnameMatches.length > 0 ? readAttribute(hostnameMatches[0][1], "name") : null,
      aliases: hostnameMatches
        .map((item) => readAttribute(item[1], "name"))
        .filter((item): item is string => Boolean(item)),
      mac: macAddress ? readAttribute(macAddress, "addr") : null,
      vendor: macAddress ? readAttribute(macAddress, "vendor") : null,
      state: readAttribute(block.match(/<status\b([^>]*?)\/>/i)?.[1] ?? "", "state"),
      ports: portMatches
        .map<NmapHostPort | null>((item) => {
          const portAttributes = item[1];
          const body = item[2];
          const port = Number(readAttribute(portAttributes, "portid"));
          const protocol = readAttribute(portAttributes, "protocol") ?? "tcp";
          const state = readAttribute(body.match(/<state\b([^>]*?)\/>/i)?.[1] ?? "", "state");

          if (state !== "open" || Number.isNaN(port)) {
            return null;
          }

          const serviceAttributes = body.match(/<service\b([^>]*?)\/>/i)?.[1] ?? "";
          const serviceHint = readAttribute(serviceAttributes, "name");
          const tunnel = readAttribute(serviceAttributes, "tunnel");

          return {
            port,
            protocol,
            serviceHint,
            serviceProduct: readAttribute(serviceAttributes, "product"),
            preferredProtocol:
              tunnel === "ssl" || serviceHint === "https" || port === 443 || port === 8443
                ? "https"
                : "http"
          } satisfies NmapHostPort;
        })
        .filter((item): item is NmapHostPort => item !== null)
    };
  });
}

async function runNmap(
  runner: CommandRunner,
  args: string[]
): Promise<CommandRunnerResult> {
  return runner.run("nmap", args, {
    timeoutMs: 60_000
  });
}

export async function detectNmapAvailability(
  commandRunner: CommandRunner = defaultCommandRunner
): Promise<{
  available: boolean;
  executablePath: string | null;
  version: string | null;
}> {
  try {
    const which = await commandRunner.run("which", ["nmap"], {
      timeoutMs: 2_000
    });
    const version = await commandRunner.run("nmap", ["--version"], {
      timeoutMs: 2_000
    });
    const firstLine = version.stdout.split(/\r?\n/, 1)[0]?.trim() ?? null;

    return {
      available: true,
      executablePath: which.stdout.trim() || null,
      version: firstLine
    };
  } catch {
    return {
      available: false,
      executablePath: null,
      version: null
    };
  }
}

export class NmapScanner implements ServiceScanner {
  readonly backend = "nmap" as const;

  constructor(private readonly commandRunner: CommandRunner = defaultCommandRunner) {}

  async discoverHosts(
    targetCidrs: string[],
    _context: ScannerContext
  ): Promise<DiscoveredHost[]> {
    if (targetCidrs.length === 0) {
      return [];
    }

    const result = await runNmap(this.commandRunner, ["-sn", "-oX", "-", ...targetCidrs]);
    const hosts = parseNmapXml(result.stdout);

    return hosts
      .filter((host) => host.state === "up" && host.address)
      .map((host) => ({
        address: host.address as string,
        hostname: host.hostname,
        aliases: host.aliases,
        mac: host.mac,
        vendor: host.vendor,
        source: "nmap:host-discovery"
      }));
  }

  async scanPorts(
    targets: string[],
    ports: number[],
    _context: ScannerContext
  ): Promise<OpenPortRecord[]> {
    if (targets.length === 0 || ports.length === 0) {
      return [];
    }

    const result = await runNmap(this.commandRunner, [
      "-oX",
      "-",
      "-Pn",
      "-T3",
      "--version-light",
      "-p",
      ports.join(","),
      ...targets
    ]);
    const hosts = parseNmapXml(result.stdout);

    return hosts.flatMap((host) =>
      !host.address
        ? []
        : host.ports.map((port) => ({
            address: host.address as string,
            port: port.port,
            source: "nmap:port-scan",
            hostname: host.hostname,
            preferredProtocol: port.preferredProtocol,
            serviceHint: port.serviceHint,
            serviceProduct: port.serviceProduct
          }))
    );
  }

  async detectServices(
    openPorts: OpenPortRecord[],
    context: ScannerContext
  ): Promise<DetectedServiceRecord[]> {
    const detected = await mapWithConcurrency(
      openPorts,
      Math.max(1, Math.min(16, context.lanConcurrency)),
      (openPort) => probeServiceEndpoint(openPort, context.httpRequestTimeoutMs)
    );

    return detected.filter((item): item is DetectedServiceRecord => item !== null);
  }
}
