import { hostname } from "node:os";
import type {
  AppConfig,
  EnvironmentCheck,
  Host,
  ScanRun,
  Service
} from "../core/contracts.js";
import { mergeAppConfig } from "../core/defaults.js";
import { ensureAutoIconAsset } from "../core/icon-assets.js";
import { openSqliteDataStore } from "../db/index.js";
import type { DataStore } from "../db/index.js";
import type {
  DetectedServiceRecord,
  DiscoveredHost,
  OpenPortRecord,
  RouteNetwork,
  ScanExecutionResult,
  ScanRequest,
  ServiceScanner
} from "./contracts.js";
import { BuiltinScanner } from "./builtin-scanner.js";
import {
  cidrContainsAddress,
  listArpNeighbors,
  listLocalListeningPorts,
  normalizeTargetCidrs,
  resolveDefaultRouteNetwork,
  resolveTargetPorts,
  toServiceHostAddress
} from "./network.js";
import { detectNmapAvailability, NmapScanner } from "./nmap-scanner.js";
import { defaultCommandRunner } from "./system.js";
import { DnsSdMdnsDiscovery } from "./mdns-discovery.js";

function uniqueStringsInOrder(values: Iterable<string>): string[] {
  return [...new Set([...values].filter(Boolean))];
}

function collectOpenPortSources(portRecord: OpenPortRecord): string[] {
  return uniqueStringsInOrder(portRecord.sources ?? [portRecord.source]);
}

function mergePortRecord(
  existing: OpenPortRecord,
  incoming: OpenPortRecord
): OpenPortRecord {
  return {
    address: existing.address,
    port: existing.port,
    source: existing.source.includes("local") ? existing.source : incoming.source,
    sources: uniqueStringsInOrder([
      ...collectOpenPortSources(existing),
      ...collectOpenPortSources(incoming)
    ]),
    hostname: existing.hostname ?? incoming.hostname ?? null,
    bindAddress: existing.bindAddress ?? incoming.bindAddress ?? null,
    processId: existing.processId ?? incoming.processId ?? null,
    processName: existing.processName ?? incoming.processName ?? null,
    processCommand: existing.processCommand ?? incoming.processCommand ?? null,
    preferredProtocol: existing.preferredProtocol ?? incoming.preferredProtocol ?? null,
    pathHint: existing.pathHint ?? incoming.pathHint ?? null,
    serviceHint: existing.serviceHint ?? incoming.serviceHint ?? null,
    serviceProduct: existing.serviceProduct ?? incoming.serviceProduct ?? null
  };
}

function createScanRun(
  id: string | undefined,
  mode: ScanRun["mode"],
  backend: ScanRun["scannerBackend"],
  targets: string[],
  startedAt: string
): ScanRun {
  const resolvedId =
    id ?? `scan-${startedAt.replaceAll(/[-:.]/g, "").replace("T", "-").replace("Z", "")}`;

  return {
    id: resolvedId,
    mode,
    targets,
    scannerBackend: backend,
    status: "running",
    currentPhase: "prepare",
    startedAt,
    finishedAt: null,
    cancelRequestedAt: null,
    progress: {
      current: 0,
      total: 4,
      percent: 0,
      message: "准备扫描"
    },
    counts: {
      hostsDiscovered: 0,
      servicesDiscovered: 0,
      failures: 0
    },
    errorMessage: null
  };
}

function readAbortTimestamp(signal: AbortSignal | undefined): string | null {
  if (!signal?.aborted) {
    return null;
  }

  return typeof signal.reason === "string" && signal.reason.length > 0
    ? signal.reason
    : new Date().toISOString();
}

function cancelRun(
  store: DataStore,
  run: ScanRun,
  signal: AbortSignal | undefined,
  message: string
): never {
  const cancelledAt = readAbortTimestamp(signal) ?? new Date().toISOString();
  const cancelledRun = store.repositories.scanRuns.save({
    ...run,
    status: "cancelled",
    finishedAt: cancelledAt,
    cancelRequestedAt: run.cancelRequestedAt ?? cancelledAt,
    errorMessage: message
  });
  const error = new Error(message);
  Object.assign(error, {
    scanRun: cancelledRun,
    code: "SCAN_CANCELLED"
  });
  throw error;
}

