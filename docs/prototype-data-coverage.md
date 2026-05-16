# 原型与数据模型覆盖核对

## 目标

核对三张原型图中的可见功能是否能被当前数据模型、REST API 或运行时派生数据支持。能从已有字段派生的不新增字段；需要持久化或跨接口共享的补入数据模型；首版没必要的功能从原型中删除。

## 处理结果

- 已补模型：配置、环境检测、主机元信息、本机进程摘要、扫描后端、健康检查、MCP 调用记录。
- 已删原型功能：顶部通知铃铛、主题切换、账号菜单；这些不是当前产品目标，首版没有对应数据模型。
- 保留原型功能：主机 OS/厂商信息、进程摘要、健康检查、MCP 调用记录。它们对本地服务诊断有价值，已补可选字段。

## 通用顶部栏

| 原型信息 | 数据来源 | 状态 |
| --- | --- | --- |
| 当前子网 | `AppConfig.activeCidr` | 已补 |
| 扫描后端 `nmap` | `ScanRun.scannerBackend` + `EnvironmentCheck` | 已补 |
| 最近扫描时间 | 最近一条 `ScanRun.finishedAt` | 已覆盖 |
| 轻量扫描 / 全端口扫描按钮 | `POST /api/scans` | 已覆盖 |
| 配置入口 | `GET/PATCH /api/config` | 已覆盖 |
| 通知、主题、账号菜单 | 无首版需求 | 已从原型删除 |

## 分组页

| 原型信息 | 数据来源 | 状态 |
| --- | --- | --- |
| 分组列表与数量 | `ServiceGroup`、`ServiceGroupMember`，数量运行时聚合 | 已覆盖 |
| 分组描述 | `ServiceGroup.description` | 已覆盖 |
| 只显示当前分组内服务 | `ServiceGroupMember` 过滤 | 已覆盖 |
| 服务名称 | `Service.displayName` | 已覆盖 |
| 地址、类型、状态、最近在线 | `Service.url`、`serviceType`、`lastStatus`、`lastSeen` | 已覆盖 |
| favicon / 自定义图标 | `IconAsset`、`Service.iconUrl`、`iconSource` | 已覆盖 |
| 由 MCP 管理标记 | `Service.managedBy` + `ManagedService.serviceId` | 已覆盖 |
| PID、项目目录、启动命令 | `ManagedService.pid`、`projectPath`、`command` | 已覆盖 |
| 健康检查 `200 OK` | `ManagedService.healthStatusCode`、`healthStatus` | 已补 |
| 打开、重启、停止 | REST API 操作，不需要额外模型 | 已覆盖 |

## 主机页

| 原型信息 | 数据来源 | 状态 |
| --- | --- | --- |
| 主机列表、在线状态 | `Host.address`、`hostname`、`lastStatus` | 已补 |
| 主机别名 | `Host.aliases` | 已补 |
| 发现来源 | `Host.sources` | 已覆盖 |
| OS / 版本 | `Host.osName`、`osVersion` | 已补，可为空 |
| 厂商 | `Host.vendor` | 已补，可为空 |
| 开放端口 | 按 `Service.hostAddress` 聚合端口 | 已覆盖 |
| 进程摘要 | `Service.processName`、`processId`、`processStartedAt` | 已补 |
| 服务来源列 | `Service.sources` | 已补 |
| 本机绑定地址 | `Service.bindAddress` | 已补 |

## Agent 服务页

| 原型信息 | 数据来源 | 状态 |
| --- | --- | --- |
| 服务名称 | `ManagedService.displayName` 或 `serviceName` | 已补 |
| Agent | `ManagedService.agentName` | 已补 |
| 项目目录、命令、端口、PID | `ManagedService` | 已覆盖 |
| 运行状态 | `ManagedService.status` | 已覆盖 |
| 健康检查 | `healthStatus`、`healthStatusCode`、`lastHealthCheckAt` | 已补 |
| 最近活动 | `lastActivityAt`、`lastStatusChangedAt` | 已补 |
| stdout/stderr 摘要 | `stdoutTail`、`stderrTail`、`logPath` | 已覆盖 |
| 环境变量键名 | `envKeys` | 已覆盖 |
| MCP 调用记录 | `McpCallRecord` | 已补 |
| `port_conflict` 返回预览 | `McpCallRecord.responseJson` | 已补 |
| 解除管理 | `POST /api/managed-services/:id/release` | 已覆盖 |

## 扫描任务状态

| 原型信息 | 数据来源 | 状态 |
| --- | --- | --- |
| 任务类型、状态、开始时间 | `ScanRun.mode`、`status`、`startedAt` | 已覆盖 |
| 扫描后端 | `ScanRun.scannerBackend` | 已补 |
| 当前阶段 | `ScanRun.currentPhase` | 已补 |
| 主机数、服务数、失败数 | `ScanRun.counts` | 已覆盖 |
| 失败原因 | `ScanRun.errorMessage` | 已补 |
| 取消扫描 | `cancelRequestedAt` + `POST /api/scans/:id/cancel` | 已补 |

## 删减项

首版删除以下原型功能：

- 顶部通知铃铛。
- 暗色模式按钮。
- 用户头像或账号菜单。
- 日志区“清空日志”这类会修改原始日志的操作。

这些功能与当前本机服务发现、分组整理、MCP 服务管理的主线无关。后续如果需要，可以先补用户偏好、通知事件和日志管理策略，再进入 UI。
