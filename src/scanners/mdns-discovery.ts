import { lookup } from "node:dns/promises";
import { spawn } from "node:child_process";
import type {
  DiscoveredHost,
  MdnsDiscovery,
  MdnsDiscoveryResult,
  OpenPortRecord
} from "./contracts.js";
import { cidrContainsAddress } from "./network.js";
import { mapWithConcurrency } from "./utils.js";

const DEFAULT_BROWSE_TYPES = [
  "_http._tcp",
  "_https._tcp",
  "_http-alt._tcp",
  "_webdav._tcp",
  "_webdavs._tcp"
];
const SERVICE_TYPE_ENUMERATION_BROWSE = "_services._dns-sd._udp";
const DEFAULT_DOMAIN = "local";
const DEFAULT_BROWSE_TIMEOUT_MS = 1_500;
const DEFAULT_RESOLVE_TIMEOUT_MS = 1_200;
const DEFAULT_RESOLVE_CONCURRENCY = 4;
const DEFAULT_KILL_GRACE_MS = 200;
const DIRECT_WEB_SERVICE_TYPE_TOKENS = new Set([
  "http",
  "https",
  "webdav",
  "webdavs",
  "www",
  "webui"
]);
const WEB_SUFFIX_TOKENS = new Set(["ui", "panel", "dashboard", "console"]);

interface BrowseEntry {
  serviceType: string;
  instanceName: string;
}

interface ResolvedInstance {
  serviceType: string;
  instanceName: string;
  hostname: string;
  port: number;
  pathHint: string | null;
}

interface CapturedCommandResult {
  stdout: string;
  stderr: string;
  timedOut: boolean;
}

interface SpawnedCommand {
  stdout: NodeJS.ReadableStream | null;
  stderr: NodeJS.ReadableStream | null;
  once(event: "close", listener: (code: number | null, signal: NodeJS.Signals | null) => void): this;
  once(event: "error", listener: (error: Error) => void): this;
  kill(signal?: NodeJS.Signals | number): boolean;
}

type SpawnCommand = (command: string, args: string[]) => SpawnedCommand;
type LookupIpv4Addresses = (hostname: string) => Promise<string[]>;

export interface DnsSdMdnsDiscoveryOptions {
  browseTypes?: string[];
  domain?: string;
  browseTimeoutMs?: number;
  resolveTimeoutMs?: number;
  resolveConcurrency?: number;
  killGraceMs?: number;
  spawnCommand?: SpawnCommand;
  lookupIpv4Addresses?: LookupIpv4Addresses;
}

function collectSources(source: string, sources?: string[]): string[] {
  return [...new Set((sources && sources.length > 0 ? sources : [source]).filter(Boolean))];
}

function normalizeHostname(value: string): string {
  return value.trim().replace(/\.$/, "");
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isAbortError(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | undefined)?.name === "AbortError";
}

function createAbortError(): Error {
  const error = new Error("扫描已取消。");
  error.name = "AbortError";
  return error;
}

function defaultLookupIpv4Addresses(hostname: string): Promise<string[]> {
  return lookup(hostname, { all: true, family: 4 }).then((records) =>
    records.map((record) => record.address)
  );
}

function defaultSpawnCommand(command: string, args: string[]): SpawnedCommand {
  return spawn(command, args, {
    stdio: ["ignore", "pipe", "pipe"]
  });
}

function preferProtocol(serviceType: string): "http" | "https" {
  return serviceType.includes("_https.") || serviceType.includes("_webdavs.") ? "https" : "http";
}

function tokenizeServiceType(serviceType: string): string[] {
  return serviceType
    .trim()
    .toLowerCase()
    .replace(/\._(?:tcp|udp)$/, "")
    .split(/[^a-z0-9]+/)
    .map((token) => token.trim())
    .filter(Boolean);
}

function isLikelyWebServiceType(serviceType: string): boolean {
  const normalized = serviceType.trim().toLowerCase();

  if (!normalized.endsWith("._tcp")) {
    return false;
  }

  if (DEFAULT_BROWSE_TYPES.some((type) => type.toLowerCase() === normalized)) {
    return true;
  }

  const tokens = tokenizeServiceType(normalized);

  if (tokens.some((token) => DIRECT_WEB_SERVICE_TYPE_TOKENS.has(token))) {
    return true;
  }

  return tokens.includes("web") && tokens.some((token) => WEB_SUFFIX_TOKENS.has(token));
}

function normalizePathHint(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  const withLeadingSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return withLeadingSlash.replace(/\/{2,}/g, "/");
}

