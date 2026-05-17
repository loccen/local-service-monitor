# 剩余工作分析

## 本轮已经推进到的状态

- REST 聚合层：已补 `config`、`hosts/:address`、`services/:id` 编辑与打开、group CRUD/成员接口、managed service 详情/日志/操作接口、`agents/install-rules`。
- 前端：
  - `Hosts`、`Groups`、`Agent Services`、`Scans` 已接真实 API。
  - `Groups` / `Agent Services` / `Scans` 已有通过的 `image2code-skill` visual QA 报告。
  - 扫描页已经具备：
    - 当前任务摘要
    - 队列
    - 最近任务列表
    - 失败原因
    - 主机数 / 服务数
    - 发起轻量扫描 / 全端口扫描 / 取消当前任务按钮接线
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
  - 已补 `dns-sd` 作为 mDNS 辅助来源，当前覆盖 `_http._tcp` / `_https._tcp`
  - 扫描写库时会把 `arp` / `mdns` 的来源合并进主机与服务记录
- 安装打包：
  - `verify-package-install` 和隔离式全局安装 smoke 已稳定
  - 新安装的 `postinstall` 已直接写入 SQLite，安装包目录不再残留旧 `environment-checks.json`

## 还没做完的事

### 1. 图标资产治理还不完整

- 还没有旧图标清理策略
- 还没有更完整的哈希去重与复用策略说明
- 还没有把已有数据库里历史 remote icon URL 全量迁入正式 `IconAsset` 链路

### 2. 扫描链路深化

- 扫描页展示已经到位，但底层扫描链路仍有后续空间
- `dns-sd` 目前已能浏览 `_http._tcp` / `_https._tcp`，并利用 TXT 记录里的 `path` 回填 URL
- 还没扩到更多可能承载 Web 面板的服务类型
- `refresh`、取消粒度和更细的进度反馈仍可继续增强

## 推荐顺序

1. 先补图标资产治理：清理 / 去重 / 历史 remote icon 迁入
2. 再补 `dns-sd` 扩展类型，以及刷新模式 / 更细粒度取消