function throwIfCancelled(
  store: DataStore,
  run: ScanRun,
  signal: AbortSignal | undefined,
  message: string
): void {
  if (!signal?.aborted) {
    return;
  }

  cancelRun(store, run, signal, message);
}

function updateRun(
  store: DataStore,
  run: ScanRun,
  phase: string,
  current: number,
  total: number,
  message: string
): ScanRun {
  const progress = {
    current,
    total,
    percent: Math.round((current / total) * 100),
    message
  };

  return store.repositories.scanRuns.save({
    ...run,
    currentPhase: phase,
    progress
  });
}

function asEnvironmentCheck(
  availability: Awaited<ReturnType<typeof detectNmapAvailability>>,
  checkedAt: string
): EnvironmentCheck {
  return {
    id: "nmap",
    dependencyName: "nmap",
    available: availability.available,
    version: availability.version,
    executablePath: availability.executablePath,
    installDecision: availability.available ? "accepted" : "unknown",
    checkedAt
  };
}

function mergeOpenPorts(
  localPorts: OpenPortRecord[],
  networkPorts: OpenPortRecord[]
): OpenPortRecord[] {
  const merged = new Map<string, OpenPortRecord>();

  for (const portRecord of [...networkPorts, ...localPorts]) {
    const key = `${portRecord.address}:${portRecord.port}`;
    const existing = merged.get(key);

    if (!existing) {
      merged.set(key, {
        ...portRecord,
        sources: collectOpenPortSources(portRecord)
      });
      continue;
    }

    merged.set(key, mergePortRecord(existing, portRecord));
  }

  return [...merged.values()];
}

function buildHostRecord(
  host: DiscoveredHost,
  now: string
): Host {
  return {
    address: host.address,
    hostname: host.hostname,
    aliases: host.aliases,
    mac: host.mac,
    vendor: host.vendor,
    osName: null,
    osVersion: null,
    sources: [host.source],
    lastStatus: "online",
    firstSeen: now,
    lastSeen: now
  };
}

function mergeDiscoveredHost(
  existing: Host | undefined,
  incoming: DiscoveredHost,
  now: string
): Host {
  if (!existing) {
    return buildHostRecord(incoming, now);
  }

  return {
    ...existing,
    hostname: existing.hostname ?? incoming.hostname,
    aliases: [...new Set([...existing.aliases, ...incoming.aliases])],
    mac: existing.mac ?? incoming.mac,
    vendor: existing.vendor ?? incoming.vendor,
    sources: [...new Set([...existing.sources, incoming.source])],
    lastSeen: now
  };
}

function buildServiceRecord(
  detectedService: DetectedServiceRecord,
  now: string
): Service {
  return {
    id: `${detectedService.address}:${detectedService.port}:${detectedService.protocol}`,
    hostAddress: detectedService.address,
    port: detectedService.port,
    protocol: detectedService.protocol,
    url: detectedService.url,
    displayName: null,
    statusCode: detectedService.statusCode,
    title: detectedService.title,
    serverHeader: detectedService.serverHeader,
    serviceType: detectedService.serviceType,
    confidence: detectedService.confidence,
    evidence: detectedService.evidence,
    sources: uniqueStringsInOrder(detectedService.sources),
    bindAddress: detectedService.bindAddress,
    processName: detectedService.processName,
    processCommand: detectedService.processCommand,
    processStartedAt: null,
    iconUrl: detectedService.iconUrl,
    iconSource: detectedService.iconUrl ? "auto" : "none",
    firstSeen: now,
    lastSeen: now,
    lastOpenedAt: null,
    lastStatus: "online",
    managedBy: "scan",
    projectPath: null,
    serviceName: null,
    processId: detectedService.processId,
    desiredPort: detectedService.port,
    healthCheckUrl: null
  };
}

function buildLocalDiscoveredHost(
  address: string
): DiscoveredHost {
  const isLoopback = address === "127.0.0.1";

  return {
    address,
    hostname: isLoopback ? "localhost" : hostname(),
    aliases: isLoopback ? ["localhost"] : [],
    mac: null,
    vendor: null,
    source: "local-listen",
    isLocal: true
  };
}

