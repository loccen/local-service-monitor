import { networkInterfaces, type NetworkInterfaceInfo } from "node:os";
import type {
  LocalListeningPort,
  RouteNetwork
} from "./contracts.js";
import {
  defaultCommandRunner,
  type CommandRunner,
  CommandRunnerError
} from "./system.js";
import { uniqueNumbers } from "./utils.js";

const MACOS_ROUTE_COMMAND = ["-n", "get", "default"];
const LINUX_ROUTE_COMMAND = ["route", "show", "default"];

interface DefaultRouteOptions {
  commandRunner?: CommandRunner;
  networkInterfacesProvider?: () => NodeJS.Dict<NetworkInterfaceInfo[]>;
}

export interface ArpEntry {
  address: string;
  hostname: string | null;
  mac: string | null;
  interfaceName: string | null;
}

interface PortResolutionOptions {
  mode: "quick" | "full" | "refresh";
  explicitPorts?: number[] | null;
  defaultPorts: number[];
  localListeningPorts?: number[];
  knownPorts?: number[];
}

export interface ParsedCidr {
  cidr: string;
  baseAddress: string;
  prefixLength: number;
  firstHost: string;
  lastHost: string;
}

function isValidIpv4(value: string): boolean {
  const parts = value.split(".");

  return (
    parts.length === 4 &&
    parts.every((part) => {
      if (!/^\d+$/.test(part)) {
        return false;
      }

      const number = Number(part);
      return number >= 0 && number <= 255;
    })
  );
}

function ipv4ToInt(address: string): number {
  if (!isValidIpv4(address)) {
    throw new Error(`非法 IPv4 地址: ${address}`);
  }

  return address
    .split(".")
    .map((part) => Number(part))
    .reduce((result, current) => ((result << 8) | current) >>> 0, 0);
}

function intToIpv4(value: number): string {
  return [
    (value >>> 24) & 255,
    (value >>> 16) & 255,
    (value >>> 8) & 255,
    value & 255
  ].join(".");
}

function netmaskToPrefixLength(netmask: string): number {
  const maskValue = ipv4ToInt(netmask);
  const binary = maskValue.toString(2).padStart(32, "0");

  if (/01/.test(binary)) {
    throw new Error(`非法子网掩码: ${netmask}`);
  }

  return binary.replace(/0+$/, "").length;
}

function normalizeTarget(value: string): string {
  return value.includes("/") ? value : `${value}/32`;
}

function parseRouteCommandOutput(stdout: string): {
  interfaceName: string | null;
  sourceAddress: string | null;
} {
  const macMatch = stdout.match(/^\s*interface:\s+([^\s]+)\s*$/m);
  const macSourceMatch = stdout.match(/^\s*source:\s+([0-9.]+)\s*$/m);
  const linuxMatch = stdout.match(/\bdev\s+([^\s]+)\b/);
  const linuxSourceMatch = stdout.match(/\bsrc\s+([0-9.]+)\b/);

  return {
    interfaceName: macMatch?.[1] ?? linuxMatch?.[1] ?? null,
    sourceAddress: macSourceMatch?.[1] ?? linuxSourceMatch?.[1] ?? null
  };
}

function isPrivateIpv4(address: string): boolean {
  const [first, second] = address.split(".").map(Number);

  return (
    first === 10 ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168)
  );
}

function selectRouteAddress(
  routes: NodeJS.Dict<NetworkInterfaceInfo[]>,
  routeHint: { interfaceName: string | null; sourceAddress: string | null }
): { interfaceName: string; address: string; netmask: string } | null {
  const candidates = Object.entries(routes)
    .flatMap(([interfaceName, entries]) =>
      (entries ?? [])
        .filter(
          (entry) =>
            entry.family === "IPv4" &&
            !entry.internal &&
            typeof entry.address === "string" &&
            typeof entry.netmask === "string"
        )
        .map((entry) => ({
          interfaceName,
          address: entry.address,
          netmask: entry.netmask
        }))
    );

  if (routeHint.sourceAddress) {
    const matchedByAddress = candidates.find(
      (candidate) => candidate.address === routeHint.sourceAddress
    );

    if (matchedByAddress) {
      return matchedByAddress;
    }
  }

  if (routeHint.interfaceName) {
    const matchedByName = candidates.find(
      (candidate) => candidate.interfaceName === routeHint.interfaceName
    );

    if (matchedByName) {
      return matchedByName;
    }
  }

  return (
    candidates.find((candidate) => isPrivateIpv4(candidate.address)) ??
    candidates[0] ??
    null
  );
}