function parseDnsSdTxtPath(stdout: string): string | null {
  const lines = stdout.split(/\r?\n/);

  for (const line of lines) {
    const matched = line.match(/(?:^|\s)path=([^\s"]+)/i);
    if (matched?.[1]) {
      return normalizePathHint(matched[1]);
    }
  }

  return null;
}

function parseDnsSdBrowseOutput(stdout: string, serviceType: string): BrowseEntry[] {
  const escapedType = escapeRegex(`${serviceType}.`);
  const entries = new Map<string, BrowseEntry>();

  for (const line of stdout.split(/\r?\n/)) {
    const matched = line.match(
      new RegExp(
        `^\\s*\\d{1,2}:\\d{2}:\\d{2}\\.\\d+\\s+Add\\s+\\S+\\s+\\d+\\s+\\S+\\s+${escapedType}\\s+(.+?)\\s*$`
      )
    );

    if (!matched) {
      continue;
    }

    const instanceName = matched[1]?.trim();

    if (!instanceName) {
      continue;
    }

    entries.set(`${serviceType}:${instanceName}`, {
      serviceType,
      instanceName
    });
  }

  return [...entries.values()];
}

function parseDnsSdResolveOutput(
  stdout: string,
  serviceType: string,
  instanceName: string
): ResolvedInstance | null {
  const match = stdout.match(
    /can be reached at\s+([^\s]+)\s*:(\d+)\s+\(interface\s+\d+\)/i
  );

  if (!match) {
    return null;
  }

  const hostname = normalizeHostname(match[1] ?? "");
  const port = Number(match[2]);

  if (!hostname || Number.isNaN(port) || port < 1 || port > 65_535) {
    return null;
  }

  return {
    serviceType,
    instanceName,
    hostname,
    port,
    pathHint: parseDnsSdTxtPath(stdout)
  };
}

async function captureStreamingCommand(
  command: string,
  args: string[],
  timeoutMs: number,
  killGraceMs: number,
  spawnCommand: SpawnCommand,
  abortSignal?: AbortSignal
): Promise<CapturedCommandResult> {
  if (abortSignal?.aborted) {
    throw createAbortError();
  }

  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;
    let closeReceived = false;
    let graceTimer: NodeJS.Timeout | null = null;
    let timeoutTimer: NodeJS.Timeout | null = null;
    const child = spawnCommand(command, args);

    const cleanup = () => {
      if (timeoutTimer) {
        clearTimeout(timeoutTimer);
        timeoutTimer = null;
      }

      if (graceTimer) {
        clearTimeout(graceTimer);
        graceTimer = null;
      }

      if (abortSignal && abortHandler) {
        abortSignal.removeEventListener("abort", abortHandler);
      }
    };

    const finishResolve = () => {
      if (settled) {
        return;
      }

      settled = true;
      cleanup();
      resolve({
        stdout,
        stderr,
        timedOut
      });
    };

    const finishReject = (error: Error) => {
      if (settled) {
        return;
      }

      settled = true;
      cleanup();
      reject(error);
    };

    const terminate = (signal: NodeJS.Signals) => {
      if (closeReceived) {
        return;
      }

      child.kill(signal);

      if (signal === "SIGTERM") {
        graceTimer = setTimeout(() => {
          if (!closeReceived) {
            child.kill("SIGKILL");
          }
        }, killGraceMs);
      }
    };

    const abortHandler = () => {
      terminate("SIGTERM");
      finishReject(createAbortError());
    };

    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr?.setEncoding("utf8");
    child.stderr?.on("data", (chunk: string) => {
      stderr += chunk;
    });

    timeoutTimer = setTimeout(() => {
      timedOut = true;
      terminate("SIGTERM");
    }, timeoutMs);

    if (abortSignal) {
      abortSignal.addEventListener("abort", abortHandler, { once: true });
    }

    child.once("error", (error) => finishReject(error));
    child.once("close", () => {
      closeReceived = true;
      finishResolve();
    });
  });
}

export class DnsSdMdnsDiscovery implements MdnsDiscovery {
  private readonly browseTypes: string[];
  private readonly domain: string;
  private readonly browseTimeoutMs: number;
  private readonly resolveTimeoutMs: number;
  private readonly resolveConcurrency: number;
  private readonly killGraceMs: number;
  private readonly spawnCommand: SpawnCommand;
  private readonly lookupIpv4Addresses: LookupIpv4Addresses;

  constructor(options: DnsSdMdnsDiscoveryOptions = {}) {
    this.browseTypes = options.browseTypes ?? DEFAULT_BROWSE_TYPES;
    this.domain = options.domain ?? DEFAULT_DOMAIN;
    this.browseTimeoutMs = options.browseTimeoutMs ?? DEFAULT_BROWSE_TIMEOUT_MS;
    this.resolveTimeoutMs = options.resolveTimeoutMs ?? DEFAULT_RESOLVE_TIMEOUT_MS;
    this.resolveConcurrency = options.resolveConcurrency ?? DEFAULT_RESOLVE_CONCURRENCY;
    this.killGraceMs = options.killGraceMs ?? DEFAULT_KILL_GRACE_MS;
    this.spawnCommand = options.spawnCommand ?? defaultSpawnCommand;
    this.lookupIpv4Addresses = options.lookupIpv4Addresses ?? defaultLookupIpv4Addresses;
  }

  async discover(
    targetCidrs: string[],
    abortSignal?: AbortSignal
  ): Promise<MdnsDiscoveryResult> {
    try {
      const browseTypes = await this.resolveBrowseTypes(abortSignal);
      const browseEntries = (
        await Promise.all(browseTypes.map((serviceType) => this.browseType(serviceType, abortSignal)))
      ).flat();

      const resolvedInstances = await mapWithConcurrency(
        browseEntries,
        this.resolveConcurrency,
        async (entry) => this.resolveEntry(entry, abortSignal)
      );
      const hosts = new Map<string, DiscoveredHost>();
      const openPorts = new Map<string, OpenPortRecord>();

      for (const resolved of resolvedInstances.filter((item): item is ResolvedInstance => item !== null)) {
        const addresses = await this.lookupIpv4Addresses(resolved.hostname).catch(() => []);

        for (const address of addresses) {
          if (!targetCidrs.some((cidr) => cidrContainsAddress(cidr, address))) {
            continue;
          }

          const hostKey = address;
          const existingHost = hosts.get(hostKey);
          const aliases = [resolved.instanceName].filter(
            (alias) => alias && alias !== resolved.hostname
          );

          hosts.set(hostKey, {
            address,
            hostname: existingHost?.hostname ?? resolved.hostname,
            aliases: [...new Set([...(existingHost?.aliases ?? []), ...aliases])],
            mac: null,
            vendor: null,
            source: "mdns"
          });

          const portKey = `${address}:${resolved.port}`;
          const existingPort = openPorts.get(portKey);
          const source = "mdns";
          const sources = collectSources(source, existingPort?.sources);

          openPorts.set(portKey, {
            address,
            port: resolved.port,
            source,
            sources,
            hostname: resolved.hostname,
            preferredProtocol: preferProtocol(resolved.serviceType),
            pathHint: resolved.pathHint,
            serviceHint: resolved.serviceType.includes("webdav") ? "webdav" : preferProtocol(resolved.serviceType)
          });
        }
      }

      return {
        hosts: [...hosts.values()],
        openPorts: [...openPorts.values()]
      };
    } catch (error) {
      if (isAbortError(error)) {
        throw error;
      }

      return {
        hosts: [],
        openPorts: []
      };
    }
  }

  private async resolveBrowseTypes(
    abortSignal?: AbortSignal
  ): Promise<string[]> {
    const browseTypes = new Set(this.browseTypes);

    try {
      const enumeratedTypes = await this.enumerateBrowseTypes(abortSignal);

      for (const serviceType of enumeratedTypes) {
        browseTypes.add(serviceType);
      }
    } catch (error) {
      if (isAbortError(error)) {
        throw error;
      }
    }

    return [...browseTypes];
  }

  private async enumerateBrowseTypes(
    abortSignal?: AbortSignal
  ): Promise<string[]> {
    const entries = await this.browseType(SERVICE_TYPE_ENUMERATION_BROWSE, abortSignal);

    return [
      ...new Set(
        entries
          .map((entry) => entry.instanceName.trim())
          .filter((serviceType) => isLikelyWebServiceType(serviceType))
      )
    ];
  }

  private async browseType(
    serviceType: string,
    abortSignal?: AbortSignal
  ): Promise<BrowseEntry[]> {
    const result = await captureStreamingCommand(
      "dns-sd",
      ["-B", serviceType, this.domain],
      this.browseTimeoutMs,
      this.killGraceMs,
      this.spawnCommand,
      abortSignal
    );

    return parseDnsSdBrowseOutput(result.stdout, serviceType);
  }

  private async resolveEntry(
    entry: BrowseEntry,
    abortSignal?: AbortSignal
  ): Promise<ResolvedInstance | null> {
    const result = await captureStreamingCommand(
      "dns-sd",
      ["-L", entry.instanceName, entry.serviceType, this.domain],
      this.resolveTimeoutMs,
      this.killGraceMs,
      this.spawnCommand,
      abortSignal
    );

    return parseDnsSdResolveOutput(result.stdout, entry.serviceType, entry.instanceName);
  }
}

export {
  collectSources,
  isLikelyWebServiceType,
  parseDnsSdBrowseOutput,
  parseDnsSdResolveOutput
};
