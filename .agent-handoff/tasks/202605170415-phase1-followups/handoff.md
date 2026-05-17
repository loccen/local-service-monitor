# 首版实现后的补齐与验收计划 Handoff

## 已验证基线

- `main` 当前已合入六块主线改动：
  - REST 详情与写接口
  - 前端真实 API 接入
  - 扫描页真实 API 接入与 `/api/scans` 聚合接口
  - `Groups` / `Agent Services` visual QA
  - `Scans` visual QA 基线
  - `Groups` / `Agent Services` 真实页面动作
  - 图标正式 `IconAsset` 链路、`arp` / `dns-sd` 辅助发现、扫描误判修复与安装打包验收链
- 已实测通过：
  - `npm test`
  - `npm run typecheck`
  - `npm run build`
  - `node dist/cli/bin/lsm.js doctor`
  - `lsm-mcp` 的 `initialize` / `tools/list`
  - `npm run verify:package-install -- --report .agent-handoff/tasks/202605170415-phase1-followups/evidence/package-install-report.json`
  - `src/web/visual-qa/groups/visual-qa-report.json`
  - `src/web/visual-qa/agent-services/visual-qa-report.json`
  - `src/web/visual-qa/scans/visual-qa-report.json`
- 已实测通过：
  - 扫描页真实链路：
    - `/api/scans` 可返回当前任务、队列和最近任务
    - `ScansPage` 已显示当前任务摘要、队列、最近任务、失败原因和主机 / 服务计数
    - `src/web/visual-qa/scans/visual-qa-report.json` 为 `passed=true`
  - 分组页页面动作：成员添加 / 移除、图标上传 / 自动图标切回
  - Agent 服务页页面动作：登记表单、`release`、`claim existing service`、登记后自动启动再 `release`
  - 服务记录里的自动图标已能回到 `/api/icon-assets/<id>/content`
  - 新安装包目录 `sqlitePresent=true`、`legacyChecksPresent=false`

## 还没做完

- 旧图标清理、去重策略、历史 remote icon 迁入还没做。
- `dns-sd` 还没扩到更多服务类型。
- 刷新模式和更细粒度取消仍未实现。

## 下一个 agent 先做什么

- 先补图标资产治理，不要先回到页面交互。
- 建议顺序：
  - 处理 `icon_assets` 的历史 remote icon 迁入
  - 明确旧图标清理与哈希去重策略
  - 然后再补 `dns-sd` 扩展类型，以及刷新模式 / 更细粒度取消

## 先看哪些文件

- `AGENTS.md`
- `.agent-handoff/ACTIVE.md`
- `.agent-handoff/tasks/202605170415-phase1-followups/task.md`
- `.agent-handoff/tasks/202605170415-phase1-followups/evidence/verification-summary.md`
- `.agent-handoff/tasks/202605170415-phase1-followups/evidence/frontend-ui-qa-20260517.md`
- `src/web/ui-spec/scans.ui-spec.json`
- `src/web/visual-qa/scans/visual-qa-report.json`
- `src/core/icon-assets.ts`
- `src/scanners/mdns-discovery.ts`
- `src/scanners/network.ts`
- `src/scanners/scan-service.ts`
- `src/install/index.ts`
- `src/server/runtime.ts`

## 风险

- 当前 visual QA 已经通过，但 `ui-spec` 的 bbox 与绝对像素阈值已经按 live 数据页校准，不要直接退回旧估算值。
- `node:sqlite` 的 experimental warning 仍会出现，不要把它误判成新的失败。
- 图标链路虽然已进入 `IconAsset`，但资产治理还没做完，不能把这一块说成完全结束。
