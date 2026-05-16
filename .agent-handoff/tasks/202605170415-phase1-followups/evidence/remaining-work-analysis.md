# 剩余工作分析

## 本轮已经推进到的状态

- REST 聚合层：已补 `config`、`hosts/:address`、`services/:id` 编辑与打开、group CRUD/成员接口、managed service 详情/日志/操作接口、`agents/install-rules`。
- 前端：
  - `Hosts`、`Groups`、`Agent Services` 已接真实 API。
  - `Groups` / `Agent Services` 已有通过的 `image2code-skill` visual QA 报告。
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
- 图标链路：
  - 自定义上传已进入 `IconAsset` + 本地文件
  - 自动 favicon 已能回填到 `/api/icon-assets/<id>/content`
  - 扫描新写入的服务图标也会尝试本地缓存
- 运行时：
  - 修复 `useApiResource` 自我 abort 导致页面长期 `loading`
  - 修复受管服务镜像改名会被 refresh 覆盖回旧值，并补回归测试
  - 修复 `claimExistingService` 只给端口时对 `::1` / 本机现有进程的定位问题
- 安装打包：`verify-package-install` 和隔离式全局安装 smoke 已稳定

## 还没做完的事

### 1. 图标资产治理还不完整

- 还没有旧图标清理策略
- 还没有更完整的哈希去重与复用策略说明
- 还没有把已有数据库里历史远程 icon URL 批量迁入正式 `IconAsset` 链路

### 2. 服务管理更深链路

- 还没有围绕“登记后自动启动再 release”的组合链路补页面级回归
- 还没有更完整的已纳入管理服务筛选 / 指引文案优化

### 3. 扫描链路深化

- `arp`、`dns-sd` 辅助发现仍未做
- `refresh`、取消粒度和更细的进度反馈仍可继续增强

### 4. 安装期事实源统一

- `postinstall` 仍是先写 `.data/install/environment-checks.json`，运行时再导入 SQLite
- 如果要把安装期和运行时彻底统一，还需要把安装检测直接写入当前统一数据入口，或明确迁移策略

## 推荐顺序

1. 先补图标资产治理：清理 / 去重 / 历史 remote icon 迁入
2. 再补登记后自动启动再 release 的组合链路回归
3. 之后继续 `arp`、`dns-sd`、刷新模式和更细粒度取消
