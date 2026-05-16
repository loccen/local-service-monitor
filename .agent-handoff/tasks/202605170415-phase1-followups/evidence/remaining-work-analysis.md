# 剩余工作分析

## 已实现的基线

- 数据层：`src/db/` 已有 SQLite schema、迁移、仓储和统一配置入口。
- 扫描：`src/scanners/` 已有 `BuiltinScanner`、`NmapScanner`、HTTP/HTTPS 探测、`lsm scan`、结果写库。
- MCP：`src/mcp/` 已有 `lsm-mcp` stdio JSON-RPC、受管服务管理、agent 规则检测与写入基础。
- 聚合层：`src/server/` 与 `src/cli/` 已把首批 REST API 和 CLI 命令接到统一运行时。
- 前端：`src/web/` 已有主机页、分组页、Agent 服务页静态页面，`src/web/ui-spec/` 有三页结构化规格，`src/web/visual-qa/hosts/` 有主机页视觉验收。

## 还没做完的事

### 1. REST 详情和写接口

这是下一阶段最应该先做的一组，因为它直接决定前端能不能摆脱 mock 数据。

- `GET /api/hosts/:address`
- `PATCH /api/services/:id`
- `POST /api/services/:id/open`
- `POST /api/groups`
- `PATCH /api/groups/:id`
- `DELETE /api/groups/:id`
- `POST /api/groups/:id/services`
- `DELETE /api/groups/:id/services/:serviceId`
- `GET /api/managed-services/:id`
- `GET /api/managed-services/:id/logs`
- `POST /api/managed-services`
- `POST /api/managed-services/:id/start`
- `POST /api/managed-services/:id/stop`
- `POST /api/managed-services/:id/restart`
- `POST /api/managed-services/:id/claim`
- `POST /api/managed-services/:id/release`
- `GET /api/config`
- `PATCH /api/config`

### 2. 前端真实数据接入

当前三页主要读 `src/web/src/mockData.ts`。下一阶段应先把读接口接上，再补编辑动作。

- 主机页：主机摘要、服务列表、主机详情改为真实 API。
- 分组页：分组列表、组内服务、服务详情、分组编辑改为真实 API。
- Agent 服务页：受管服务表、详情、日志摘要、MCP 调用记录改为真实 API。
- 所有页面补加载态、空态、失败态。

### 3. 视觉验收补齐

- `Groups` 页面还没有 visual QA。
- `Agent Services` 页面还没有 visual QA。
- `Hosts` 页面当前 `passed=true`，但还用了部分 mask，后续可以继续缩小。

### 4. 扫描与识别精度

- 现有 `serviceType` 规则会把本项目面板误判成 `spring-boot`。
- 还没有 `arp`、`dns-sd`、favicon 文件落盘、刷新模式强化。
- 扫描取消是阶段级，不是底层阻塞调用级。

### 5. 安装与发布体验

- `postinstall` 仍是“写 JSON，再由运行时导入 SQLite”，没有做到单一事实源。
- 还没有跑 `npm pack`、`npm install -g <tgz>`、全局命令验证。
- `docs/verification-plan.md` 中的本机安装、打包和更完整手工验收还没做。

## 推荐顺序

1. REST 详情和写接口。
2. 前端真实数据接入。
3. `Groups` / `Agent Services` visual QA。
4. 扫描识别精度与 favicon 落盘。
5. 安装打包与完整手工验收。
