# 验收与测试计划

## 验收标准

- `npm test` 通过。
- `npm run build` 通过。
- 能启动 `lsm serve` 并打开中文 Web 面板。
- 能扫描 `127.0.0.1` 上的本地 Web 服务，显示标题、协议、端口和服务类型。
- 能对当前子网执行轻量扫描，结果按主机分组。
- 能手动启动全端口扫描，并在面板或 CLI 中看到进度、完成状态和结果。
- 能为服务设置名称和自定义图标，刷新页面后仍保留。
- 能创建分组、设置组名，并把多个服务加入同一分组。
- 分组页只展示当前选中分组内服务。
- 能在服务列表中一键打开服务 URL。
- 能自动获取 favicon 并作为服务图标展示，无法获取时显示默认图标。
- 已安装 `nmap` 时，扫描后端默认显示为 `nmap`，并能解析 `nmap` XML 输出。
- 未安装或禁用 `nmap` 时，扫描可自动回退内置扫描器。
- `lsm doctor` 能显示环境检测结果和可选依赖状态。
- `lsm-mcp` 能被本地 MCP 客户端启动，并返回工具列表。
- agent 通过 `start_service` 启动服务后，Web 面板能显示 PID、端口、URL、项目目录和健康状态。
- 同一 `projectPath + serviceName` 已运行时，再次启动不会创建重复服务，而是返回现有服务。
- 端口被其它进程占用时，LSM 向 agent 返回冲突详情、占用服务信息、stdout/stderr 摘要和日志路径，不直接停止未知进程，也不要求 Web UI 弹出确认。
- `stop_service` 只能默认停止 LSM 启动或已登记的服务。
- `lsm agents install-rules` 能在用户确认后向 AGENTS.md / CLAUDE.md 写入幂等规则块，并创建备份。
- npm 包本地打包后可通过 `npm install -g <tgz>` 安装并运行 `lsm`。
- SQLite 中能保留历史记录，服务下线后能显示最近在线时间。
- 原型新增或删除可见功能时，同步更新 [prototype-data-coverage.md](prototype-data-coverage.md)，确保数据模型或删减说明可追踪。

## 单元测试

- CIDR 解析和网卡选择。
- 端口范围解析和并发限制。
- HTTP 标题提取、响应头读取、HTTPS 探测。
- favicon 地址解析、图标缓存、图标优先级。
- 历史 remote icon 迁移、同服务旧资产清理，以及同来源同哈希资产复用。
- 指纹规则匹配和置信度计算。
- `nmap` XML 输出解析和错误回退。
- 安装期环境检测逻辑。
- 服务名称、分组关系和自定义图标持久化。
- MCP 工具参数校验、结构化响应和错误码。
- 端口冲突识别、重复服务识别、stdout/stderr 摘要返回和受管进程状态转换。
- AGENTS.md / CLAUDE.md 标记块写入、更新、备份和非交互跳过逻辑。
- SQLite 插入、更新和状态变化。

## 集成测试

- 启动多个本地 mock HTTP/HTTPS 服务，验证扫描结果。
- 使用 `127.0.0.1/32` 和指定端口测试 CLI，不扫描真实局域网。
- 验证 `quick`、`full`、`refresh` 三种模式的任务状态。
- 在有 `nmap` 的环境中验证 `NmapScanner`；在 PATH 中隐藏 `nmap` 后验证内置扫描器。
- 通过 REST API 创建分组、修改服务名称、设置自定义图标，并验证刷新后数据仍在。
- 准备带历史 remote icon URL 的 SQLite 样本，验证启动后会优先复用现有 `IconAsset`，并把 `Service.iconUrl` 回写成 `/api/icon-assets/<id>/content`。
- 通过 `lsm-mcp` 启动一个 mock dev server，验证状态展示、重复启动处理、停止和重启。
- 模拟端口占用，验证 `register_service_intent` 和 `start_service` 返回冲突详情、占用服务信息和 stdout/stderr 摘要，且不停止未知进程。

## 手动测试

- 启动面板后确认主机列表、服务表格和详情抽屉显示正常。
- 对本机当前监听端口跑一次扫描，确认能识别常见 Node、Vite、Java/Spring 服务。
- 把同一项目的前端和后端服务加入一个分组，修改组名后确认展示正确。
- 点击服务打开按钮，确认进入对应服务页面。
- 配置 Codex 或 Claude 调用 `lsm-mcp`，让 agent 启动一个本地开发服务，确认 LSM 面板同步状态。
- 执行 `lsm agents install-rules`，确认写入前有提示、写入后有备份、重复执行不会重复追加规则。
- 使用 `npm pack` 生成 tgz，再用 `npm install -g` 验证安装体验和 `lsm doctor`。
- 对照三张原型图检查页面可见字段是否都能从数据模型、API 或运行时派生数据获得。

## 安装发布验收补充

- 为避免污染本机全局 npm 环境，安装验收默认使用临时前缀：`npm install -g --prefix "$TMP_PREFIX" <tgz>`。
- 验收时必须实际调用安装后的 `lsm` 和 `lsm-mcp`，不要只在仓库内运行 `node dist/...` 代替。
- 至少确认三步：
  - `PATH="$TMP_PREFIX/bin:$PATH" lsm doctor`
  - `PATH="$TMP_PREFIX/bin:$PATH" lsm serve --host 127.0.0.1 --port <port>`，随后访问 `/api/runtime/status`
  - `PATH="$TMP_PREFIX/bin:$PATH" lsm-mcp`，并完成 `initialize` / `tools/list`
- 安装期事实源还要确认：
  - 已安装包目录下存在 `.data/lsm.sqlite`
  - 已安装包目录下不存在 `.data/install/environment-checks.json`
- 可重复执行的自动验收命令：`npm run verify:package-install`

## 注意事项

- 不保存响应正文全文，只保存标题、头信息和短证据摘要。
- 不保存密钥、cookie、完整日志或其它敏感内容。
- 不主动尝试登录，不提交表单，不爬取业务数据。
- LSM 不得默认结束未知进程；停止、重启只作用于 LSM 启动或用户明确登记的服务。
- 自动修改 AGENTS.md / CLAUDE.md 必须可预览、可备份、可重复执行且不破坏用户原有内容。
- 规则写入只能使用标记块，不能重写整份文件。
- MCP 记录环境变量时只保存键名，不保存值。
- npm 安装脚本必须支持非交互环境，不能因为可选依赖缺失导致安装失败。
- 可选依赖安装前必须提示用户；用户拒绝后不得重复打扰，可在配置中保留选择。
- 图标治理当前只做服务维度的清理：每个服务保留当前正在引用的 `IconAsset`，删除孤儿记录，并按本地文件路径判断是否还能删除实体文件；跨服务共享相同内容时允许继续共用同一文件。
