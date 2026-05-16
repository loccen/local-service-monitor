export type StatusTone =
  | "online"
  | "offline"
  | "managed"
  | "warning"
  | "danger"
  | "neutral"
  | "success";

export interface RuntimeOverview {
  activeCidr: string;
  scannerBackend: string;
  lastScanAt: string;
  refreshNote: string;
}

export interface HostListItem {
  id: string;
  title: string;
  subtitle: string;
  statusText: string;
  statusTone: StatusTone;
  serviceCount: number;
}

export interface SummaryMetric {
  id: string;
  label: string;
  value: string;
  tone: StatusTone;
}

export interface ServiceRow {
  id: string;
  icon: "bolt" | "api" | "admin" | "storybook" | "openwebui" | "unknown" | "pay" | "react";
  name: string;
  url: string;
  type: string;
  statusText: string;
  statusTone: StatusTone;
  source: string;
  lastSeen: string;
  managedLabel?: string;
  actions: Array<"open" | "detail" | "refresh" | "restart" | "stop" | "start" | "claim">;
}

export interface HostProcessItem {
  port: string;
  processName: string;
  pid: string;
  startedAt: string;
}

export interface HostDetail {
  title: string;
  badge: string;
  badgeTone: StatusTone;
  address: string;
  fields: Array<{ label: string; value: string }>;
  processes: HostProcessItem[];
}

export interface GroupListItem {
  id: string;
  name: string;
  count: number;
  active?: boolean;
}

export interface GroupDetailField {
  label: string;
  value: string;
  tone?: StatusTone;
}

export interface ManagedServiceRow {
  id: string;
  icon: ServiceRow["icon"];
  name: string;
  agent: string;
  projectPath: string;
  port: string;
  pid: string;
  statusText: string;
  statusTone: StatusTone;
  healthText: string;
  healthTone: StatusTone;
  lastActivity: string;
  actions: Array<"open" | "detail" | "refresh" | "restart" | "stop" | "start">;
}

export interface AgentCallRecord {
  time: string;
  method: string;
  status: string;
  tone: StatusTone;
  summary: string;
}

export const runtimeOverview: RuntimeOverview = {
  activeCidr: "192.168.31.0/24",
  scannerBackend: "nmap",
  lastScanAt: "2026-05-17 09:42:10",
  refreshNote: "数据每 30 秒自动刷新"
};

export const currentScanSummary = {
  title: "当前扫描任务",
  statusText: "已完成",
  statusTone: "success" as const,
  mode: "轻量扫描",
  startedAt: "09:41:28",
  duration: "00:00:38",
  scanner: "nmap",
  hostCount: "32",
  serviceCount: "24",
  actionLabel: "查看扫描历史"
};

