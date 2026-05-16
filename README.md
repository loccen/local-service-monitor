# local-service-monitor

本仓库用于实现一个本机与局域网 Web 服务自动发现工具。第一版目标是提供中文 Web 面板和 CLI，自动发现本机及当前局域网内的 Web 服务，按主机分类，并通过 HTTP 指纹识别服务类型。

当前状态：已完成产品与技术实施计划，入口见 [docs/implementation-plan.md](docs/implementation-plan.md)。实现细节已按子任务拆分到 `docs/` 下的领域文档，便于后续给子代理派发。

原型与数据模型覆盖核对：见 [docs/prototype-data-coverage.md](docs/prototype-data-coverage.md)。

当前原型图：

- 分组页：[docs/assets/prototype-group-page-2k.png](docs/assets/prototype-group-page-2k.png)
- 主机页：[docs/assets/prototype-hosts-page-2k.png](docs/assets/prototype-hosts-page-2k.png)
- Agent 服务页：[docs/assets/prototype-agent-services-page-2k.png](docs/assets/prototype-agent-services-page-2k.png)

发布目标：最终以 npm 包形式交付，用户通过 npm 安装后即可运行。安装过程需要检测必要运行环境；可选增强依赖如 `nmap` 在可交互环境中提示用户选择是否安装，未安装时仍使用内置扫描器。

本机开发环境已安装 `nmap`，后续实现应优先验证 nmap 扫描适配器。

产品体验需要支持手动整理扫描结果：服务可设置名称、可分组、可一键打开；图标默认从服务的 favicon 获取，也允许用户自定义。

面向 vibe coding 场景，工具需要提供 `lsm-mcp`，让 Codex、Claude 等 agent 通过 MCP 注册、启动、停止、重启本地开发服务。端口占用和重复服务信息通过 MCP 结构化结果返回给 agent，由 agent 判断换端口或复用已有服务；Web UI 只展示服务真实运行状态、日志和管理信息，不要求用户在 agent 工作过程中介入选择。
