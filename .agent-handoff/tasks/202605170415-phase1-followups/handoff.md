# 首版实现后的补齐与验收计划 Handoff

## 已验证基线

- `main` 当前已合入三批核心改动：
  - REST 详情与写接口
  - 前端真实 API 接入
  - 扫描误判修复
  - npm 打包安装验收链
- 已实测通过：
  - `npm test`
  - `npm run typecheck`
  - `npm run build`
  - `node dist/cli/bin/lsm.js doctor`
  - `lsm-mcp` 的 `initialize` / `tools/list`
  - `npm run verify:package-install -- --report .agent-handoff/tasks/202605170415-phase1-followups/evidence/package-install-report.json`
- 已实测通过：
  - `lsm serve --host 127.0.0.1 --port 4311`
  - `curl /api/config`
  - `POST /api/groups`
  - `GET /api/groups`
- 已实测通过：
  - `tests/integration/service-detection-regression.test.ts`
  - 半真实 `createServerApp + probeServiceEndpoint`，本项目面板识别为 `unknown-web-service`

## 还没做完

- `Groups` / `Agent Services` 还没有 visual QA。
- 还没有围绕前端真实交互跑完整手工业务验收。
- favicon 仍只记录远程地址，没有本地缓存。
- `arp` / `dns-sd` 辅助发现、刷新模式和更细粒度取消仍未实现。
- `postinstall` 仍是先写 JSON、运行时再导入 SQLite。

## 下一个 agent 先做什么

- 先跑 `Groups` / `Agent Services` visual QA，不要先扩新功能。
- 建议顺序：
  - 启动当前 `main` 的服务端与前端。
  - 对两页做 visual QA，产物放进 `src/web/visual-qa/`。
  - 结合真实 API 数据修正页面细节。
  - 然后再补一轮服务编辑、分组编辑、managed service 操作的手工业务验收。
- 如果 visual QA 或真实交互里暴露出新接口缺口，再回头补 API；当前文档里点名的核心接口已经在主线。

## 先看哪些文件

- `AGENTS.md`
- `.agent-handoff/ACTIVE.md`
- `.agent-handoff/tasks/202605170415-phase1-followups/task.md`
- `.agent-handoff/tasks/202605170415-phase1-followups/evidence/verification-summary.md`
- `.agent-handoff/tasks/202605170415-phase1-followups/evidence/merged-progress-verification-20260517.md`
- `.agent-handoff/tasks/202605170415-phase1-followups/evidence/package-install-verification.md`
- `.agent-handoff/tasks/202605170415-phase1-followups/evidence/service-detection-precision-20260517.md`
- `src/server/app.ts`
- `src/server/runtime.ts`
- `src/web/src/data/`
- `src/web/ui-spec/`

## 风险

- 不要把“已接真实 API”误解成“页面链路已全部人工验过”；这两件事不是一回事。
- `node:sqlite` 的 experimental warning 仍会出现，不要把它误判成新的失败。
- 当前半真实探测已经不再误判成 `spring-boot`，但 favicon 本地缓存还没做，图标相关事实源仍不完整。