export const hostsPageData = {
  hostCountLabel: "主机 (4)",
  selectedTitle: "主机： 本机 localhost",
  hostSearchPlaceholder: "搜索主机地址/名称",
  list: [
    {
      id: "localhost",
      title: "本机",
      subtitle: "localhost / 127.0.0.1",
      statusText: "在线",
      statusTone: "online",
      serviceCount: 6
    },
    {
      id: "host-20",
      title: "192.168.31.20",
      subtitle: "mall-dev-pro",
      statusText: "在线",
      statusTone: "online",
      serviceCount: 3
    },
    {
      id: "host-25",
      title: "192.168.31.25",
      subtitle: "mac-mini-media",
      statusText: "在线",
      statusTone: "online",
      serviceCount: 1
    },
    {
      id: "host-50",
      title: "192.168.31.50",
      subtitle: "storybook-cache",
      statusText: "离线",
      statusTone: "danger",
      serviceCount: 1
    }
  ] satisfies HostListItem[],
  metrics: [
    { id: "web-count", label: "Web 服务", value: "6 个 Web 服务", tone: "managed" },
    { id: "online-count", label: "在线", value: "4 个在线", tone: "online" },
    { id: "managed-count", label: "MCP 管理", value: "2 个由 MCP 管理", tone: "managed" },
    { id: "refresh", label: "最近刷新", value: "最近刷新 刚刚", tone: "neutral" }
  ] satisfies SummaryMetric[],
  services: [
    {
      id: "mall-frontend",
      icon: "bolt",
      name: "商城前端",
      url: "http://localhost:5173",
      type: "Vite",
      statusText: "在线",
      statusTone: "online",
      source: "lsm-mcp",
      lastSeen: "刚刚",
      managedLabel: "由 MCP 管理",
      actions: ["open", "detail", "refresh"]
    },
    {
      id: "mall-api",
      icon: "api",
      name: "商城 API",
      url: "http://localhost:18081",
      type: "Spring Boot API",
      statusText: "在线",
      statusTone: "online",
      source: "lsm-mcp",
      lastSeen: "30 秒前",
      managedLabel: "由 MCP 管理",
      actions: ["open", "detail", "refresh"]
    },
    {
      id: "admin-panel",
      icon: "admin",
      name: "Admin 后台",
      url: "http://localhost:8080",
      type: "Next.js",
      statusText: "在线",
      statusTone: "online",
      source: "local-listen",
      lastSeen: "1 分钟前",
      actions: ["open", "detail", "refresh"]
    },
    {
      id: "storybook",
      icon: "storybook",
      name: "Storybook",
      url: "http://localhost:6006",
      type: "Storybook",
      statusText: "离线",
      statusTone: "danger",
      source: "历史记录",
      lastSeen: "2 小时前",
      actions: ["open", "detail", "start"]
    },
    {
      id: "openwebui",
      icon: "openwebui",
      name: "OpenWebUI",
      url: "http://localhost:3000",
      type: "OpenWebUI",
      statusText: "在线",
      statusTone: "online",
      source: "local-listen",
      lastSeen: "刚刚",
      actions: ["open", "detail", "refresh"]
    },
    {
      id: "unknown-9222",
      icon: "unknown",
      name: "未知 Web 服务",
      url: "http://localhost:9222",
      type: "未知",
      statusText: "在线",
      statusTone: "online",
      source: "local-listen",
      lastSeen: "5 分钟前",
      actions: ["open", "detail", "refresh"]
    }
  ] satisfies ServiceRow[],
  detail: {
    title: "localhost",
    badge: "在线",
    badgeTone: "online",
    address: "127.0.0.1",
    fields: [
      { label: "主机名", value: "localhost" },
      { label: "地址", value: "127.0.0.1" },
      { label: "别名", value: "::1" },
      { label: "来源", value: "local-listen / lsof" },
      { label: "操作系统", value: "macOS 14.5 (23F79)" },
      { label: "首次发现", value: "2026-05-17 09:41:28" },
      { label: "最后在线", value: "刚刚" },
      { label: "开放端口 (6)", value: "3000, 5173, 6006, 8080, 9222, 18081" },
      { label: "MAC 地址", value: "---" },
      { label: "厂商", value: "---" }
    ],
    processes: [
      { port: "3000", processName: "openwebui", pid: "41231", startedAt: "09:39:12" },
      { port: "5173", processName: "node (vite)", pid: "52314", startedAt: "09:38:41" },
      { port: "6006", processName: "node (storybook)", pid: "41567", startedAt: "09:36:02" },
      { port: "8080", processName: "next-server", pid: "43321", startedAt: "09:37:11" },
      { port: "9222", processName: "node", pid: "45123", startedAt: "09:39:58" },
      { port: "18081", processName: "java (spring-boot)", pid: "52501", startedAt: "09:38:47" }
    ]
  } satisfies HostDetail
};

export const groupsPageData = {
  selectedGroupTitle: "分组： 商城本地开发环境 (2)",
  groups: [
    { id: "all", name: "全部服务", count: 24 },
    { id: "ungrouped", name: "未分组", count: 7 },
    { id: "mall-local", name: "商城本地开发环境", count: 2, active: true },
    { id: "ops", name: "运维监控", count: 6 },
    { id: "ai-tooling", name: "AI 工具链", count: 4 },
    { id: "lan", name: "内网服务", count: 5 }
  ] satisfies GroupListItem[],
  services: [
    {
      id: "mall-frontend-group",
      icon: "bolt",
      name: "商城前端",
      url: "http://localhost:5173",
      type: "Vite",
      statusText: "在线",
      statusTone: "online",
      source: "lsm-mcp",
      lastSeen: "刚刚",
      managedLabel: "由 MCP 管理",
      actions: ["open", "detail"]
    },
    {
      id: "mall-api-group",
      icon: "api",
      name: "商城 API",
      url: "http://localhost:18081",
      type: "Spring Boot API",
      statusText: "在线",
      statusTone: "online",
      source: "lsm-mcp",
      lastSeen: "30 秒前",
      managedLabel: "由 MCP 管理",
      actions: ["open", "detail"]
    }
  ] satisfies ServiceRow[],
  detailHeader: {
    title: "商城前端",
    subtitle: "MCP 管理： Codex / lsm-mcp"
  },
  detailFields: [
    { label: "服务名称", value: "商城前端" },
    { label: "URL", value: "http://localhost:5173" },
    { label: "服务类型", value: "Vite" },
    { label: "状态", value: "在线", tone: "online" },
    { label: "PID", value: "52314" },
    { label: "项目目录", value: "/Users/loccen/projects/mall-frontend" },
    { label: "启动命令", value: "pnpm dev -- --port 5173" },
    { label: "健康检查", value: "200 OK", tone: "online" }
  ] satisfies GroupDetailField[]
};

