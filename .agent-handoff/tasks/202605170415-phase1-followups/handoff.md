# 首版实现后的补齐与验收计划 Handoff

## 已验证基线

- `main` 当前已合入多块主线改动：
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
  - `src/web/visual-qa/settings/visual-qa-report.json`
- 已实测通过：
  - 服务启动链路：
    - `lsm serve` 启动成功后会后台执行一次图标治理 / 轻量检测
    - 安装后的 `lsm serve` 启动即可把历史 remote icon 回写成 `/api/icon-assets/<id>/content`
    - 已验证该内容接口可直接读到已落库图标文件
  - mDNS 扩展链路：
    - `_services._dns-sd._udp` 枚举出的 `_http-alt._tcp` 会进入最终扫描结果
    - 非 Web 类型如 `_workstation._tcp` 会被保守排除
    - 枚举得到的 `path hint` 会继续进入最终 URL
  - 扫描页真实链路：
    - `/api/scans` 可返回当前任务、队列和最近任务
    - `ScansPage` 已显示当前任务摘要、队列、最近任务、失败原因和主机 / 服务计数
    - `ScansPage` 已提供刷新扫描入口和队列级取消按钮
    - `src/web/visual-qa/scans/visual-qa-report.json` 为 `passed=true`
  - 设置页真实链路：
    - 顶栏“配置”按钮已进入 `/settings`
    - 设置页已展示当前后端、`nmap` 可用性 / 版本 / 检测时间、重新检测按钮和可保存的扫描配置
    - `src/web/visual-qa/settings/visual-qa-report.json` 为 `passed=true`
  - CLI 导出链路：
    - `lsm hosts`、`lsm services` 可输出当前发现结果 JSON
    - `lsm export --format json` 可同时导出 hosts 与 services
    - `lsm export --format csv` 可导出服务维度 CSV
  - 配置生效链路：
    - `lsm serve` 已按 `quickScanIntervalSeconds` 触发后台扫描调度
    - 已验证后台调度会在已有 `running` 扫描时跳过，不会继续堆积任务
    - 已验证配置更新后会触发后台调度 timer 立即重排
    - 已验证没有对应活跃任务的遗留 `pending` 记录会先被清成 `cancelled`
    - Web 轮询已经改成读取 `uiRefreshIntervalSeconds`，不再统一写死 30 秒
  - 安装提示链路：
    - `postinstall` 在交互 TTY 下检测不到 `nmap` 时，会提示是否安装
    - 用户拒绝后不会阻断执行，并会把 `installDecision=declined` 写入 SQLite
  - Agent 服务页刷新控制：
    - “自动轮询”已从禁用占位改成纯前端可切换状态
  - 服务掉线链路：
    - `refresh` 未再探测到的发现服务会回写成 `offline`
    - 最近在线时间会保留上一次在线的 `lastSeen`
  - 当前子网 quick 扫描：
    - 已实跑 `192.168.31.0/24` 的 `quick` 扫描
    - `lsm hosts` 已能输出按主机聚合的结果
  - 分组页页面动作：成员添加 / 移除、图标上传 / 自动图标切回
  - Agent 服务页页面动作：登记表单、`release`、`claim existing service`、登记后自动启动再 `release`
  - 服务记录里的自动图标已能回到 `/api/icon-assets/<id>/content`
  - 新安装包目录 `sqlitePresent=true`、`legacyChecksPresent=false`

## 还没做完

- 还没做一轮按 docs 的最终完成度审计结论输出。
- `full` 扫描面板侧当前只有进入队列 / 待执行截图，还缺完成态留档。
- `uiRefreshIntervalSeconds` 当前只有代码接通与构建验证，还缺浏览器侧节奏测量。
- 完全不带 `http/web` 语义的自定义 mDNS 面板类型当前仍不会自动纳入。

## 下一个 agent 先做什么

- 不要回到已经完成的图标治理、设置页、CLI 导出和基础扫描控制，先做 docs 完成度审计。
- 建议顺序：
  - 先按 docs 做最终完成度审计，优先补强仍属弱证据的项
  - 再优先评估完全自定义的 mDNS 面板类型是否需要可配置纳入策略

## 先看哪些文件

- `AGENTS.md`
- `.agent-handoff/ACTIVE.md`
- `.agent-handoff/tasks/202605170415-phase1-followups/task.md`
- `.agent-handoff/tasks/202605170415-phase1-followups/evidence/verification-summary.md`
- `.agent-handoff/tasks/202605170415-phase1-followups/evidence/frontend-ui-qa-20260517.md`
- `src/web/ui-spec/scans.ui-spec.json`
- `src/web/ui-spec/settings.ui-spec.json`
- `src/web/visual-qa/scans/visual-qa-report.json`
- `src/web/src/App.tsx`
- `src/web/src/pages/ScansPage.tsx`
- `src/web/src/pages/SettingsPage.tsx`
- `src/cli/program.ts`
- `src/core/icon-assets.ts`
- `src/scanners/mdns-discovery.ts`
- `src/scanners/network.ts`
- `src/scanners/scan-service.ts`
- `src/install/index.ts`
- `src/server/runtime.ts`

## 风险

- 当前 visual QA 已经通过，但 `ui-spec` 的 bbox 与绝对像素阈值已经按 live 数据页校准，不要直接退回旧估算值。
- `node:sqlite` 的 experimental warning 仍会出现，不要把它误判成新的失败。
- 服务启动 warmup 和用户首次访问 `/api/runtime/status` 仍可能并发各跑一次治理；当前实现是幂等的，但后续如果继续改图标链路，要保留这个前提。
- 当前 mDNS 筛选策略是刻意保守的；如果后续要纳入更多自定义 service type，要明确避免把明显非 Web 的广播类型扫进来。
- `export --format csv` 当前只做服务维度导出；如果后续文档明确 hosts 维度 CSV 或筛选参数，再继续扩。
- `uiRefreshIntervalSeconds` 现在已经接进前端轮询，但这轮只做了代码级接通和构建验证，没有单独量化一轮“1 秒轮询”的浏览器侧时间测量。