export function parseCidr(cidr: string): ParsedCidr {
  const normalized = normalizeTarget(cidr);
  const [address, prefixValue] = normalized.split("/");
  const prefixLength = Number(prefixValue);

  if (!isValidIpv4(address) || Number.isNaN(prefixLength)) {
    throw new Error(`非法 CIDR: ${cidr}`);
  }

  if (prefixLength < 0 || prefixLength > 32) {
    throw new Error(`CIDR 前缀越界: ${cidr}`);
  }

  const mask =
    prefixLength === 0
      ? 0
      : ((0xffffffff << (32 - prefixLength)) >>> 0) >>> 0;
  const networkAddress = ipv4ToInt(address) & mask;
  const broadcastAddress =
    prefixLength === 32
      ? networkAddress
      : (networkAddress | (~mask >>> 0)) >>> 0;

  const [firstHostValue, lastHostValue] =
    prefixLength >= 31
      ? [networkAddress, broadcastAddress]
      : [networkAddress + 1, broadcastAddress - 1];

  return {
    cidr: `${intToIpv4(networkAddress)}/${prefixLength}`,
    baseAddress: intToIpv4(networkAddress),
    prefixLength,
    firstHost: intToIpv4(firstHostValue >>> 0),
    lastHost: intToIpv4(lastHostValue >>> 0)
  };
}

export function expandTargetCidr(cidr: string): string[] {
  const parsed = parseCidr(cidr);
  const first = ipv4ToInt(parsed.firstHost);
  const last = ipv4ToInt(parsed.lastHost);
  const hosts: string[] = [];

  for (let current = first; current <= last; current += 1) {
    hosts.push(intToIpv4(current >>> 0));
  }

  return hosts;
}

export function cidrContainsAddress(cidr: string, address: string): boolean {
  const parsed = parseCidr(cidr);
  const numericAddress = ipv4ToInt(address);
  const first = ipv4ToInt(parsed.firstHost);
  const last = ipv4ToInt(parsed.lastHost);

  return numericAddress >= first && numericAddress <= last;
}

export function parseArpOutput(stdout: string): ArpEntry[] {
  const entries: ArpEntry[] = [];

  for (const line of stdout.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) {
      continue;
    }

    const matched = trimmed.match(/^([^ ]+)\s+\((\d+\.\d+\.\d+\.\d+)\)\s+at\s+([^\s]+)\s+on\s+([^\s]+)/i);
    if (!matched) {
      continue;
    }

    const [, rawHost, address, rawMac, rawInterface] = matched;
    if (!isValidIpv4(address)) {
      continue;
    }

    const mac = /^([0-9a-f]{1,2}:){5}[0-9a-f]{1,2}$/i.test(rawMac) ? rawMac.toLowerCase() : null;

    entries.push({
      address,
      hostname: rawHost === "?" ? null : rawHost,
      mac,
      interfaceName: rawInterface || null
    });
  }

  return entries;
}

export async function listArpNeighbors(
  targetCidrs: string[],
  commandRunner: CommandRunner = defaultCommandRunner
): Promise<ArpEntry[]> {
  try {
    const result = await commandRunner.run("arp", ["-a"], {
      timeoutMs: 2_000
    });

    return parseArpOutput(result.stdout).filter((entry) =>
      targetCidrs.some((cidr) => cidrContainsAddress(cidr, entry.address))
    );
  } catch {
    return [];
  }
}

export async function resolveDefaultRouteNetwork(
  options: DefaultRouteOptions = {}
): Promise<RouteNetwork | null> {
  const runner = options.commandRunner ?? defaultCommandRunner;
  const interfacesProvider = options.networkInterfacesProvider ?? networkInterfaces;
  let routeHint: { interfaceName: string | null; sourceAddress: string | null } = {
    interfaceName: null,
    sourceAddress: null
  };

  try {
    const macResult = await runner.run("route", MACOS_ROUTE_COMMAND, {
      timeoutMs: 2_000
    });
    routeHint = parseRouteCommandOutput(macResult.stdout);
  } catch (error) {
    if (!(error instanceof CommandRunnerError)) {
      throw error;
    }

    try {
      const linuxResult = await runner.run("ip", LINUX_ROUTE_COMMAND, {
        timeoutMs: 2_000
      });
      routeHint = parseRouteCommandOutput(linuxResult.stdout);
    } catch {
      routeHint = {
        interfaceName: null,
        sourceAddress: null
      };
    }
  }

  const selected = selectRouteAddress(interfacesProvider(), routeHint);

  if (!selected) {
    return null;
  }

  const prefixLength = netmaskToPrefixLength(selected.netmask);
  const networkValue =
    ipv4ToInt(selected.address) &
    ((0xffffffff << (32 - prefixLength)) >>> 0);

  return {
    interfaceName: selected.interfaceName,
    address: selected.address,
    cidr: `${intToIpv4(networkValue)}/${prefixLength}`,
    prefixLength,
    netmask: selected.netmask
  };
}