export const agentServicesPageData = {
  statusBuckets: [
    { id: "all", name: "全部", count: 8, tone: "neutral" },
    { id: "running", name: "运行中", count: 5, tone: "online" },
    { id: "stopped", name: "已停止", count: 2, tone: "warning" },
    { id: "error", name: "异常", count: 1, tone: "danger" }
  ],
  rows: [
    {
      id: "managed-frontend",
      icon: "bolt",
      name: "商城前端",
      agent: "Codex",
      projectPath: "/Users/loccen/projects/mall-frontend",
      port: "5173",
      pid: "52314",
      statusText: "在线",
      statusTone: "online",
      healthText: "200 OK",
      healthTone: "online",
      lastActivity: "刚刚",
      actions: ["open", "refresh", "stop", "detail"]
    },
    {
      id: "managed-api",
      icon: "api",
      name: "商城 API",
      agent: "Claude",
      projectPath: "/Users/loccen/projects/mall-backend",
      port: "18081",
      pid: "52501",
      statusText: "在线",
      statusTone: "online",
      healthText: "200 OK",
      healthTone: "online",
      lastActivity: "30 秒前",
      actions: ["open", "refresh", "stop", "detail"]
    },
    {
      id: "managed-admin",
      icon: "admin",
      name: "商城后台",
      agent: "Codex",
      projectPath: "/Users/loccen/projects/mall-admin",
      port: "8080",
      pid: "51890",
      statusText: "在线",
      statusTone: "online",
      healthText: "200 OK",
      healthTone: "online",
      lastActivity: "1 分钟前",
      actions: ["open", "refresh", "stop", "detail"]
    },
    {
      id: "managed-pay-mock",
      icon: "pay",
      name: "支付 Mock",
      agent: "Codex",
      projectPath: "/Users/loccen/projects/pay-mock",
      port: "9090",
      pid: "-",
      statusText: "已停止",
      statusTone: "warning",
      healthText: "--",
      healthTone: "neutral",
      lastActivity: "2 天前",
      actions: ["start", "refresh", "detail"]
    },
    {
      id: "managed-old-frontend",
      icon: "react",
      name: "旧前端实例",
      agent: "Claude",
      projectPath: "/Users/loccen/projects/old-frontend",
      port: "5174",
      pid: "41222",
      statusText: "异常",
      statusTone: "danger",
      healthText: "连接失败",
      healthTone: "danger",
      lastActivity: "5 分钟前",
      actions: ["open", "refresh", "stop", "detail"]
    }
  ] satisfies ManagedServiceRow[],
  logLines: [
    "[09:52:08] vite v5.3.2 ready in 320 ms",
    "[09:52:08] Local: http://localhost:5173",
    "[09:52:08] Network: http://192.168.31.10:5173",
    "[09:52:12] compiled client in 145ms",
    "[09:52:15] warning import rules are deprecated"
  ],
  stderrLines: [
    "[09:52:10] warn Some chunks are larger than 500 kB after minification",
    "[09:52:15] error [plugin:vite:import-analysis] Failed to resolve import",
    "[09:52:16] warn Fast refresh fallback to full reload"
  ],
  calls: [
    {
      time: "09:52:31",
      method: "register_service_intent",
      status: "ok",
      tone: "online",
      summary: "请求注册服务：5173"
    },
    {
      time: "09:52:31",
      method: "start_service",
      status: "started",
      tone: "managed",
      summary: "服务已启动 (PID 52314)"
    },
    {
      time: "09:52:31",
      method: "get_service_status",
      status: "already_running",
      tone: "warning",
      summary: "服务已在运行"
    },
    {
      time: "09:51:58",
      method: "start_service",
      status: "port_conflict",
      tone: "danger",
      summary: "端口 5173 已被占用"
    },
    {
      time: "09:51:58",
      method: "stop_service",
      status: "ok",
      tone: "online",
      summary: "服务已停止（旧进程）"
    }
  ] satisfies AgentCallRecord[],
  detailFields: [
    { label: "Agent", value: "Codex" },
    { label: "项目目录", value: "/Users/loccen/projects/mall-frontend" },
    { label: "启动命令", value: "pnpm dev -- --port 5173" },
    { label: "期望端口", value: "5173" },
    { label: "实际端口", value: "5173" },
    { label: "PID", value: "52314" },
    { label: "服务 URL", value: "http://localhost:5173" },
    { label: "日志路径", value: "/Users/loccen/.lsm-logs/mall-frontend.log" },
    { label: "环境变量（仅键）", value: "NODE_ENV, VITE_API_BASE" },
    { label: "健康检查", value: "200 OK", tone: "online" },
    { label: "最近活动时间", value: "2026-05-17 09:52:10 (刚刚)" }
  ] satisfies GroupDetailField[],
  conflictPreview: `{
  "status": "port_conflict",
  "requestedPort": 5173,
  "occupiedBy": "商城前端",
  "sameProject": true,
  "nextActions": [
    "reuse_existing",
    "retry_with_new_port"
  ]
}`
};

export const scanHistoryData = {
  currentStage: "轻量扫描已完成，等待下一次自动刷新",
  history: [
    { id: "scan-001", mode: "轻量扫描", backend: "nmap", startedAt: "09:41:28", duration: "38 秒", status: "已完成" },
    { id: "scan-000", mode: "全端口扫描", backend: "builtin", startedAt: "昨天 21:15", duration: "4 分 12 秒", status: "已完成" },
    { id: "scan-err", mode: "轻量扫描", backend: "nmap", startedAt: "昨天 20:42", duration: "12 秒", status: "失败：网段探测超时" }
  ]
};
