# docs 完成度审计（2026-05-17）

## 审计范围

- `docs/implementation-plan.md`
- `docs/data-model.md`
- `docs/scanning-design.md`
- `docs/agent-mcp-design.md`
- `docs/api-cli-design.md`
- `docs/web-ui-design.md`
- `docs/npm-installation.md`
- `docs/verification-plan.md`
- `docs/prototype-data-coverage.md`

## 已有强证据的项

- Web UI 主线页面已经齐全：
  - `Hosts`、`Groups`、`Agent Services`、`Scans`、`Settings`
  - 已有 `image2code-skill` visual QA 报告：
    - `src/web/visual-qa/hosts/visual-qa-report.json`
    - `src/web/visual-qa/groups/visual-qa-report.json`
    - `src/web/visual-qa/agent-services/visual-qa-report.json`
    - `src/web/visual-qa/scans/visual-qa-report.json`
    - `src/web/visual-qa/settings/visual-qa-report.json`
- REST / CLI / MCP 主线已经齐全：
  - `GET/PATCH /api/config`
  - `GET /api/hosts`、`GET /api/hosts/:address`
  - `GET /api/services`、`PATCH /api/services/:id`
  - `GET /api/groups`、group CRUD / 成员接口
  - `GET /api/managed-services`、详情 / logs / start / stop / restart / claim / release
  - `GET /api/mcp-calls`
  - `GET /api/agents`、`POST /api/agents/install-rules`
  - `POST /api/scans`、`GET /api/scans`、`GET /api/scans/:id`、`POST /api/scans/:id/cancel`
  - `lsm hosts`、`lsm services`、`lsm export --format json/csv`
  - `lsm-mcp initialize/tools/list`
- 安装与图标链路已经有现场证据：
  - 安装后的 `lsm serve` 启动即可把历史 remote icon 回写成 `/api/icon-assets/<id>/content`
  - `lsm serve` 已按 `quickScanIntervalSeconds` 触发后台扫描调度
  - `uiRefreshIntervalSeconds` 已接入前端轮询
- mDNS / ARP / 指纹识别增强已经有测试与现场证据：
  - `_http-alt._tcp`
  - `_services._dns-sd._udp` 枚举筛选
  - `path hint` 进入最终 URL
  - `arp -a` 来源合并
- Agent 规则写入已经有现场证据：
  - 临时项目中 `lsm agents detect`
  - `lsm agents install-rules --create-if-missing --yes`
  - 再次执行保持 `unchanged`
  - 已确认写入 `<!-- lsm-mcp:start -->` / `<!-- lsm-mcp:end -->` 管理块

## 当前仍属弱证据的项

- `uiRefreshIntervalSeconds` 已代码接通并构建通过，但还没有专门的浏览器侧节奏测量证据。
- `quick` 扫描“当前子网结果按主机分组”在当前主仓现场主要用 `127.0.0.1/32` 和现有本机监听数据验证；对真实局域网网段还没有单独留一份现场证据。
- `full` 扫描已有真实 CLI 证据，但“面板中看到进度与完成状态”的浏览器侧现场证据还没有单独留档。

## 当前最可能仍需要实现或继续收细的项

- 完全不带 `http/web` 语义的自定义 mDNS 面板类型是否需要可配置纳入策略。
- `export --format csv` 当前只导出服务维度；如果后续 docs 明确要求 hosts 维度 CSV，还要继续扩。

## 审计结论

- 按 docs 的功能面来看，主线已经非常接近“实现完成”。
- 当前更像是“需要一轮最终 requirement-by-requirement 审计 + 少量弱证据补强”，而不是还缺一大块核心功能。
- 下一轮建议优先处理：
  1. 对 docs 做正式完成度审计，列出每个要求对应的当前强证据或弱证据。
  2. 只对审计后仍成立的弱证据或真实缺口继续补强。
