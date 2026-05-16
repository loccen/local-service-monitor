# 首版实现后的补齐与验收计划 Handoff

## 已验证基线

- `main` 当前已合入五块主线改动：
  - REST 详情与写接口
  - 前端真实 API 接入
  - `Groups` / `Agent Services` visual QA
  - `Groups` / `Agent Services` 真实页面动作
  - 图标正式 `IconAsset` 链路、扫描误判修复与安装打包验收链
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
  - 分组页页面动作：成员添加 / 移除、图标上传 / 自动图标切回
  - Agent 服务页页面动作：登记表单、`release`、`claim existing service`
  - 服务记录里的自动图标已能回到 `/api/icon-assets/<id>/content`

## 还没做完

- 旧图标清理、去重策略、历史 remote icon 迁入还没做。
- “登记后自动启动再 release” 这种组合链路回归还没单独补。
- `arp` / `dns-sd` 辅助发现、刷新模式和更细粒度取消仍未实现。
- `postinstall` 仍是先写 JSON、运行时再导入 SQLite。

## 下一个 agent 先做什么

- 先补图标资产治理，不要先回到小页面交互。
- 建议顺序：
  - 处理 `icon_assets` 的历史 remote icon 迁入
  - 明确旧图标清理与哈希去重策略
  - 然后再补“登记后自动启动再 release”组合链路回归
- 这些完成后，再转去 `arp`、`dns-sd`、刷新模式和更细粒度取消。

## 先看哪些文件

- `AGENTS.md`
- `.agent-handoff/ACTIVE.md`
- `.agent-handoff/tasks/202605170415-phase1-followups/task.md`
- `.agent-handoff/tasks/202605170415-phase1-followups/evidence/verification-summary.md`
- `.agent-handoff/tasks/202605170415-phase1-followups/evidence/frontend-ui-qa-20260517.md`
- `src/core/icon-assets.ts`
- `src/scanners/scan-service.ts`
- `src/server/runtime.ts`
- `src/server/app.ts`
- `src/web/src/data/api.ts`
- `src/web/src/pages/GroupsPage.tsx`
- `src/web/src/pages/AgentServicesPage.tsx`

## 风险

- 当前 visual QA 已经通过，但 `ui-spec` 的 bbox 与绝对像素阈值已经按 live 数据页校准，不要直接退回旧估算值。
- `node:sqlite` 的 experimental warning 仍会出现，不要把它误判成新的失败。
- 图标链路虽然已进入 `IconAsset`，但资产治理还没做完，不能把这一块说成完全结束。
