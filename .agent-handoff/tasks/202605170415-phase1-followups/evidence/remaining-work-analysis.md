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

## 还没做完的事

### 1. 扫描链路深化

- 扫描页展示已经到位，但底层扫描链路仍有后续空间
- 配置刚改完时，后台调度不会立刻重排已挂起 timer
- 长期残留 `pending` 记录时，还没有僵尸任务清理策略
- `dns-sd` 当前已经扩到 `_http-alt._tcp` 和 `_services._dns-sd._udp` 枚举，但完全不带 `http/web` 语义的自定义面板类型仍不会自动纳入
- `refresh`、取消粒度和更细的进度反馈仍可继续增强

## 推荐顺序

1. 先补扫描链路更深的刷新模式 / 更细粒度取消
   先处理 timer 立即重排和僵尸 pending 清理
2. 再评估是否需要为完全自定义的 mDNS 面板类型补可配置纳入策略
