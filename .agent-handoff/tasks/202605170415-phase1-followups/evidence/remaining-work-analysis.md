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
    - 自定义图标 URL / 本地图标上传入口
  - Agent 服务页已经具备：
    - 登记表单
    - start / stop / restart / release
    - MCP 调用记录与结构化返回预览
- 运行时：
  - 修复 `useApiResource` 自我 abort 导致页面长期 `loading`
  - 修复受管服务镜像改名会被 refresh 覆盖回旧值，并补回归测试
- 安装打包：`verify-package-install` 和隔离式全局安装 smoke 已稳定

## 还没做完的事

### 1. 图标链路仍不完整

- 分组页已经有图标设置页面交互，但本地图标上传当前直接把 data URL 写进 `Service.iconUrl`
- 还没有走 `IconAsset` + 本地文件落盘 + 哈希去重 + 引用回填这条正式链路
- 自动 favicon 仍然只记录远程地址，没有本地缓存

### 2. Agent 服务管理仍有业务深度缺口

- Agent 服务页虽然已有登记表单，但还没有“未登记扫描服务手动纳入管理”的页面级链路
- “登记后立即启动”“release 后再重新登记”“claim existing service”这类更完整的页面级手工回归还没补齐

### 3. 扫描链路深化

- `arp`、`dns-sd` 辅助发现仍未做
- `refresh`、取消粒度和更细的进度反馈仍可继续增强

### 4. 安装期事实源统一

- `postinstall` 仍是先写 `.data/install/environment-checks.json`，运行时再导入 SQLite
- 如果要把安装期和运行时彻底统一，还需要把安装检测直接写入当前统一数据入口，或明确迁移策略

## 推荐顺序

1. 先把图标正式链路补成 `IconAsset` + 本地文件落盘，而不是继续停在 data URL
2. 再补“未登记扫描服务手动纳入管理”与 `claim existing service` 的页面级链路
3. 之后继续 `arp`、`dns-sd`、刷新模式和更细粒度取消
