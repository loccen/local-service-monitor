# local-service-monitor

本仓库用于实现一个本机与局域网 Web 服务自动发现工具。第一版目标是提供中文 Web 面板和 CLI，自动发现本机及当前局域网内的 Web 服务，按主机分类，并通过 HTTP 指纹识别服务类型。

当前状态：已完成产品与技术实施计划，见 [docs/implementation-plan.md](docs/implementation-plan.md)。

发布目标：最终以 npm 包形式交付，用户通过 npm 安装后即可运行。安装过程需要检测必要运行环境；可选增强依赖如 `nmap` 在可交互环境中提示用户选择是否安装，未安装时仍使用内置扫描器。

本机开发环境已安装 `nmap`，后续实现应优先验证 nmap 扫描适配器。
