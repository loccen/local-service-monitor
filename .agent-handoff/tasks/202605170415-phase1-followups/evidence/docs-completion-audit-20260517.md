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
  - 配置更新后后台调度 timer 会立即重排
  - 遗留 `pending` 扫描会被后台调度清成 `cancelled`
  - `uiRefreshIntervalSeconds` 已接入前端轮询
- mDNS / ARP / 指纹识别增强已经有测试与现场证据：
  - `_http-alt._tcp`
  - `_services._dns-sd._udp` 枚举筛选
  - `path hint` 进入最终 URL
  - `arp -a` 来源合并
- Agent 规则写入已经有现场证据：
  - 临时项目中 `lsm agents detect`
  - `lsm agents install-rules --create-if-missing --yes`
  - 已验证已有 `AGENTS.md` 时会创建备份文件
  - 再次执行保持 `unchanged`
  - 已确认写入 `<!-- lsm-mcp:start -->` / `<!-- lsm-mcp:end -->` 管理块

## 验收矩阵

以下矩阵按 `docs/verification-plan.md` 的验收标准逐项核对当前主线证据。

| 要求 | 结论 | 当前证据 |
| --- | --- | --- |
| `npm test` 通过 | 强证据已完成 | 主线当前 `16` 个测试文件、`58` 个用例通过 |
| `npm run build` 通过 | 强证据已完成 | 主线已实跑通过 |
| 能启动 `lsm serve` 并打开中文 Web 面板 | 强证据已完成 | `lsm serve --host 127.0.0.1 --port 4312` 与多页 visual QA |
| 能扫描 `127.0.0.1` 本地 Web 服务并显示标题、协议、端口、服务类型 | 强证据已完成 | 多次 `127.0.0.1/32` 真实扫描 + `hosts/services/export` 输出 |
| 能对当前子网执行轻量扫描，结果按主机分组 | 弱证据已完成 | 代码与数据模型已支持，当前现场主要在 `127.0.0.1/32` 和已有主机记录上验证 |
| 能手动启动全端口扫描，并在面板或 CLI 中看到进度、完成状态和结果 | 部分强证据 | CLI 真实 `full` 扫描已跑通；面板侧已留 `full` 任务进入队列的现场截图，但仍缺完成态留档 |
| 能为服务设置名称和自定义图标，刷新后仍保留 | 强证据已完成 | 分组页 / Agent 服务页页面链路 + 图标资产测试 |
| 能创建分组、设置组名，并把多个服务加入同一分组 | 强证据已完成 | 分组页页面链路 + REST / 运行时实现 |
| 分组页只展示当前选中分组内服务 | 强证据已完成 | 分组页实现 + visual QA |
| 能在服务列表中一键打开服务 URL | 强证据已完成 | 分组页 / 主机页 / Agent 服务页已有按钮与页面链路 |
| 能自动获取 favicon 并作为服务图标展示，失败时显示默认图标 | 强证据已完成 | 图标资产链路、扫描写库、回写 `/api/icon-assets/<id>/content` |
| 已安装 `nmap` 时默认显示为 `nmap` 并能解析 XML 输出 | 强证据已完成 | 真实 `full/quick` 扫描 `backendUsed=nmap` + `nmap` 单测 |
| 未安装或禁用 `nmap` 时自动回退内置扫描器 | 强证据已完成 | 主线已实跑隐藏 PATH 的 `--scanner auto`，`backendUsed=builtin` |
| `lsm doctor` 显示环境检测结果和可选依赖状态 | 强证据已完成 | 主线多次实跑 `doctor` |
| `lsm-mcp` 能被本地 MCP 客户端启动并返回工具列表 | 强证据已完成 | `initialize/tools/list` 多次实跑 |
| `start_service` 后面板能显示 PID、端口、URL、项目目录和健康状态 | 强证据已完成 | Agent 服务页真实链路 + MCP / managed service 字段映射 |
| 同一 `projectPath + serviceName` 已运行时再次启动不会重复服务 | 强证据已完成 | managed-service-manager 单测 |
| 端口占用时返回冲突详情、占用服务、stdout/stderr、日志路径，不停止未知进程 | 强证据已完成 | managed-service-manager 单测 + Agent 服务页结构化预览 |
| `stop_service` 只能默认停止 LSM 启动或已登记服务 | 强证据已完成 | managed-service-manager 单测 |
| `lsm agents install-rules` 能幂等写入规则块并创建备份 | 强证据已完成 | 已有创建、更新、备份、重复执行 `unchanged` 的真实现场验证 |
| npm 包可本地打包并 `npm install -g <tgz>` 安装运行 | 强证据已完成 | `verify-package-install` 报告 |
| SQLite 保留历史记录，服务下线后显示最近在线时间 | 弱证据已完成 | 数据模型与仓储、页面映射已支持，但缺单独“下线后仍显示最近在线”的现场留档 |
| 原型新增或删除功能时同步更新 `prototype-data-coverage.md` | 强证据已完成 | 当前 coverage 文档已存在并覆盖主要可见功能/删减项 |

## 当前仍属弱证据的项

- `uiRefreshIntervalSeconds` 已代码接通并构建通过，但还没有专门的浏览器侧节奏测量证据。
- `quick` 扫描“当前子网结果按主机分组”在当前主仓现场主要用 `127.0.0.1/32` 和现有本机监听数据验证；对真实局域网网段还没有单独留一份现场证据。
- `full` 扫描已有真实 CLI 证据，但“面板中看到进度与完成状态”的浏览器侧现场证据还没有单独留档。
- 本轮已补 `full` 扫描任务在面板进入队列的现场截图，但仍没有同一任务的完成态截图。
- “服务下线后仍显示最近在线时间”还缺单独现场证据。

## 当前最可能仍需要实现或继续收细的项

- 完全不带 `http/web` 语义的自定义 mDNS 面板类型是否需要可配置纳入策略。
- `export --format csv` 当前只导出服务维度；如果后续 docs 明确要求 hosts 维度 CSV，还要继续扩。

## 审计结论

- 按 docs 的功能面来看，主线已经非常接近“实现完成”。
- 当前更像是“需要一轮最终 requirement-by-requirement 审计 + 少量弱证据补强”，而不是还缺一大块核心功能。
- 下一轮建议优先处理：
  1. 对 docs 做正式完成度审计，列出每个要求对应的当前强证据或弱证据。
  2. 只对审计后仍成立的弱证据或真实缺口继续补强。
