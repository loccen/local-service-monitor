# 首版实现后的补齐与验收计划 Handoff

## 已验证基线

- `main` 当前是干净工作树，可直接继续开发。
- 已实测通过：`npm test`、`npm run build`、`node dist/cli/bin/lsm.js doctor`。
- 已实测通过：`lsm-mcp` 的 `initialize` / `tools/list` 握手。
- 已实测通过：`lsm serve --host 127.0.0.1 --port 4310`，随后 `curl /api/runtime/status`、`/api/agents`、`/api/groups`、`/api/services` 有返回。
- 已实测通过：`node dist/cli/bin/lsm.js scan --mode quick --target 127.0.0.1/32 --ports 4310`。
- 主机页 visual QA 已存在：`src/web/visual-qa/hosts/visual-qa-report.json`，当前 `passed=true`。

## 未完成

- REST 详情和写接口还不完整，前端暂时无法从 mock 切到真实 API。
- `Groups` / `Agent Services` 还没有 visual QA，`Hosts` 页面现有 mask 还可以继续缩小。
- 扫描识别还有误判，`serviceType` 会把当前面板识别成 `spring-boot`。
- 安装发布链的基础 smoke 已补齐：`npm pack`、隔离式全局安装、`lsm doctor`、`lsm serve`、`lsm-mcp initialize/tools/list` 已有仓库内证据；更完整的业务手工验收仍未继续。

## 第一步该做什么

- 先补 REST 详情和写接口，不要先动前端 mock。
- 建议顺序：
  - 在 `src/server/app.ts` 和 `src/server/runtime.ts` 补 `GET /api/hosts/:address`、`PATCH /api/services/:id`、group CRUD/成员写接口、`GET /api/managed-services/:id`、`GET /api/managed-services/:id/logs`。
  - 补完后再把 `src/web/src/mockData.ts` 的主机页、分组页、Agent 服务页逐步替换成真实 API 读取。
  - 只有当真实数据接入稳定后，再跑分组页和 Agent 服务页的 visual QA。

## 先看哪些文件/命令

- `AGENTS.md`
- `.agent-handoff/ACTIVE.md`
- `.agent-handoff/tasks/202605170415-phase1-followups/task.md`
- `.agent-handoff/tasks/202605170415-phase1-followups/evidence/remaining-work-analysis.md`
- `.agent-handoff/tasks/202605170415-phase1-followups/evidence/verification-summary.md`
- `src/server/app.ts`
- `src/server/runtime.ts`
- `src/cli/program.ts`
- `src/web/src/mockData.ts`
- `docs/api-cli-design.md`
- `docs/verification-plan.md`

## 风险

- 如果直接改前端而不先补 API，页面会继续卡在 mock 数据，后面还得回头重接一次。
- `node:sqlite` 的 experimental warning 仍会出现，不要把它误判成新的失败。
- 真实扫描已经可用，但识别规则还不够准，改 `serviceType` 时要用实际服务样本回归。
