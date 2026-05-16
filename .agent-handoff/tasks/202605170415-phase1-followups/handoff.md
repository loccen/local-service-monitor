# 首版实现后的补齐与验收计划 Handoff

## 已验证基线

- `main` 当前已合入四块主线改动：
  - REST 详情与写接口
  - 前端真实 API 接入
  - `Groups` / `Agent Services` visual QA 与真实页面动作
  - 扫描误判修复与安装打包验收链
- 已实测通过：
  - `npm test`
  - `npm run typecheck`
  - `npm run build`
  - `node dist/cli/bin/lsm.js doctor`
  - `lsm-mcp` 的 `initialize` / `tools/list`
  - `npm run verify:package-install -- --report .agent-handoff/tasks/202605170415-phase1-followups/evidence/package-install-report.json`
- 已实测通过：
  - `src/web/visual-qa/groups/visual-qa-report.json`
  - `src/web/visual-qa/agent-services/visual-qa-report.json`
  - 分组页页面动作：服务改名、停止、重新启动
  - 受管服务改名会同步反映到 Agent 服务页，不再被下一次 refresh 覆盖回旧值

## 还没做完

- Agent 服务页“注册服务”入口仍是占位。
- `release` 动作已经接通，但还没有单独做 UI 级手工回归。
- 分组成员增删与图标设置还没有完整页面交互。
- favicon 仍只记录远程地址，没有本地缓存。
- `arp` / `dns-sd` 辅助发现、刷新模式和更细粒度取消仍未实现。
- `postinstall` 仍是先写 JSON、运行时再导入 SQLite。

## 下一个 agent 先做什么

- 先补 Agent 服务页“注册服务”入口，不要先跳去扫描链路。
- 建议顺序：
  - 在 `src/web/src/pages/AgentServicesPage.tsx` 补完整登记表单和提交链路。
  - 对 `release` 单独补一次 UI 级手工回归。
  - 再回到 `Groups` 页补成员增删和图标设置交互。
- 只有当这些页面动作完成后，再转去 favicon 本地缓存和扫描深化。

## 先看哪些文件

- `AGENTS.md`
- `.agent-handoff/ACTIVE.md`
- `.agent-handoff/tasks/202605170415-phase1-followups/task.md`
- `.agent-handoff/tasks/202605170415-phase1-followups/evidence/verification-summary.md`
- `.agent-handoff/tasks/202605170415-phase1-followups/evidence/frontend-ui-qa-20260517.md`
- `src/web/src/data/api.ts`
- `src/web/src/data/useApiResource.ts`
- `src/web/src/pages/GroupsPage.tsx`
- `src/web/src/pages/AgentServicesPage.tsx`
- `src/web/ui-spec/groups.ui-spec.json`
- `src/web/ui-spec/agent-services.ui-spec.json`

## 风险

- 当前 visual QA 已经通过，但这依赖 live 数据页专用的 `ui-spec` bbox 与绝对像素阈值，不要无说明地改回旧估算值。
- `node:sqlite` 的 experimental warning 仍会出现，不要把它误判成新的失败。
- 页面动作已经接上，但“注册服务”“图标设置”“成员增删”还没补完，不能把当前状态说成前端目标已经全部实现。
