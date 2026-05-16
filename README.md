# local-service-monitor

本仓库用于实现一个本机与局域网 Web 服务自动发现工具。第一版目标是提供中文 Web 面板和 CLI，自动发现本机及当前局域网内的 Web 服务，按主机分类，并通过 HTTP 指纹识别服务类型。

当前状态：已完成产品与技术实施计划，见 [docs/implementation-plan.md](docs/implementation-plan.md)。

发布目标：最终以 npm 包形式交付，用户通过 npm 安装后即可运行。安装过程需要检测必要运行环境；可选增强依赖如 `nmap` 在可交互环境中提示用户选择是否安装，未安装时仍使用内置扫描器。

本机开发环境已安装 `nmap`，后续实现应优先验证 nmap 扫描适配器。

产品体验需要支持手动整理扫描结果：服务可备注、可分组、可一键打开；图标默认从服务的 favicon 获取，也允许用户自定义。

面向 vibe coding 场景，工具需要提供 `lsm-mcp`，让 Codex、Claude 等 agent 通过 MCP 注册、启动、停止、重启本地开发服务，并在 Web UI 中展示这些服务的真实运行状态、端口占用和冲突信息。
