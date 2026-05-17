import { DatabaseSync, type StatementSync } from "node:sqlite";
import type {
  AgentIntegration,
  AppConfig,
  EnvironmentCheck,
  Host,
  IconAsset,
  ManagedService,
  McpCallRecord,
  ScanRun,
  Service,
  ServiceGroup,
  ServiceGroupMember
} from "../core/contracts.js";
import { mergeAppConfig } from "../core/defaults.js";
import { createRuntimePaths } from "../core/paths.js";
import { parseJsonColumn, stringifyJsonColumn } from "./json.js";
import { applyMigrations } from "./migrations.js";
import type {
  DataStore,
  RepositoryBundle,
  ServiceUserPreferences
} from "./repositories.js";

type SqlRow = Record<string, unknown>;

function toNullableString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function toNullableNumber(value: unknown): number | null {
  return typeof value === "number" ? value : null;
}

function toBoolean(value: unknown): boolean {
  return value === 1 || value === true;
}

function runInTransaction<T>(database: DatabaseSync, work: () => T): T {
  database.exec("BEGIN");

  try {
    const result = work();
    database.exec("COMMIT");
    return result;
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

function mapAppConfig(row: SqlRow): AppConfig {
  return mergeAppConfig({
    id: "default",
    activeCidr: String(row.active_cidr),
    scannerBackendPreference: row.scanner_backend_preference as AppConfig["scannerBackendPreference"],
    quickScanIntervalSeconds: Number(row.quick_scan_interval_seconds),
    uiRefreshIntervalSeconds: Number(row.ui_refresh_interval_seconds),
    defaultPorts: parseJsonColumn<number[]>(
      toNullableString(row.default_ports_json),
      []
    ),
    tcpConnectTimeoutMs: Number(row.tcp_connect_timeout_ms),
    httpRequestTimeoutMs: Number(row.http_request_timeout_ms),
    lanConcurrency: Number(row.lan_concurrency),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  });
}

function mapEnvironmentCheck(row: SqlRow): EnvironmentCheck {
  return {
    id: String(row.id),
    dependencyName: String(row.dependency_name),
    available: toBoolean(row.available),
    version: toNullableString(row.version),
    executablePath: toNullableString(row.executable_path),
    installDecision: row.install_decision as EnvironmentCheck["installDecision"],
    checkedAt: String(row.checked_at)
  };
}

function mapHost(row: SqlRow): Host {
  return {
    address: String(row.address),
    hostname: toNullableString(row.hostname),
    aliases: parseJsonColumn<string[]>(toNullableString(row.aliases_json), []),
    mac: toNullableString(row.mac),
    vendor: toNullableString(row.vendor),
    osName: toNullableString(row.os_name),
    osVersion: toNullableString(row.os_version),
    sources: parseJsonColumn<string[]>(toNullableString(row.sources_json), []),
    lastStatus: row.last_status as Host["lastStatus"],
    firstSeen: String(row.first_seen),
    lastSeen: String(row.last_seen)
  };
}

function mapService(row: SqlRow): Service {
  return {
    id: String(row.id),
    hostAddress: String(row.host_address),
    port: Number(row.port),
    protocol: row.protocol as Service["protocol"],
    url: String(row.url),
    displayName: toNullableString(row.display_name),
    statusCode: toNullableNumber(row.status_code),
    title: toNullableString(row.title),
    serverHeader: toNullableString(row.server_header),
    serviceType: toNullableString(row.service_type),
    confidence: Number(row.confidence),
    evidence: toNullableString(row.evidence),
    sources: parseJsonColumn<string[]>(toNullableString(row.sources_json), []),
    bindAddress: toNullableString(row.bind_address),
    processName: toNullableString(row.process_name),
    processCommand: toNullableString(row.process_command),
    processStartedAt: toNullableString(row.process_started_at),
    iconUrl: toNullableString(row.icon_url),
    iconSource: row.icon_source as Service["iconSource"],
    firstSeen: String(row.first_seen),
    lastSeen: String(row.last_seen),
    lastOpenedAt: toNullableString(row.last_opened_at),
    lastStatus: row.last_status as Service["lastStatus"],
    managedBy: row.managed_by as Service["managedBy"],
    projectPath: toNullableString(row.project_path),
    serviceName: toNullableString(row.service_name),
    processId: toNullableNumber(row.process_id),
    desiredPort: toNullableNumber(row.desired_port),
    healthCheckUrl: toNullableString(row.health_check_url)
  };
}

function mapServiceGroup(row: SqlRow): ServiceGroup {
  return {
    id: String(row.id),
    name: String(row.name),
    description: toNullableString(row.description),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}

function mapServiceGroupMember(row: SqlRow): ServiceGroupMember {
  return {
    groupId: String(row.group_id),
    serviceId: String(row.service_id),
    sortOrder: Number(row.sort_order),
    createdAt: String(row.created_at)
  };
}

function mapIconAsset(row: SqlRow): IconAsset {
  return {
    id: String(row.id),
    serviceId: toNullableString(row.service_id),
    source: row.source as IconAsset["source"],
    sourceUrl: toNullableString(row.source_url),
    localPath: String(row.local_path),
    mimeType: String(row.mime_type),
    hash: String(row.hash),
    createdAt: String(row.created_at)
  };
}

function mapScanRun(row: SqlRow): ScanRun {
  return {
    id: String(row.id),
    mode: row.mode as ScanRun["mode"],
    targets: parseJsonColumn<string[]>(toNullableString(row.targets_json), []),
    scannerBackend: row.scanner_backend as ScanRun["scannerBackend"],
    status: row.status as ScanRun["status"],
    currentPhase: String(row.current_phase),
    startedAt: String(row.started_at),
    finishedAt: toNullableString(row.finished_at),
    cancelRequestedAt: toNullableString(row.cancel_requested_at),
    progress: parseJsonColumn<ScanRun["progress"]>(
      toNullableString(row.progress_json),
      null
    ),
    counts: parseJsonColumn<ScanRun["counts"]>(
      toNullableString(row.counts_json),
      null
    ),
    errorMessage: toNullableString(row.error_message)
  };
}

function mapManagedService(row: SqlRow): ManagedService {
  return {
    id: String(row.id),
    serviceId: toNullableString(row.service_id),
    projectPath: String(row.project_path),
    serviceName: String(row.service_name),
    displayName: toNullableString(row.display_name),
    command: String(row.command),
    cwd: String(row.cwd),
    envKeys: parseJsonColumn<string[]>(toNullableString(row.env_keys_json), []),
    desiredPort: toNullableNumber(row.desired_port),
    actualPort: toNullableNumber(row.actual_port),
    pid: toNullableNumber(row.pid),
    status: row.status as ManagedService["status"],
    healthStatus: row.health_status as ManagedService["healthStatus"],
    healthStatusCode: toNullableNumber(row.health_status_code),
    url: toNullableString(row.url),
    healthCheckUrl: toNullableString(row.health_check_url),
    logPath: String(row.log_path),
    stdoutTail: toNullableString(row.stdout_tail),
    stderrTail: toNullableString(row.stderr_tail),
    agentName: String(row.agent_name),
    agentSessionId: toNullableString(row.agent_session_id),
    startedBy: toNullableString(row.started_by),
    startedAt: toNullableString(row.started_at),
    stoppedAt: toNullableString(row.stopped_at),
    lastHealthCheckAt: toNullableString(row.last_health_check_at),
    lastStatusChangedAt: toNullableString(row.last_status_changed_at),
    lastActivityAt: toNullableString(row.last_activity_at),
    lastHeartbeatAt: toNullableString(row.last_heartbeat_at)
  };
}

function mapMcpCallRecord(row: SqlRow): McpCallRecord {
  return {
    id: String(row.id),
    managedServiceId: toNullableString(row.managed_service_id),
    agentName: String(row.agent_name),
    agentSessionId: toNullableString(row.agent_session_id),
    toolName: String(row.tool_name),
    status: row.status as McpCallRecord["status"],
    requestSummary: String(row.request_summary),
    responseSummary: String(row.response_summary),
    responseJson: parseJsonColumn<Record<string, unknown> | null>(
      toNullableString(row.response_json),
      null
    ),
    createdAt: String(row.created_at)
  };
}

function mapAgentIntegration(row: SqlRow): AgentIntegration {
  return {
    id: String(row.id),
    agentName: String(row.agent_name),
    configPath: String(row.config_path),
    status: row.status as AgentIntegration["status"],
    managedBlockHash: toNullableString(row.managed_block_hash),
    lastCheckedAt: String(row.last_checked_at)
  };
}

function bindService(statement: StatementSync, service: Service): void {
  statement.run(
    service.id,
    service.hostAddress,
    service.port,
    service.protocol,
    service.url,
    service.displayName,
    service.statusCode,
    service.title,
    service.serverHeader,
    service.serviceType,
    service.confidence,
    service.evidence,
    stringifyJsonColumn(service.sources),
    service.bindAddress,
    service.processName,
    service.processCommand,
    service.processStartedAt,
    service.iconUrl,
    service.iconSource,
    service.firstSeen,
    service.lastSeen,
    service.lastOpenedAt,
    service.lastStatus,
    service.managedBy,
    service.projectPath,
    service.serviceName,
    service.processId,
    service.desiredPort,
    service.healthCheckUrl
  );
}

function createRepositoryBundle(database: DatabaseSync): RepositoryBundle {
  const findAppConfig = database.prepare("SELECT * FROM app_config WHERE id = ?");
  const saveAppConfig = database.prepare(`
    INSERT INTO app_config (
      id,
      active_cidr,
      scanner_backend_preference,
      quick_scan_interval_seconds,
      ui_refresh_interval_seconds,
      default_ports_json,
      tcp_connect_timeout_ms,
      http_request_timeout_ms,
      lan_concurrency,
      created_at,
      updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      active_cidr = excluded.active_cidr,
      scanner_backend_preference = excluded.scanner_backend_preference,
      quick_scan_interval_seconds = excluded.quick_scan_interval_seconds,
      ui_refresh_interval_seconds = excluded.ui_refresh_interval_seconds,
      default_ports_json = excluded.default_ports_json,
      tcp_connect_timeout_ms = excluded.tcp_connect_timeout_ms,
      http_request_timeout_ms = excluded.http_request_timeout_ms,
      lan_concurrency = excluded.lan_concurrency,
      created_at = excluded.created_at,
      updated_at = excluded.updated_at
  `);

  const mapSingle = <T>(row: SqlRow | undefined, mapper: (value: SqlRow) => T): T | null =>
    row ? mapper(row) : null;

  return {
    appConfig: {
      find() {
        return mapSingle(findAppConfig.get("default"), mapAppConfig);
      },
      get() {
        const existing = this.find();

        if (existing) {
          return existing;
        }

        const created = mergeAppConfig({}, new Date());
        return this.save(created);
      },
      save(config) {
        saveAppConfig.run(
          config.id,
          config.activeCidr,
          config.scannerBackendPreference,
          config.quickScanIntervalSeconds,
          config.uiRefreshIntervalSeconds,
          stringifyJsonColumn(config.defaultPorts),
          config.tcpConnectTimeoutMs,
          config.httpRequestTimeoutMs,
          config.lanConcurrency,
          config.createdAt,
          config.updatedAt
        );

        return this.get();
      }
    },
    environmentChecks: {
      list() {
        const statement = database.prepare(
          "SELECT * FROM environment_checks ORDER BY dependency_name, id"
        );
        return statement.all().map(mapEnvironmentCheck);
      },
      replaceAll(checks) {
        return runInTransaction(database, () => {
          database.exec("DELETE FROM environment_checks");
          const insert = database.prepare(`
            INSERT INTO environment_checks (
              id,
              dependency_name,
              available,
              version,
              executable_path,
              install_decision,
              checked_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
          `);

          for (const check of checks) {
            insert.run(
              check.id,
              check.dependencyName,
              check.available ? 1 : 0,
              check.version,
              check.executablePath,
              check.installDecision,
              check.checkedAt
            );
          }

          return this.list();
        });
      },
      upsert(check) {
        const statement = database.prepare(`
          INSERT INTO environment_checks (
            id,
            dependency_name,
            available,
            version,
            executable_path,
            install_decision,
            checked_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            dependency_name = excluded.dependency_name,
            available = excluded.available,
            version = excluded.version,
            executable_path = excluded.executable_path,
            install_decision = excluded.install_decision,
            checked_at = excluded.checked_at
        `);
        statement.run(
          check.id,
          check.dependencyName,
          check.available ? 1 : 0,
          check.version,
          check.executablePath,
          check.installDecision,
          check.checkedAt
        );

        return (
          this.list().find((item) => item.id === check.id) ?? check
        );
      }
    },
    hosts: {
      list() {
        const statement = database.prepare("SELECT * FROM hosts ORDER BY address");
        return statement.all().map(mapHost);
      },
      get(address) {
        const statement = database.prepare("SELECT * FROM hosts WHERE address = ?");
        return mapSingle(statement.get(address), mapHost);
      },
      upsertDiscoveredHost(host) {
        const statement = database.prepare(`
          INSERT INTO hosts (
            address,
            hostname,
            aliases_json,
            mac,
            vendor,
            os_name,
            os_version,
            sources_json,
            last_status,
            first_seen,
            last_seen
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(address) DO UPDATE SET
            hostname = excluded.hostname,
            aliases_json = excluded.aliases_json,
            mac = COALESCE(excluded.mac, hosts.mac),
            vendor = COALESCE(excluded.vendor, hosts.vendor),
            os_name = COALESCE(excluded.os_name, hosts.os_name),
            os_version = COALESCE(excluded.os_version, hosts.os_version),
            sources_json = excluded.sources_json,
            last_status = excluded.last_status,
            last_seen = excluded.last_seen
        `);

        statement.run(
          host.address,
          host.hostname,
          stringifyJsonColumn(host.aliases),
          host.mac,
          host.vendor,
          host.osName,
          host.osVersion,
          stringifyJsonColumn(host.sources),
          host.lastStatus,
          host.firstSeen,
          host.lastSeen
        );

        return this.get(host.address) ?? host;
      }
    },
    services: {
      list() {
        const statement = database.prepare(
          "SELECT * FROM services ORDER BY host_address, port, protocol"
        );
        return statement.all().map(mapService);
      },
      get(id) {
        const statement = database.prepare("SELECT * FROM services WHERE id = ?");
        return mapSingle(statement.get(id), mapService);
      },
      upsertDiscoveredService(service) {
        const statement = database.prepare(`
          INSERT INTO services (
            id,
            host_address,
            port,
            protocol,
            url,
            display_name,
            status_code,
            title,
            server_header,
            service_type,
            confidence,
            evidence,
            sources_json,
            bind_address,
            process_name,
            process_command,
            process_started_at,
            icon_url,
            icon_source,
            first_seen,
            last_seen,
            last_opened_at,
            last_status,
            managed_by,
            project_path,
            service_name,
            process_id,
            desired_port,
            health_check_url
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            host_address = excluded.host_address,
            port = excluded.port,
            protocol = excluded.protocol,
            url = excluded.url,
            status_code = excluded.status_code,
            title = excluded.title,
            server_header = excluded.server_header,
            service_type = excluded.service_type,
            confidence = excluded.confidence,
            evidence = excluded.evidence,
            sources_json = excluded.sources_json,
            bind_address = excluded.bind_address,
            process_name = excluded.process_name,
            process_command = excluded.process_command,
            process_started_at = excluded.process_started_at,
            icon_url = CASE
              WHEN services.icon_source = 'custom' THEN services.icon_url
              ELSE excluded.icon_url
            END,
            icon_source = CASE
              WHEN services.icon_source = 'custom' THEN services.icon_source
              ELSE excluded.icon_source
            END,
            last_seen = excluded.last_seen,
            last_status = excluded.last_status,
            managed_by = excluded.managed_by,
            project_path = COALESCE(services.project_path, excluded.project_path),
            service_name = COALESCE(services.service_name, excluded.service_name),
            process_id = COALESCE(excluded.process_id, services.process_id),
            desired_port = COALESCE(excluded.desired_port, services.desired_port),
            health_check_url = COALESCE(excluded.health_check_url, services.health_check_url)
        `);

        bindService(statement, service);
        return this.get(service.id) ?? service;
      },
      updateUserPreferences(serviceId, preferences) {
        const existing = this.get(serviceId);

        if (!existing) {
          return null;
        }

        const updated: Service = {
          ...existing,
          ...preferences
        };
        const statement = database.prepare(`
          UPDATE services
          SET display_name = ?,
              icon_url = ?,
              icon_source = ?,
              last_opened_at = ?
          WHERE id = ?
        `);
        statement.run(
          updated.displayName,
          updated.iconUrl,
          updated.iconSource,
          updated.lastOpenedAt,
          serviceId
        );

        return this.get(serviceId);
      }
    },
    serviceGroups: {
      get(id) {
        const statement = database.prepare("SELECT * FROM service_groups WHERE id = ?");
        return mapSingle(statement.get(id), mapServiceGroup);
      },
      list() {
        const statement = database.prepare(
          "SELECT * FROM service_groups ORDER BY updated_at DESC, id"
        );
        return statement.all().map(mapServiceGroup);
      },
      save(group) {
        const statement = database.prepare(`
          INSERT INTO service_groups (id, name, description, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            description = excluded.description,
            created_at = excluded.created_at,
            updated_at = excluded.updated_at
        `);
        statement.run(
          group.id,
          group.name,
          group.description,
          group.createdAt,
          group.updatedAt
        );

        return this.list().find((item) => item.id === group.id) ?? group;
      },
      delete(id) {
        const statement = database.prepare("DELETE FROM service_groups WHERE id = ?");
        return statement.run(id).changes > 0;
      }
    },
    serviceGroupMembers: {
      listByGroup(groupId) {
        const statement = database.prepare(
          "SELECT * FROM service_group_members WHERE group_id = ? ORDER BY sort_order, created_at"
        );
        return statement.all(groupId).map(mapServiceGroupMember);
      },
      replaceMembers(groupId, members) {
        return runInTransaction(database, () => {
          database.prepare("DELETE FROM service_group_members WHERE group_id = ?").run(groupId);
          const insert = database.prepare(`
            INSERT INTO service_group_members (group_id, service_id, sort_order, created_at)
            VALUES (?, ?, ?, ?)
          `);

          for (const member of members) {
            insert.run(
              member.groupId,
              member.serviceId,
              member.sortOrder,
              member.createdAt
            );
          }

          return this.listByGroup(groupId);
        });
      }
    },
    iconAssets: {
      delete(id) {
        const statement = database.prepare("DELETE FROM icon_assets WHERE id = ?");
        return statement.run(id).changes > 0;
      },
      get(id) {
        const statement = database.prepare("SELECT * FROM icon_assets WHERE id = ?");
        return mapSingle(statement.get(id), mapIconAsset);
      },
      list() {
        const statement = database.prepare(
          "SELECT * FROM icon_assets ORDER BY created_at DESC, id"
        );
        return statement.all().map(mapIconAsset);
      },
      listByService(serviceId) {
        const statement = serviceId === null
          ? database.prepare(
              "SELECT * FROM icon_assets WHERE service_id IS NULL ORDER BY created_at DESC"
            )
          : database.prepare(
              "SELECT * FROM icon_assets WHERE service_id = ? ORDER BY created_at DESC"
            );

        return (serviceId === null ? statement.all() : statement.all(serviceId)).map(
          mapIconAsset
        );
      },
      save(asset) {
        const statement = database.prepare(`
          INSERT INTO icon_assets (
            id,
            service_id,
            source,
            source_url,
            local_path,
            mime_type,
            hash,
            created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            service_id = excluded.service_id,
            source = excluded.source,
            source_url = excluded.source_url,
            local_path = excluded.local_path,
            mime_type = excluded.mime_type,
            hash = excluded.hash,
            created_at = excluded.created_at
        `);
        statement.run(
          asset.id,
          asset.serviceId,
          asset.source,
          asset.sourceUrl,
          asset.localPath,
          asset.mimeType,
          asset.hash,
          asset.createdAt
        );

        return (
          this.listByService(asset.serviceId).find((item) => item.id === asset.id) ??
          asset
        );
      }
    },
    scanRuns: {
      list(limit) {
        const statement = typeof limit === "number"
          ? database.prepare(
              "SELECT * FROM scan_runs ORDER BY started_at DESC LIMIT ?"
            )
          : database.prepare(
              "SELECT * FROM scan_runs ORDER BY started_at DESC"
            );

        return (typeof limit === "number" ? statement.all(limit) : statement.all()).map(
          mapScanRun
        );
      },
      get(id) {
        const statement = database.prepare("SELECT * FROM scan_runs WHERE id = ?");
        return mapSingle(statement.get(id), mapScanRun);
      },
      getLatestFinished() {
        const statement = database.prepare(`
          SELECT * FROM scan_runs
          WHERE finished_at IS NOT NULL
          ORDER BY finished_at DESC
          LIMIT 1
        `);
        return mapSingle(statement.get(), mapScanRun);
      },
      getRunning() {
        const statement = database.prepare(`
          SELECT * FROM scan_runs
          WHERE status IN ('pending', 'running')
          ORDER BY CASE status WHEN 'running' THEN 0 ELSE 1 END, started_at DESC
          LIMIT 1
        `);
        return mapSingle(statement.get(), mapScanRun);
      },
      save(run) {
        const statement = database.prepare(`
          INSERT INTO scan_runs (
            id,
            mode,
            targets_json,
            scanner_backend,
            status,
            current_phase,
            started_at,
            finished_at,
            cancel_requested_at,
            progress_json,
            counts_json,
            error_message
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            mode = excluded.mode,
            targets_json = excluded.targets_json,
            scanner_backend = excluded.scanner_backend,
            status = excluded.status,
            current_phase = excluded.current_phase,
            started_at = excluded.started_at,
            finished_at = excluded.finished_at,
            cancel_requested_at = excluded.cancel_requested_at,
            progress_json = excluded.progress_json,
            counts_json = excluded.counts_json,
            error_message = excluded.error_message
        `);
        statement.run(
          run.id,
          run.mode,
          stringifyJsonColumn(run.targets),
          run.scannerBackend,
          run.status,
          run.currentPhase,
          run.startedAt,
          run.finishedAt,
          run.cancelRequestedAt,
          stringifyJsonColumn(run.progress),
          stringifyJsonColumn(run.counts),
          run.errorMessage
        );

        return this.get(run.id) ?? run;
      }
    },
    managedServices: {
      list() {
        const statement = database.prepare(
          "SELECT * FROM managed_services ORDER BY service_name, id"
        );
        return statement.all().map(mapManagedService);
      },
      get(id) {
        const statement = database.prepare(
          "SELECT * FROM managed_services WHERE id = ?"
        );
        return mapSingle(statement.get(id), mapManagedService);
      },
      save(service) {
        const statement = database.prepare(`
          INSERT INTO managed_services (
            id,
            service_id,
            project_path,
            service_name,
            display_name,
            command,
            cwd,
            env_keys_json,
            desired_port,
            actual_port,
            pid,
            status,
            health_status,
            health_status_code,
            url,
            health_check_url,
            log_path,
            stdout_tail,
            stderr_tail,
            agent_name,
            agent_session_id,
            started_by,
            started_at,
            stopped_at,
            last_health_check_at,
            last_status_changed_at,
            last_activity_at,
            last_heartbeat_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            service_id = excluded.service_id,
            project_path = excluded.project_path,
            service_name = excluded.service_name,
            display_name = excluded.display_name,
            command = excluded.command,
            cwd = excluded.cwd,
            env_keys_json = excluded.env_keys_json,
            desired_port = excluded.desired_port,
            actual_port = excluded.actual_port,
            pid = excluded.pid,
            status = excluded.status,
            health_status = excluded.health_status,
            health_status_code = excluded.health_status_code,
            url = excluded.url,
            health_check_url = excluded.health_check_url,
            log_path = excluded.log_path,
            stdout_tail = excluded.stdout_tail,
            stderr_tail = excluded.stderr_tail,
            agent_name = excluded.agent_name,
            agent_session_id = excluded.agent_session_id,
            started_by = excluded.started_by,
            started_at = excluded.started_at,
            stopped_at = excluded.stopped_at,
            last_health_check_at = excluded.last_health_check_at,
            last_status_changed_at = excluded.last_status_changed_at,
            last_activity_at = excluded.last_activity_at,
            last_heartbeat_at = excluded.last_heartbeat_at
        `);
        statement.run(
          service.id,
          service.serviceId,
          service.projectPath,
          service.serviceName,
          service.displayName,
          service.command,
          service.cwd,
          stringifyJsonColumn(service.envKeys),
          service.desiredPort,
          service.actualPort,
          service.pid,
          service.status,
          service.healthStatus,
          service.healthStatusCode,
          service.url,
          service.healthCheckUrl,
          service.logPath,
          service.stdoutTail,
          service.stderrTail,
          service.agentName,
          service.agentSessionId,
          service.startedBy,
          service.startedAt,
          service.stoppedAt,
          service.lastHealthCheckAt,
          service.lastStatusChangedAt,
          service.lastActivityAt,
          service.lastHeartbeatAt
        );

        return this.get(service.id) ?? service;
      },
      delete(id) {
        const statement = database.prepare(
          "DELETE FROM managed_services WHERE id = ?"
        );
        const result = statement.run(id);
        return Number(result.changes ?? 0) > 0;
      }
    },
    mcpCallRecords: {
      listByManagedService(managedServiceId) {
        const statement = managedServiceId === null
          ? database.prepare(
              "SELECT * FROM mcp_call_records WHERE managed_service_id IS NULL ORDER BY created_at DESC"
            )
          : database.prepare(
              "SELECT * FROM mcp_call_records WHERE managed_service_id = ? ORDER BY created_at DESC"
            );

        return (managedServiceId === null
          ? statement.all()
          : statement.all(managedServiceId)
        ).map(mapMcpCallRecord);
      },
      save(record) {
        const statement = database.prepare(`
          INSERT INTO mcp_call_records (
            id,
            managed_service_id,
            agent_name,
            agent_session_id,
            tool_name,
            status,
            request_summary,
            response_summary,
            response_json,
            created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            managed_service_id = excluded.managed_service_id,
            agent_name = excluded.agent_name,
            agent_session_id = excluded.agent_session_id,
            tool_name = excluded.tool_name,
            status = excluded.status,
            request_summary = excluded.request_summary,
            response_summary = excluded.response_summary,
            response_json = excluded.response_json,
            created_at = excluded.created_at
        `);
        statement.run(
          record.id,
          record.managedServiceId,
          record.agentName,
          record.agentSessionId,
          record.toolName,
          record.status,
          record.requestSummary,
          record.responseSummary,
          stringifyJsonColumn(record.responseJson),
          record.createdAt
        );

        return (
          this.listByManagedService(record.managedServiceId).find(
            (item) => item.id === record.id
          ) ?? record
        );
      }
    },
    agentIntegrations: {
      list() {
        const statement = database.prepare(
          "SELECT * FROM agent_integrations ORDER BY agent_name, id"
        );
        return statement.all().map(mapAgentIntegration);
      },
      save(integration) {
        const statement = database.prepare(`
          INSERT INTO agent_integrations (
            id,
            agent_name,
            config_path,
            status,
            managed_block_hash,
            last_checked_at
          ) VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            agent_name = excluded.agent_name,
            config_path = excluded.config_path,
            status = excluded.status,
            managed_block_hash = excluded.managed_block_hash,
            last_checked_at = excluded.last_checked_at
        `);
        statement.run(
          integration.id,
          integration.agentName,
          integration.configPath,
          integration.status,
          integration.managedBlockHash,
          integration.lastCheckedAt
        );

        return (
          this.list().find((item) => item.id === integration.id) ?? integration
        );
      }
    }
  };
}

export interface OpenSqliteDataStoreOptions {
  rootDir?: string;
}

export function openSqliteDataStore(
  options: OpenSqliteDataStoreOptions = {}
): DataStore {
  const paths = createRuntimePaths(options.rootDir);
  const database = new DatabaseSync(paths.databasePath);

  database.exec("PRAGMA foreign_keys = ON;");
  database.exec("PRAGMA journal_mode = WAL;");
  database.exec("PRAGMA busy_timeout = 5000;");
  applyMigrations(database);

  return {
    paths,
    repositories: createRepositoryBundle(database),
    close() {
      database.close();
    }
  };
}