export function parsePortExpression(value: string): number[] {
  const items = value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const ports: number[] = [];

  for (const item of items) {
    if (item.includes("-")) {
      const [startRaw, endRaw] = item.split("-", 2);
      const start = Number(startRaw);
      const end = Number(endRaw);

      if (
        Number.isNaN(start) ||
        Number.isNaN(end) ||
        start < 1 ||
        end > 65_535 ||
        start > end
      ) {
        throw new Error(`非法端口范围: ${item}`);
      }

      for (let current = start; current <= end; current += 1) {
        ports.push(current);
      }
      continue;
    }

    const port = Number(item);

    if (Number.isNaN(port) || port < 1 || port > 65_535) {
      throw new Error(`非法端口: ${item}`);
    }

    ports.push(port);
  }

  return uniqueNumbers(ports);
}

export function resolveTargetPorts(options: PortResolutionOptions): number[] {
  if (options.explicitPorts && options.explicitPorts.length > 0) {
    return uniqueNumbers(options.explicitPorts);
  }

  if (options.mode === "full") {
    return Array.from({ length: 65_535 }, (_, index) => index + 1);
  }

  const fromDefaults = options.defaultPorts ?? [];
  const fromLocal = options.localListeningPorts ?? [];
  const fromKnown = options.knownPorts ?? [];
  const merged =
    options.mode === "refresh" && fromKnown.length > 0
      ? [...fromKnown, ...fromLocal]
      : [...fromDefaults, ...fromLocal, ...fromKnown];

  return uniqueNumbers(merged);
}

function parseEndpointName(name: string): { bindAddress: string; port: number } | null {
  const trimmed = name.trim();
  const normalized = trimmed.replace(/^TCP\s+/i, "").replace(/\s+\(LISTEN\)$/i, "");
  const match = normalized.match(/^(.*):(\d+)$/);

  if (!match) {
    return null;
  }

  const rawAddress = match[1].trim();
  const bindAddress = rawAddress.startsWith("[") && rawAddress.endsWith("]")
    ? rawAddress.slice(1, -1)
    : rawAddress;
  const port = Number(match[2]);

  if (Number.isNaN(port)) {
    return null;
  }

  return {
    bindAddress,
    port
  };
}

export function parseLsofListenOutput(output: string): LocalListeningPort[] {
  const lines = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const records: LocalListeningPort[] = [];
  let currentPid: number | null = null;
  let currentProcessName: string | null = null;

  for (const line of lines) {
    const tag = line[0];
    const value = line.slice(1);

    if (tag === "p") {
      currentPid = Number(value);
      currentProcessName = null;
      continue;
    }

    if (tag === "c") {
      currentProcessName = value || null;
      continue;
    }

    if (tag !== "n" || currentPid === null || currentProcessName === null) {
      continue;
    }

    const endpoint = parseEndpointName(value);

    if (!endpoint) {
      continue;
    }

    records.push({
      bindAddress: endpoint.bindAddress,
      port: endpoint.port,
      processId: currentPid,
      processName: currentProcessName
    });
  }

  return records;
}

export async function listLocalListeningPorts(
  commandRunner: CommandRunner = defaultCommandRunner
): Promise<LocalListeningPort[]> {
  const result = await commandRunner.run(
    "lsof",
    ["-nP", "-iTCP", "-sTCP:LISTEN", "-F", "pcn"],
    { timeoutMs: 5_000 }
  );
  return parseLsofListenOutput(result.stdout);
}

export function normalizeTargetCidrs(targets: string[]): string[] {
  return [...new Set(targets.map((target) => parseCidr(normalizeTarget(target)).cidr))];
}

export function toServiceHostAddress(
  bindAddress: string,
  routeNetwork: RouteNetwork | null
): string {
  if (
    bindAddress === "*" ||
    bindAddress === "0.0.0.0" ||
    bindAddress === "::" ||
    bindAddress === "[::]"
  ) {
    return routeNetwork?.address ?? "127.0.0.1";
  }

  if (bindAddress === "::1" || bindAddress === "localhost") {
    return "127.0.0.1";
  }

  return bindAddress;
}