function chooseScanner(
  backend: "builtin" | "nmap",
  commandRunner = defaultCommandRunner
): ServiceScanner {
  return backend === "nmap" ? new NmapScanner(commandRunner) : new BuiltinScanner();
}

async function resolveTargets(
  config: AppConfig,
  routeNetwork: RouteNetwork | null,
  request: ScanRequest,
  store: DataStore,
  now: Date
): Promise<string[]> {
  if (request.targetCidrs && request.targetCidrs.length > 0) {
    return normalizeTargetCidrs(request.targetCidrs);
  }

  if (config.activeCidr && config.activeCidr !== "127.0.0.1/32") {
    return normalizeTargetCidrs([config.activeCidr]);
  }

  if (!routeNetwork) {
    return ["127.0.0.1/32"];
  }

  const updatedConfig = mergeAppConfig(
    {
      ...config,
      activeCidr: routeNetwork.cidr,
      updatedAt: now.toISOString()
    },
    now
  );
  store.repositories.appConfig.save(updatedConfig);

  return [routeNetwork.cidr];
}

function createLocalOpenPorts(
  listeningPorts: Awaited<ReturnType<typeof listLocalListeningPorts>>,
  routeNetwork: RouteNetwork | null
): OpenPortRecord[] {
  return listeningPorts.map((port) => ({
    address: toServiceHostAddress(port.bindAddress, routeNetwork),
    port: port.port,
    source: "local-listen",
    bindAddress: port.bindAddress,
    processId: port.processId,
    processName: port.processName,
    processCommand: port.processName,
    preferredProtocol: port.port === 443 || port.port === 8443 ? "https" : null
  }));
}

function matchesScanScope(
  service: Service,
  targetCidrs: string[],
  targetPorts: number[]
): boolean {
  return targetPorts.includes(service.port)
    && targetCidrs.some((cidr) => cidrContainsAddress(cidr, service.hostAddress));
}

function markMissingDiscoveredServicesOffline(
  store: DataStore,
  targetCidrs: string[],
  targetPorts: number[],
  detectedServices: Service[]
): void {
  const detectedIds = new Set(detectedServices.map((service) => service.id));

  for (const service of store.repositories.services.list()) {
    if (service.managedBy !== "scan") {
      continue;
    }

    if (!matchesScanScope(service, targetCidrs, targetPorts)) {
      continue;
    }

    if (detectedIds.has(service.id) || service.lastStatus === "offline") {
      continue;
    }

    store.repositories.services.upsertDiscoveredService({
      ...service,
      lastStatus: "offline"
    });
  }
}

