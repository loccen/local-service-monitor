import type {
  EnvironmentCheck,
  HostStatus,
  ManagedServiceStatus,
  RuntimeStatus,
  ScanRun,
  ScannerBackend,
  Service,
  ServiceStatus
} from "../../../core/contracts";
import type {
  AgentCallRecord,
  GroupDetailField,
  HostDetail,
  HostListItem,
  HostProcessItem,
  ManagedServiceRow,
  RuntimeOverview,
  ServiceRow,
  StatusTone,
  SummaryMetric
} from "../mockData";
import type { ApiHost, ApiManagedService, ApiMcpCall } from "./api";

export interface ScanSummaryView {
  title: string;
  statusText: string;
  statusTone: StatusTone;
  mode: string;
  startedAt: string;
  duration: string;
  scanner: string;
  hostCount: string;
  serviceCount: string;
  actionLabel: string;
}

export interface StatusBucketView {
  id: string;
  name: string;
  count: number;
  tone: StatusTone;
}

export interface ScanHistoryItemView {
  id: string;
  mode: string;
  backend: string;
  startedAt: string;
  duration: string;
  status: string;
  statusTone: StatusTone;
  hostCount: string;
  serviceCount: string;
  failureText: string | null;
}

export interface EnvironmentCheckView {
  id: string;
  name: string;
  statusText: string;
  tone: StatusTone;
  version: string;
  executablePath: string;
  checkedAt: string;
  installHint: string;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatAbsoluteTime(value: string | null): string {
  if (!value) {
    return "--";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function formatRelativeTime(value: string | null): string {
  if (!value) {
    return "--";
  }

  const target = new Date(value).getTime();
  if (Number.isNaN(target)) {
    return value;
  }

  const diffMs = Date.now() - target;
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (diffMs < minute) {
    return "刚刚";
  }
  if (diffMs < hour) {
    return `${Math.max(1, Math.floor(diffMs / minute))} 分钟前`;
  }
  if (diffMs < day) {
    return `${Math.max(1, Math.floor(diffMs / hour))} 小时前`;
  }
  return `${Math.max(1, Math.floor(diffMs / day))} 天前`;
}

function joinOrFallback(values: Array<string | null | undefined>, fallback = "--"): string {
  const normalized = values.map((value) => value?.trim()).filter(Boolean) as string[];
  return normalized.length > 0 ? normalized.join(" / ") : fallback;
}

export function formatScannerBackendLabel(value: ScannerBackend): string {
  if (value === "auto") {
    return "自动（auto）";
  }
  if (value === "nmap") {
    return "nmap";
  }
  return "内置扫描器（builtin）";
}

function toHostTone(status: HostStatus): StatusTone {
  if (status === "online") {
    return "online";
  }
  if (status === "offline") {
    return "danger";
  }
  return "neutral";
}

function toServiceTone(status: ServiceStatus): StatusTone {
  if (status === "online") {
    return "online";
  }
  if (status === "offline") {
    return "danger";
  }
  return "neutral";
}

function toManagedServiceTone(status: ManagedServiceStatus): StatusTone {
  if (status === "running") {
    return "online";
  }
  if (status === "starting" || status === "registered") {
    return "managed";
  }
  if (status === "stopped") {
    return "warning";
  }
  return "danger";
}

function toManagedStatusText(status: ManagedServiceStatus): string {
  if (status === "running") {
    return "在线";
  }
  if (status === "starting") {
    return "启动中";
  }
  if (status === "registered") {
    return "已登记";
  }
  if (status === "stopped") {
    return "已停止";
  }
  if (status === "orphaned") {
    return "失联";
  }
  return "异常";
}

function toHealthTone(service: ApiManagedService): StatusTone {
  if (service.healthStatus === "passing") {
    return "online";
  }
  if (service.healthStatus === "failing") {
    return "danger";
  }
  if (service.status === "running") {
    return "warning";
  }
  return "neutral";
}

function toHealthText(service: ApiManagedService): string {
  if (service.healthStatusCode) {
    return `${service.healthStatusCode} ${service.healthStatus === "passing" ? "OK" : "失败"}`;
  }
  if (service.healthStatus === "passing") {
    return "通过";
  }
  if (service.healthStatus === "failing") {
    return "失败";
  }
  return "--";
}

export function inferServiceIcon(service: {
  displayName?: string | null;
  serviceName?: string | null;
  serviceType?: string | null;
  url?: string | null;
  port?: number | null;
}): ServiceRow["icon"] {
  const source = [
    service.displayName,
    service.serviceName,
    service.serviceType,
    service.url,
    typeof service.port === "number" ? String(service.port) : null
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (source.includes("story")) return "storybook";
  if (source.includes("openwebui")) return "openwebui";
  if (source.includes("admin") || source.includes("next")) return "admin";
  if (source.includes("react")) return "react";
  if (source.includes("pay")) return "pay";
  if (source.includes("api") || source.includes("spring")) return "api";
  if (source.includes("vite") || source.includes("front")) return "bolt";
  return "unknown";
}

export function getServiceDisplayName(service: Service): string {
  return service.displayName?.trim() || service.serviceName?.trim() || service.url;
}

export function getServiceTypeLabel(service: Service): string {
  return service.serviceType?.trim() || "未识别";
}

export function getServiceSourceLabel(service: Service): string {
  if (service.managedBy === "lsm-mcp") {
    return "lsm-mcp";
  }

  return service.sources[0] ?? "未知来源";
}

export function getServiceManagedLabel(service: Service): string | undefined {
  return service.managedBy === "lsm-mcp" ? "由 MCP 管理" : undefined;
}

export function toServiceRow(service: Service): ServiceRow {
  return {
    id: service.id,
    icon: inferServiceIcon(service),
    name: getServiceDisplayName(service),
    url: service.url,
    type: getServiceTypeLabel(service),
    statusText: service.lastStatus === "online" ? "在线" : service.lastStatus === "offline" ? "离线" : "未知",
    statusTone: toServiceTone(service.lastStatus),
    source: getServiceSourceLabel(service),
    lastSeen: formatRelativeTime(service.lastSeen),
    managedLabel: getServiceManagedLabel(service),
    actions: ["open", "detail"]
  };
}

export function toHostListItem(host: ApiHost): HostListItem {
  const title = host.hostname?.trim() || host.address;
  const subtitle = joinOrFallback([host.address, ...(host.aliases ?? [])], host.address);

  return {
    id: host.address,
    title,
    subtitle,
    statusText: host.lastStatus === "online" ? "在线" : host.lastStatus === "offline" ? "离线" : "未知",
    statusTone: toHostTone(host.lastStatus),
    serviceCount: host.serviceCount
  };
}

export function toHostMetrics(host: ApiHost): SummaryMetric[] {
  const onlineCount = host.services.filter((service) => service.lastStatus === "online").length;
  const managedCount = host.services.filter((service) => service.managedBy === "lsm-mcp").length;

  return [
    {
      id: "web-count",
      label: "Web 服务",
      value: `${host.serviceCount} 个`,
      tone: "managed"
    },
    {
      id: "online-count",
      label: "在线",
      value: `${onlineCount} 个在线`,
      tone: onlineCount > 0 ? "online" : "neutral"
    },
    {
      id: "managed-count",
      label: "MCP 管理",
      value: `${managedCount} 个`,
      tone: managedCount > 0 ? "managed" : "neutral"
    },
    {
      id: "refresh",
      label: "最近刷新",
      value: formatRelativeTime(host.lastSeen),
      tone: "neutral"
    }
  ];
}

export function toHostDetail(host: ApiHost): HostDetail {
  const openPorts = host.services
    .map((service) => service.port)
    .sort((left, right) => left - right)
    .join(", ");

  return {
    title: host.hostname?.trim() || host.address,
    badge: host.lastStatus === "online" ? "在线" : host.lastStatus === "offline" ? "离线" : "未知",
    badgeTone: toHostTone(host.lastStatus),
    address: host.address,
    fields: [
      { label: "主机名", value: host.hostname ?? "--" },
      { label: "地址", value: host.address },
      { label: "别名", value: joinOrFallback(host.aliases, "--") },
      { label: "来源", value: joinOrFallback(host.sources, "--") },
      {
        label: "操作系统",
        value: joinOrFallback([host.osName, host.osVersion], "待扫描补充")
      },
      { label: "首次发现", value: formatAbsoluteTime(host.firstSeen) },
      { label: "最后在线", value: formatRelativeTime(host.lastSeen) },
      {
        label: `开放端口 (${host.services.length})`,
        value: openPorts || "--"
      },
      { label: "MAC 地址", value: host.mac ?? "--" },
      { label: "厂商", value: host.vendor ?? "待扫描补充" }
    ],
    processes: toHostProcesses(host.services)
  };
}

export function toHostProcesses(services: Service[]): HostProcessItem[] {
  return services
    .filter((service) => service.processName || service.processId || service.processStartedAt)
    .map((service) => ({
      port: String(service.port),
      processName: service.processName ?? "待识别",
      pid: service.processId ? String(service.processId) : "--",
      startedAt: formatAbsoluteTime(service.processStartedAt)
    }));
}

export function findManagedServiceByServiceId(
  managedServices: ApiManagedService[],
  serviceId: string
): ApiManagedService | null {
  return managedServices.find((service) => service.serviceId === serviceId) ?? null;
}

export function toGroupDetailFields(
  service: Service,
  managedService: ApiManagedService | null
): GroupDetailField[] {
  return [
    { label: "服务名称", value: getServiceDisplayName(service) },
    { label: "URL", value: service.url },
    { label: "服务类型", value: getServiceTypeLabel(service) },
    {
      label: "状态",
      value: service.lastStatus === "online" ? "在线" : service.lastStatus === "offline" ? "离线" : "未知",
      tone: toServiceTone(service.lastStatus)
    },
    { label: "PID", value: managedService?.pid ? String(managedService.pid) : "待后端详情接口" },
    {
      label: "项目目录",
      value: managedService?.projectPath ?? service.projectPath ?? "待后端详情接口"
    },
    {
      label: "启动命令",
      value: managedService?.command ?? "待后端详情接口"
    },
    {
      label: "健康检查",
      value: managedService ? toHealthText(managedService) : "待后端详情接口",
      tone: managedService ? toHealthTone(managedService) : "neutral"
    }
  ];
}

export function toManagedServiceRow(service: ApiManagedService): ManagedServiceRow {
  return {
    id: service.id,
    icon: inferServiceIcon(service),
    name: service.displayName?.trim() || service.serviceName,
    agent: service.agentName,
    projectPath: service.projectPath,
    port: service.actualPort ? String(service.actualPort) : service.desiredPort ? String(service.desiredPort) : "--",
    pid: service.pid ? String(service.pid) : "--",
    statusText: toManagedStatusText(service.status),
    statusTone: toManagedServiceTone(service.status),
    healthText: toHealthText(service),
    healthTone: toHealthTone(service),
    lastActivity: formatRelativeTime(service.lastActivityAt ?? service.lastStatusChangedAt ?? service.startedAt),
    actions: ["open", "detail"]
  };
}

export function toStatusBuckets(services: ApiManagedService[]): StatusBucketView[] {
  const counts = {
    all: services.length,
    running: services.filter((service) => service.status === "running").length,
    stopped: services.filter((service) => service.status === "stopped").length,
    error: services.filter((service) => ["failed", "orphaned"].includes(service.status)).length
  };

  return [
    { id: "all", name: "全部", count: counts.all, tone: "neutral" },
    { id: "running", name: "运行中", count: counts.running, tone: "online" },
    { id: "stopped", name: "已停止", count: counts.stopped, tone: "warning" },
    { id: "error", name: "异常", count: counts.error, tone: "danger" }
  ];
}

export function matchesStatusBucket(service: ApiManagedService, bucketId: string): boolean {
  if (bucketId === "all") {
    return true;
  }
  if (bucketId === "running") {
    return service.status === "running";
  }
  if (bucketId === "stopped") {
    return service.status === "stopped";
  }
  if (bucketId === "error") {
    return service.status === "failed" || service.status === "orphaned";
  }

  return true;
}

export function toManagedServiceDetailFields(service: ApiManagedService): GroupDetailField[] {
  return [
    { label: "Agent", value: service.agentName },
    { label: "项目目录", value: service.projectPath },
    { label: "启动命令", value: service.command },
    { label: "期望端口", value: service.desiredPort ? String(service.desiredPort) : "--" },
    { label: "实际端口", value: service.actualPort ? String(service.actualPort) : "--" },
    { label: "PID", value: service.pid ? String(service.pid) : "--" },
    { label: "服务 URL", value: service.url ?? "--" },
    { label: "日志路径", value: service.logPath },
    {
      label: "环境变量（仅键）",
      value: service.envKeys.length > 0 ? service.envKeys.join(", ") : "--"
    },
    {
      label: "健康检查",
      value: toHealthText(service),
      tone: toHealthTone(service)
    },
    {
      label: "最近活动时间",
      value: formatAbsoluteTime(service.lastActivityAt ?? service.lastStatusChangedAt ?? service.startedAt)
    }
  ];
}

export function toCallRecord(call: ApiMcpCall): AgentCallRecord {
  let tone: StatusTone = "neutral";

  if (["ok", "started", "stopped", "restarted", "claimed", "released"].includes(call.status)) {
    tone = "online";
  } else if (["already_running"].includes(call.status)) {
    tone = "warning";
  } else if (["port_conflict", "failed", "not_found"].includes(call.status)) {
    tone = "danger";
  }

  return {
    time: formatAbsoluteTime(call.createdAt),
    method: call.toolName,
    status: call.status,
    tone,
    summary: call.responseSummary || call.requestSummary || "暂无摘要"
  };
}

export function toStructuredPreview(call: ApiMcpCall | null): string {
  if (!call) {
    return JSON.stringify(
      {
        status: "pending_backend",
        message: "当前没有可展示的 MCP 返回记录。"
      },
      null,
      2
    );
  }

  try {
    return JSON.stringify(JSON.parse(call.responseSummary), null, 2);
  } catch {
    return JSON.stringify(
      {
        status: call.status,
        toolName: call.toolName,
        responseSummary: call.responseSummary || "当前接口未返回结构化 JSON。"
      },
      null,
      2
    );
  }
}

export function toRuntimeOverview(status: RuntimeStatus | null): RuntimeOverview {
  if (!status) {
    return {
      activeCidr: "加载中",
      scannerBackend: "加载中",
      lastScanAt: "--",
      refreshNote: "顶部状态会自动刷新"
    };
  }

  return {
    activeCidr: status.activeCidr,
    scannerBackend: status.backendPreference,
    lastScanAt: status.lastScanAt ? formatAbsoluteTime(status.lastScanAt) : "暂无扫描记录",
    refreshNote: "数据每 30 秒自动刷新"
  };
}

export function toEnvironmentCheckView(check: EnvironmentCheck): EnvironmentCheckView {
  const installHint = check.available
    ? "已通过当前环境检测。"
    : check.id === "nmap"
      ? check.installDecision === "declined"
        ? "尚未安装 nmap，当前记录为暂不安装；安装后可点重新检测。"
        : "尚未检测到 nmap，可安装后点重新检测。"
      : "当前依赖未通过检测，可检查安装与路径配置后重新检测。";

  return {
    id: check.id,
    name: check.dependencyName,
    statusText: check.available ? "可用" : "不可用",
    tone: check.available ? "online" : "warning",
    version: check.version?.trim() || "--",
    executablePath: check.executablePath?.trim() || "--",
    checkedAt: formatAbsoluteTime(check.checkedAt),
    installHint
  };
}

export function findEnvironmentCheck(
  checks: EnvironmentCheck[],
  id: string
): EnvironmentCheckView | null {
  const matched = checks.find((check) => check.id === id);
  return matched ? toEnvironmentCheckView(matched) : null;
}

export function toScanSummary(status: RuntimeStatus | null): ScanSummaryView {
  if (!status) {
    return {
      title: "当前扫描任务",
      statusText: "加载中",
      statusTone: "neutral",
      mode: "等待运行时状态",
      startedAt: "--",
      duration: "--",
      scanner: "--",
      hostCount: "待后端补充",
      serviceCount: "待后端补充",
      actionLabel: "扫描详情待补"
    };
  }

  if (!status.runningScan) {
    return {
      title: "当前扫描任务",
      statusText: "空闲",
      statusTone: "success",
      mode: "暂无运行中的扫描",
      startedAt: status.lastScanAt ? formatAbsoluteTime(status.lastScanAt) : "--",
      duration: "最近一次扫描已结束",
      scanner: status.backendPreference,
      hostCount: "待后端补充",
      serviceCount: "待后端补充",
      actionLabel: "扫描详情待补"
    };
  }

  return {
    title: "当前扫描任务",
    statusText: "进行中",
    statusTone: "managed",
    mode: status.runningScan.mode === "full" ? "全端口扫描" : status.runningScan.mode === "refresh" ? "刷新扫描" : "轻量扫描",
    startedAt: status.lastScanAt ? formatAbsoluteTime(status.lastScanAt) : "进行中",
    duration: status.runningScan.phase,
    scanner: status.backendPreference,
    hostCount: "待后端补充",
    serviceCount: "待后端补充",
    actionLabel: "扫描详情待补"
  };
}

function scanModeLabel(mode: ScanRun["mode"]): string {
  if (mode === "full") {
    return "全端口扫描";
  }
  if (mode === "refresh") {
    return "刷新扫描";
  }
  return "轻量扫描";
}

function scanStatusLabel(scan: ScanRun): { text: string; tone: StatusTone } {
  if (scan.cancelRequestedAt && (scan.status === "running" || scan.status === "pending")) {
    return { text: "取消中", tone: "warning" };
  }

  if (scan.status === "running") {
    return { text: "进行中", tone: "managed" };
  }
  if (scan.status === "pending") {
    return { text: "排队中", tone: "warning" };
  }
  if (scan.status === "completed") {
    return { text: "已完成", tone: "success" };
  }
  if (scan.status === "cancelled") {
    return { text: "已取消", tone: "warning" };
  }
  return { text: "失败", tone: "danger" };
}

function scanDurationText(scan: ScanRun): string {
  if (scan.finishedAt && scan.startedAt) {
    const started = new Date(scan.startedAt).getTime();
    const finished = new Date(scan.finishedAt).getTime();
    if (!Number.isNaN(started) && !Number.isNaN(finished) && finished >= started) {
      const totalSeconds = Math.round((finished - started) / 1000);
      const minutes = Math.floor(totalSeconds / 60);
      const seconds = totalSeconds % 60;
      return minutes > 0 ? `${minutes} 分 ${seconds} 秒` : `${seconds} 秒`;
    }
  }

  return scan.progress?.message ?? scan.currentPhase;
}

export function toScanHistoryItems(scans: ScanRun[]): ScanHistoryItemView[] {
  return scans.map((scan) => {
    const status = scanStatusLabel(scan);
    return {
      id: scan.id,
      mode: scanModeLabel(scan.mode),
      backend: scan.scannerBackend,
      startedAt: formatAbsoluteTime(scan.startedAt),
      duration: scanDurationText(scan),
      status: status.text,
      statusTone: status.tone,
      hostCount: scan.counts ? String(scan.counts.hostsDiscovered) : "--",
      serviceCount: scan.counts ? String(scan.counts.servicesDiscovered) : "--",
      failureText: scan.errorMessage
    };
  });
}
