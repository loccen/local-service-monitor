# 剩余工作分析

## 本轮已经推进到的状态

- REST 聚合层：已补 `config`、`hosts/:address`、`services/:id` 编辑与打开、group CRUD/成员接口、managed service 详情/日志/操作接口、`agents/install-rules`。
- 前端：
  - `Hosts`、`Groups`、`Agent Services`、`Scans`、`Settings` 已接真实 API。
  - `Groups` / `Agent Services` / `Scans` / `Settings` 已有通过的 `image2code-skill` visual QA 报告。
  - 扫描页已经具备：
    - 当前任务摘要
    - 队列
    - 最近任务列表
    - 失败原因
    - 主机数 / 服务数
    - 发起轻量扫描 / 刷新扫描 / 全端口扫描 / 取消当前任务按钮接线
    - 队列级取消按钮
  - 设置页已经具备：
    - 顶栏“配置”入口
    - 当前后端展示
    - `nmap` 可用性 / 版本 / 检测时间展示
    - 重新检测按钮
    - 配置表单保存
  - 分组页已经具备：
    - 分组改名
    - 服务改名
    - 成员添加 / 移除
    - managed service 启停
    - 自定义图标 URL / 本地图标上传
    - 自动 favicon 切回
  - Agent 服务页已经具备：
    - 登记表单
    - start / stop / restart / release
    - claim existing service
    - MCP 调用记录与结构化返回预览
    - 登记后自动启动再 `release` 组合回归
- 图标链路：
  - 自定义上传已进入 `IconAsset` + 本地文件
  - 自动 favicon 已能回填到 `/api/icon-assets/<id>/content`
  - 扫描新写入的服务图标也会尝试本地缓存
  - `buildRuntimeStatus` / 顶栏状态读取已能顺带触发图标 reconcile，且单个历史 icon 拉取失败不会拖垮整体
- 扫描发现：
  - 已补 `arp -a` 解析和按目标 CIDR 过滤
  - 已补 `dns-sd` 作为 mDNS 辅助来源，当前覆盖 `_http._tcp` / `_https._tcp` / `_http-alt._tcp` / `_webdav._tcp` / `_webdavs._tcp`
  - 已补 `_services._dns-sd._udp` 枚举，并用保守规则筛入明显偏 Web 的 TCP service type
  - 扫描写库时会把 `arp` / `mdns` 的来源合并进主机与服务记录
- 安装打包：
  - `verify-package-install` 和隔离式全局安装 smoke 已稳定
  - 新安装的 `postinstall` 已直接写入 SQLite，安装包目录不再残留旧 `environment-checks.json`
- CLI：
  - 已补 `lsm hosts`
  - 已补 `lsm services`
  - 已补 `lsm export --format json`
  - 已补 `lsm export --format csv`
- 调度与轮询：
  - `lsm serve` 已补后台扫描调度，按 `quickScanIntervalSeconds` 触发 `quick` / `refresh`
  - Web UI 轮询已接入 `uiRefreshIntervalSeconds`
  - 配置更新后，后台调度 timer 会立即重排
  - 没有对应活跃任务的遗留 `pending` 会被清成 `cancelled`
- 状态回写：
  - `refresh` 未再探测到的发现服务会回写成 `offline`
  - 最近在线时间会保留上一次在线的 `lastSeen`
- 安装提示：
  - `postinstall` 在交互 TTY 下检测不到 `nmap` 时会提示是否安装
  - 用户拒绝后不会阻断执行，并会把 `installDecision=declined` 写入 SQLite

## 还没做完的事

### 1. 完成度审计仍未做

- 目前大部分 docs 功能点都已经有实现或验证，但还没跑过一轮按 docs 的最终完成度审计
- 仍需要系统核对哪些是“已实现且已验证”，哪些只是“已实现但证据偏弱”

### 2. 可能剩余的功能缺口

- `dns-sd` 当前已经扩到 `_http-alt._tcp` 和 `_services._dns-sd._udp` 枚举，但完全不带 `http/web` 语义的自定义面板类型仍不会自动纳入
- `export --format csv` 当前只做服务维度导出；如果 docs 后续坚持 hosts 维度 CSV，还需要再扩
- `full` 扫描面板侧当前只有进入队列 / 待执行截图，仍缺完成态留档
- `uiRefreshIntervalSeconds` 这轮只做了代码接通和构建验证，没有单独做浏览器侧轮询节奏测量

## 推荐顺序

1. 先按 docs 做最终完成度审计
2. 再针对审计后仍成立的真实缺口继续实现
