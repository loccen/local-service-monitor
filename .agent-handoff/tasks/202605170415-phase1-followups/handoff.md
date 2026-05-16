# 首版实现后的补齐与验收计划 Handoff

## 已验证基线

- `main` 当前已合入五块主线改动：
  - REST 详情与写接口
  - 前端真实 API 接入
  - `Groups` / `Agent Services` visual QA
  - `Groups` / `Agent Services` 真实页面动作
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
  - 分组页页面动作：成员添加 / 移除、自定义图标 URL 设置
  - Agent 服务页页面动作：登记表单、`release`
  - 受管服务改名会同步反映到 Agent 服务页，不再被下一次 refresh 覆盖回旧值

## 还没做完

- 本地图标上传当前还是 data URL 直存，没有 `IconAsset` + 本地文件落盘。
- Agent 服务页还没有“未登记扫描服务手动纳入管理”的页面级链路。
- `arp` / `dns-sd` 辅助发现、刷新模式和更细粒度取消仍未实现。
- `postinstall` 仍是先写 JSON、运行时再导入 SQLite。

## 下一个 agent 先做什么

- 先补图标正式链路，不要先继续扩 UI 小交互。
- 建议顺序：
  - 让本地图标上传走 `IconAsset` + 本地文件落盘，而不是只写 `data:` URL
  - 同时处理自动 favicon 的本地缓存与引用回填
  - 然后再补“未登记扫描服务手动纳入管理”与 `claim existing service`
- 这些完成后，再转去 `arp`、`dns-sd`、刷新模式和更细粒度取消。

## 先看哪些文件

- `AGENTS.md`
- `.agent-handoff/ACTIVE.md`
- `.agent-handoff/tasks/202605170415-phase1-followups/task.md`
- `.agent-handoff/tasks/202605170415-phase1-followups/evidence/verification-summary.md`
- `.agent-handoff/tasks/202605170415-phase1-followups/evidence/frontend-ui-qa-20260517.md`
- `src/server/runtime.ts`
- `src/web/src/data/api.ts`
- `src/web/src/pages/GroupsPage.tsx`
- `src/web/src/pages/AgentServicesPage.tsx`
- `src/web/ui-spec/groups.ui-spec.json`
- `src/web/ui-spec/agent-services.ui-spec.json`

## 风险

- 当前 visual QA 已经通过，但 `ui-spec` 的 bbox 与绝对像素阈值已经按 live 数据页重新校准，不要直接退回早期估算值。
- `node:sqlite` 的 experimental warning 仍会出现，不要把它误判成新的失败。
- 页面交互已经明显前进，但“图标正式落盘”“手动纳入管理”“扫描深化”还没做，不能把整个 docs 目标说成已经完成。
