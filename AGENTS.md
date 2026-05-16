# local-service-monitor

## 项目定位

- 本仓库实现一个本机与局域网 Web 服务发现工具，交付物包含 `lsm`、`lsm-mcp` 和中文 Web 面板。
- 默认语言是中文。代码注释、文档、提交信息都用中文。

## 当前状态

- `main` 已有第一批实现：SQLite 数据层、扫描核心、MCP/受管服务、首批 REST/CLI、三页静态前端原型。
- 前端目前仍以 mock 数据为主。主机页做过 visual QA，分组页和 Agent 服务页还没有自动视觉验收产物。
- `node:sqlite` 现在会打印 experimental warning，不要把它当成失败。
- 当前 `serviceType` 规则会把本项目面板误判成 `spring-boot`。后续改识别规则时，要用真实样本回归。

## 事实源

- 产品目标和阶段安排：`docs/implementation-plan.md`
- 领域设计：`docs/data-model.md`、`docs/scanning-design.md`、`docs/agent-mcp-design.md`、`docs/api-cli-design.md`、`docs/web-ui-design.md`、`docs/verification-plan.md`
- 原型与视觉验收：`docs/assets/`、`src/web/ui-spec/`、`src/web/visual-qa/`
- 当前代码与测试：`src/`、`tests/`
- 跨会话接续：`.agent-handoff/`

## 工作规则

- 改前端页面结构、视觉或节点契约时，继续使用 `image2code-skill`，并同步维护 `src/web/ui-spec/`。如果页面实际跑过 visual QA，把报告留在 `src/web/visual-qa/`。
- 改 handoff、阶段状态或主要事实源后，更新 `.agent-handoff/`，并运行 `python3 /Users/loccen/.codex/skills/agent-handoff/scripts/render_active_index.py --repo-root .` 与 `python3 /Users/loccen/.codex/skills/agent-handoff/scripts/validate_handoff.py --repo-root .`。
- 不要把文档里的目标直接当成已经实现。每次都要区分“文档要求”“当前代码已有”“当前仍缺”。
- 改扫描链路时，除测试外，至少补一次真实命令验证，例如 `node dist/cli/bin/lsm.js scan --mode quick --target 127.0.0.1/32 --ports <port>`。
- 改 CLI、server 或 MCP 入口时，至少验证 `npm run build`、`node dist/cli/bin/lsm.js doctor`，以及 `lsm-mcp` 的 `initialize` / `tools/list`。
- 改受管服务逻辑时，环境变量值不能落库；如果 restart 依赖一次性动态 env，要在说明里明确这个限制。
- 任何新增验证证据都放进 `.agent-handoff/tasks/<task-id>/evidence/`，不要散在仓库根目录。

## Agent Handoff Overrides

```yaml
truth_sources:
  - docs/implementation-plan.md
  - docs/data-model.md
  - docs/scanning-design.md
  - docs/agent-mcp-design.md
  - docs/api-cli-design.md
  - docs/web-ui-design.md
  - docs/verification-plan.md
  - src
  - tests
required_checks:
  - npm test
  - npm run build
  - node dist/cli/bin/lsm.js doctor
evidence_rules:
  frontend_changes:
    - update src/web/ui-spec when layout or node contract changes
    - keep visual QA artifacts for pages that were actually verified
  runtime_changes:
    - record the exact command used for live verification
archive_policy:
  require_handoff_before_archive: true
  keep_large_artifacts_out_of_git: false
```