export async function runScan(request: ScanRequest): Promise<ScanExecutionResult> {
  const nowFactory = request.now ?? (() => new Date());
  const rootDir = request.rootDir ?? process.cwd();
  const commandRunner = request.commandRunner ?? defaultCommandRunner;
  const mdnsDiscovery = request.mdnsDiscovery ?? new DnsSdMdnsDiscovery();
  const store = request.store ?? openSqliteDataStore({ rootDir });
  const ownStore = !request.store;
  const now = nowFactory();
  const nowIso = now.toISOString();
  const config = store.repositories.appConfig.get();
  if (request.abortSignal?.aborted) {
    try {
      const cancelledRun = store.repositories.scanRuns.save({
        ...createScanRun(
          request.scanRunId,
          request.mode,
          request.scannerPreference === "builtin" ? "builtin" : "nmap",
          request.targetCidrs ?? [],
          nowIso
        ),
        status: "cancelled",
        currentPhase: "cancelled",
        finishedAt: readAbortTimestamp(request.abortSignal) ?? nowIso,
        cancelRequestedAt: readAbortTimestamp(request.abortSignal) ?? nowIso,
        errorMessage: "扫描已取消。"
      });
      const error = new Error("扫描已取消。");
      Object.assign(error, {
        scanRun: cancelledRun,
        code: "SCAN_CANCELLED"
      });
      throw error;
    } finally {
      if (ownStore) {
        store.close();
      }
    }
  }
  const routeNetwork = await resolveDefaultRouteNetwork({
    commandRunner,
    networkInterfacesProvider: request.networkInterfacesProvider
  });
  const targetCidrs = await resolveTargets(config, routeNetwork, request, store, now);
  const localListeningPorts = await listLocalListeningPorts(commandRunner).catch(() => []);
  const knownPorts = store.repositories.services.list().map((service) => service.port);
  const targetPorts = resolveTargetPorts({
    mode: request.mode,
    explicitPorts: request.ports,
    defaultPorts: config.defaultPorts,
    localListeningPorts: localListeningPorts.map((item) => item.port),
    knownPorts
  });

  const nmapAvailability = await detectNmapAvailability(commandRunner);
  store.repositories.environmentChecks.upsert(asEnvironmentCheck(nmapAvailability, nowIso));

  let backend: "builtin" | "nmap" =
    request.scannerPreference === "builtin"
      ? "builtin"
      : nmapAvailability.available
        ? "nmap"
        : "builtin";
  let fallbackReason: string | null = null;
  let scanner = chooseScanner(backend, commandRunner);
  let run = createScanRun(request.scanRunId, request.mode, backend, targetCidrs, nowIso);
  store.repositories.scanRuns.save(run);

  try {
    throwIfCancelled(store, run, request.abortSignal, "扫描已取消。");
    run = updateRun(store, run, "local-listen", 1, 4, "读取本机监听端口");
    const localOpenPorts = createLocalOpenPorts(localListeningPorts, routeNetwork);
    throwIfCancelled(store, run, request.abortSignal, "扫描已取消。");

    run = updateRun(store, run, "discover-hosts", 2, 4, "发现在线主机");
    let discoveredHosts: DiscoveredHost[];

    try {
      discoveredHosts = await scanner.discoverHosts(targetCidrs, {
        mode: request.mode,
        tcpConnectTimeoutMs: config.tcpConnectTimeoutMs,
        httpRequestTimeoutMs: config.httpRequestTimeoutMs,
        lanConcurrency: config.lanConcurrency,
        discoveryPorts: targetPorts.slice(0, 32)
      });
    } catch (error) {
      if (backend === "nmap") {
        backend = "builtin";
        fallbackReason = `nmap 主机发现失败，已回退内置扫描器: ${(error as Error).message}`;
        scanner = chooseScanner("builtin", commandRunner);
        discoveredHosts = await scanner.discoverHosts(targetCidrs, {
          mode: request.mode,
          tcpConnectTimeoutMs: config.tcpConnectTimeoutMs,
          httpRequestTimeoutMs: config.httpRequestTimeoutMs,
          lanConcurrency: config.lanConcurrency,
          discoveryPorts: targetPorts.slice(0, 32)
        });
      } else {
        throw error;
      }
    }
    throwIfCancelled(store, run, request.abortSignal, "扫描已取消。");

    const mdnsResult = await mdnsDiscovery.discover(targetCidrs, request.abortSignal);
    throwIfCancelled(store, run, request.abortSignal, "扫描已取消。");

    const localAddresses = new Set(localOpenPorts.map((item) => item.address));

    for (const address of localAddresses) {
      if (!discoveredHosts.some((host) => host.address === address)) {
        discoveredHosts.push(buildLocalDiscoveredHost(address));
      }
    }

    run = updateRun(store, run, "scan-ports", 3, 4, "扫描开放端口");
    const networkTargets = [
      ...new Set([...discoveredHosts, ...mdnsResult.hosts].map((host) => host.address))
    ];
    let networkOpenPorts: OpenPortRecord[];

    try {
      networkOpenPorts = await scanner.scanPorts(networkTargets, targetPorts, {
        mode: request.mode,
        tcpConnectTimeoutMs: config.tcpConnectTimeoutMs,
        httpRequestTimeoutMs: config.httpRequestTimeoutMs,
        lanConcurrency: config.lanConcurrency,
        discoveryPorts: targetPorts.slice(0, 32)
      });
    } catch (error) {
      if (backend === "nmap") {
        backend = "builtin";
        fallbackReason = `nmap 端口扫描失败，已回退内置扫描器: ${(error as Error).message}`;
        scanner = chooseScanner("builtin", commandRunner);
        networkOpenPorts = await scanner.scanPorts(networkTargets, targetPorts, {
          mode: request.mode,
          tcpConnectTimeoutMs: config.tcpConnectTimeoutMs,
          httpRequestTimeoutMs: config.httpRequestTimeoutMs,
          lanConcurrency: config.lanConcurrency,
          discoveryPorts: targetPorts.slice(0, 32)
        });
      } else {
        throw error;
      }
    }
    throwIfCancelled(store, run, request.abortSignal, "扫描已取消。");

    const openPorts = mergeOpenPorts(localOpenPorts, [
      ...networkOpenPorts,
      ...mdnsResult.openPorts
    ]);
    run = store.repositories.scanRuns.save({
      ...run,
      scannerBackend: backend
    });

    run = updateRun(store, run, "detect-services", 4, 4, "识别 Web 服务");
    const detectedServices = await scanner.detectServices(openPorts, {
      mode: request.mode,
      tcpConnectTimeoutMs: config.tcpConnectTimeoutMs,
      httpRequestTimeoutMs: config.httpRequestTimeoutMs,
      lanConcurrency: config.lanConcurrency,
      discoveryPorts: targetPorts.slice(0, 32)
    });
    throwIfCancelled(store, run, request.abortSignal, "扫描已取消。");

    const arpHosts = await listArpNeighbors(targetCidrs, commandRunner);
    const uniqueHosts = new Map<string, Host>();

    for (const host of [...discoveredHosts, ...mdnsResult.hosts, ...arpHosts.map((entry) => ({
      address: entry.address,
      hostname: entry.hostname,
      aliases: entry.hostname ? [entry.hostname] : [],
      mac: entry.mac,
      vendor: null,
      source: "arp"
    }))]) {
      uniqueHosts.set(
        host.address,
        mergeDiscoveredHost(uniqueHosts.get(host.address), host, nowIso)
      );
    }

    for (const service of detectedServices) {
      uniqueHosts.set(
        service.address,
        mergeDiscoveredHost(
          uniqueHosts.get(service.address),
          buildLocalDiscoveredHost(service.address),
          nowIso
        )
      );
    }

    const persistedHosts = [...uniqueHosts.values()].map((host) =>
      store.repositories.hosts.upsertDiscoveredHost(host)
    );
    const persistedServices: Service[] = [];

    for (const service of detectedServices) {
      let persistedService = store.repositories.services.upsertDiscoveredService(
        buildServiceRecord(service, nowIso)
      );

      if (persistedService.iconSource === "auto" && persistedService.iconUrl) {
        try {
          const syncedIcon = await ensureAutoIconAsset(store, persistedService);
          if (syncedIcon) {
            persistedService = store.repositories.services.updateUserPreferences(
              persistedService.id,
              {
                iconSource: "auto",
                iconUrl: syncedIcon.publicUrl
              }
            ) ?? persistedService;
          }
        } catch {
          // 图标缓存失败不应让扫描整体失败，保留当前服务记录即可。
        }
      }

      persistedServices.push(persistedService);
    }

    markMissingDiscoveredServicesOffline(store, targetCidrs, targetPorts, persistedServices);
    const completedRun = store.repositories.scanRuns.save({
      ...run,
      status: "completed",
      scannerBackend: backend,
      currentPhase: "completed",
      finishedAt: nowFactory().toISOString(),
      progress: {
        current: 4,
        total: 4,
        percent: 100,
        message: "扫描完成"
      },
      counts: {
        hostsDiscovered: persistedHosts.length,
        servicesDiscovered: persistedServices.length,
        failures: Math.max(0, openPorts.length - persistedServices.length)
      },
      errorMessage: fallbackReason
    });

    return {
      backendUsed: backend,
      fallbackReason,
      ports: targetPorts,
      run: completedRun,
      services: persistedServices,
      hosts: persistedHosts,
      targetCidrs
    };
  } catch (error) {
    if ((error as { code?: string }).code === "SCAN_CANCELLED") {
      throw error;
    }

    const failedRun = store.repositories.scanRuns.save({
      ...run,
      status: "failed",
      finishedAt: nowFactory().toISOString(),
      errorMessage: (error as Error).message
    });

    throw Object.assign(error as Error, {
      scanRun: failedRun
    });
  } finally {
    if (ownStore) {
      store.close();
    }
  }
}
