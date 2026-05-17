# 首版实现后的补齐与验收计划 过程日志

## 2026-05-17T04:19:13+08:00 初始化

- 动作：创建 `.agent-handoff` 任务 bundle
- 结果：已生成 `task.md`、`journal.md`、`handoff.md`、`manifest.json` 与 `evidence/`
- 遗留：补充任务事实、验证证据与下一步

## 2026-05-17T04:24:00+08:00 仓库级规范

- 动作：新增仓库级 `AGENTS.md`，写入项目定位、当前状态、事实源、验证规则和 `Agent Handoff Overrides`
- 结果：后续会话可以直接从仓库内读取项目约束，不需要依赖聊天上下文
- 遗留：当事实源或验证基线变化时，要同步更新 `AGENTS.md` 的 overrides

## 2026-05-17T04:26:00+08:00 剩余工作分析

- 动作：按实施计划、当前代码、测试和真实命令验证结果盘点后续工作
- 结果：已把 API 缺口、前端真实数据接入、视觉验收、扫描精度、安装发布验收分成明确阶段，并写入 `task.md` / `handoff.md`
- 遗留：下个会话按第一阶段顺序继续实现，并在同一 task bundle 里追加进展

## 2026-05-17T04:38:00+08:00 npm 安装与发布验收

- 动作：补齐 npm 发布清单，新增自动化安装验收脚本，并对安装后的 `lsm` / `lsm-mcp` 做真实 smoke
- 结果：
  - 已修复 tarball 缺少 `scripts/postinstall.mjs` 导致 `npm install -g <tgz>` 失败的问题
  - 已移除 npm 包内不必要的 `docs/assets` 大图，tarball 从约 `14 MB` 降到约 `188 KB`
  - 已通过 `npm run verify:package-install` 完成 `npm pack`、隔离式全局安装、`lsm doctor`、`lsm serve`、`lsm-mcp initialize/tools/list`
  - 证据已写入 `evidence/package-install-verification.md` 和 `evidence/package-install-report.json`
- 遗留：更完整的手工业务验收仍未做，本轮只覆盖安装与基础运行链路

## 2026-05-17T04:44:00+08:00 REST 聚合层补齐

- 动作：补齐 `config`、`hosts/:address`、`services/:id` 编辑与打开、group CRUD/成员接口、managed service 详情/日志/操作接口，以及 `agents/install-rules` REST 路由
- 结果：
  - `src/server/app.ts` 和 `src/server/runtime.ts` 已接上完整写接口与详情接口
  - `tests/integration/server-api.test.ts`、`tests/unit/cli-program.test.ts` 已同步补齐
  - 主线已通过 `npm test`、`npm run typecheck`、`npm run build`、`node dist/cli/bin/lsm.js doctor`、`lsm-mcp initialize/tools/list`
- 遗留：还需要把这些接口继续带入视觉验收和更深的手工业务链路

## 2026-05-17T04:47:00+08:00 扫描误判修复

- 动作：收紧 `spring-boot` 和 `docker-registry` 识别条件，并补半真实回归测试
- 结果：
  - 本项目面板不再误判成 `spring-boot`
  - 前端回退路由返回 `/v2/` 时不再误判成 `docker-registry`
  - 已新增 `tests/integration/service-detection-regression.test.ts`
  - 证据已写入 `evidence/service-detection-precision-20260517.md`
- 遗留：favicon 仍只记录远程 URL，没有本地缓存

## 2026-05-17T04:49:00+08:00 前端真实 API 接入

- 动作：把 `Hosts`、`Groups`、`Agent Services` 从直接读取 `mockData` 改成真实 API 驱动，并补基础状态处理
- 结果：
  - 新增 `src/web/src/data/` 数据层、轮询与映射层
  - 顶栏和三页都已接入真实 runtime / REST 数据
  - 已同步更新三页 `ui-spec`
  - 合并态已通过 `npm run typecheck`、`npm run build`、`npm test`
- 遗留：还没有补 `Groups` / `Agent Services` 的 visual QA

## 2026-05-17T05:18:00+08:00 前端视觉验收与动作接线

- 动作：按 `image2code-skill` 重新接管 `Groups` / `Agent Services`，修复公共取数 hook、补页面动作、修正 `ui-spec` 验收配置并运行 visual QA runner
- 结果：
  - 修复 `useApiResource` 自我 abort 导致页面永远停在 `loading`
  - 分组页补上分组改名、服务改名、managed service 启停动作
  - Agent 服务页补上 start / stop / restart / release 动作
  - 修复受管服务镜像改名不会同步写回 `managed_services.display_name` 的问题，并新增 `tests/unit/runtime.test.ts`
  - `src/web/visual-qa/groups/visual-qa-report.json` 与 `src/web/visual-qa/agent-services/visual-qa-report.json` 已 `passed=true`
  - 手工链路证据已写入 `evidence/frontend-ui-qa-20260517.md`
- 遗留：
  - Agent 服务页“注册服务”仍是占位
  - `release` 动作还没有单独做 UI 级手工回归
  - 分组成员增删与图标设置仍未补完整页面交互

## 2026-05-17T06:10:00+08:00 Agent 服务登记与分组成员交互

- 动作：补 Agent 服务页登记表单和 `release` 页面回归；补分组页成员增删与图标设置交互
- 结果：
  - Agent 服务页新增浮层登记表单，页面级登记与 `release` 已有真实回归截图
  - 分组页新增成员添加 / 移除、自定义图标 URL 与本地图标上传入口
  - 两页 visual QA 已按更新后的 `ui-spec` 重新通过
  - `npm test`、`npm run typecheck`、`npm run build` 全部通过
- 遗留：
  - 本地图标上传仍是 data URL 直存，没有走 `IconAsset` + 本地文件落盘
  - Agent 服务页还没有“未登记扫描服务手动纳入管理”的页面级链路

## 2026-05-17T09:45:00+08:00 扫描页真实 API 接入与视觉回归

- 动作：补 `GET /api/scans` 聚合接口，把扫描页从 `mockData` 改成真实 API 驱动，并为该页补 `image2code-skill` 回归基线和 visual QA 报告
- 结果：
  - 运行时新增 `listScans`，会按 `currentScan`、`queue`、`recentScans` 三段返回扫描任务
  - REST 层新增 `GET /api/scans?limit=...`
  - `ScansPage` 现已展示当前任务摘要、队列、最近任务、失败原因和主机 / 服务计数，并接上轻量扫描 / 全端口扫描 / 取消当前任务按钮
  - 新增 `src/web/ui-spec/scans.ui-spec.json`
  - 新增 `src/web/visual-qa/scans/visual-qa-report.json`，当前 `passed=true`
  - 新增运行时单测和 REST API 测试，`npm test` 更新为 `14` 个文件、`42` 个用例通过
- 遗留：
  - 扫描页当前 visual QA 参考图是实现基线，不是历史原型图；后续如果补正式设计稿，需要替换参考图
  - 扫描链路底层仍待继续做 `dns-sd` 扩展类型、刷新模式和更细粒度取消

## 2026-05-17T10:05:00+08:00 启动时图标治理与安装验收补强

- 动作：补 `lsm serve` 启动成功后的后台 warmup，让服务启动时就执行图标治理 / 轻量检测；同时增强安装验收脚本，验证历史 remote icon 在安装后的服务启动后即可回写成 `/api/icon-assets/<id>/content`
- 结果：
  - `src/server/index.ts` 新增启动后异步 warmup 触发，不阻塞监听
  - `src/install/index.ts` 抽出 `warmupRuntimeState()`，让启动链路与 `buildRuntimeStatus()` 共用同一套轻量治理
  - `scripts/verify-package-install.mjs` 现在会准备历史 remote icon + 已落库 `IconAsset` 样本，并验证安装后的 `lsm serve` 启动即可回写和读取图标内容
  - 新增 `tests/unit/server-startup.test.ts` 与 `tests/integration/server-startup.test.ts`
  - 主线已通过 `npm test`、`npm run typecheck`、`npm run build`、`node dist/cli/bin/lsm.js doctor`、`node dist/mcp/bin/lsm-mcp.js initialize`、`node dist/mcp/bin/lsm-mcp.js tools/list`、`npm run verify:package-install`
- 遗留：
  - 启动 warmup 和首个 `/api/runtime/status` 仍可能并发各跑一次治理；当前实现依赖图标治理幂等性
  - 接下来的主缺口已经切到 `dns-sd` 扩展类型、刷新模式和更细粒度取消

## 2026-05-17T10:25:00+08:00 mDNS 类型扩展与扫描页刷新入口

- 动作：合并 mDNS 类型扩展子任务，并在主线补扫描页的刷新扫描入口与队列级取消按钮
- 结果：
  - `src/scanners/mdns-discovery.ts` 新增 `_http-alt._tcp` 和 `_services._dns-sd._udp` 枚举筛选
  - 过滤规则只纳入明显偏 Web 的 TCP service type，避免把 `_ssh._tcp`、`_workstation._tcp` 等非 Web 广播拉进来
  - 新增和更新 `tests/unit/mdns-discovery.test.ts`、`tests/integration/scan-service.test.ts`
  - 扫描页新增“发起刷新扫描”和“取消排队”入口，并重跑 `scans` visual QA 基线
  - 主线已通过 `npm run typecheck`、`npm test`、`npm run build`、`node dist/cli/bin/lsm.js doctor`、`node dist/mcp/bin/lsm-mcp.js initialize`、`node dist/mcp/bin/lsm-mcp.js tools/list`、`node dist/cli/bin/lsm.js scan --mode quick --target 127.0.0.1/32 --ports 4310`
- 遗留：
  - 设置页 / 配置入口仍未实现，顶栏“配置”按钮还是禁用态
  - 更深的刷新模式、取消粒度和完全自定义的 mDNS 面板类型仍可继续补

## 2026-05-17T10:55:00+08:00 设置页与 CLI 导出命令

- 动作：合并设置页子任务，补 `/settings` 页面和顶部配置入口；再合并 CLI 子任务，补 `lsm hosts`、`lsm services`、`lsm export --format json/csv`
- 结果：
  - `src/web/src/pages/SettingsPage.tsx` 已上线，复用 `GET /api/config`、`PATCH /api/config`、`GET /api/runtime/status`
  - 顶栏“配置”按钮已进入 `/settings`
  - 设置页 visual QA 已通过，新增 `src/web/ui-spec/settings.ui-spec.json` 和 `src/web/visual-qa/settings/visual-qa-report.json`
  - `src/cli/program.ts` 已补 `hosts`、`services`、`export --format json`、`export --format csv`
  - 主线已通过 `npm run typecheck`、`npm test`、`npm run build`，当前为 `16` 个测试文件、`51` 个用例
  - 已用真实扫描数据验证 `node dist/cli/bin/lsm.js hosts`、`services`、`export --format json`、`export --format csv`
- 遗留：
  - 扫描链路更深的刷新模式和取消深化仍未实现
  - 完全不带 `http/web` 语义的自定义 mDNS 面板类型仍不会自动纳入
  - `export --format csv` 当前只导出服务维度

## 2026-05-17T11:10:00+08:00 后台扫描调度与界面轮询生效

- 动作：合并后台扫描调度子任务，并在主线补前端轮询对 `uiRefreshIntervalSeconds` 的实际生效
- 结果：
  - `src/server/background-scan-scheduler.ts` 新增后台扫描调度器
  - `lsm serve` 启动后会创建调度器，关闭时停止调度器
  - 调度器按 `quickScanIntervalSeconds` 递归触发后台扫描；空库时跑 `quick`，有历史服务时跑 `refresh`
  - 已有 `running` / `pending` 扫描时会跳过，不继续堆积任务
  - 前端各页轮询已改为读取 `GET /api/config` 返回的 `uiRefreshIntervalSeconds`
  - 主线已通过 `npm run typecheck`、`npm test`、`npm run build`、`node dist/cli/bin/lsm.js doctor`、`node dist/mcp/bin/lsm-mcp.js initialize`、`node dist/mcp/bin/lsm-mcp.js tools/list`
  - 额外补了隔离 root 的后台调度 smoke，已看到真实 `quick` 扫描记录和“scan-running”跳过日志
- 遗留：
  - 前端这轮只做了 `uiRefreshIntervalSeconds` 的代码接通和构建验证，没有单独做浏览器侧轮询节奏测时

## 2026-05-17T11:25:00+08:00 扫描控制收尾与 Agent 服务页暂停刷新

- 动作：继续把扫描控制这条线收紧，补后台调度的 timer 立即重排和遗留 `pending` 清理，同时把 Agent 服务页“自动轮询”从禁用占位改成纯前端可切换状态
- 结果：
  - `src/server/background-scan-scheduler.ts` 新增 `reschedule()`
  - `src/server/runtime.ts` 在配置更新后会通知调度器立即重排 timer
  - 后台调度遇到没有对应活跃任务的遗留 `pending` 记录时，会先清成 `cancelled`
  - `tests/unit/runtime.test.ts`、`tests/unit/server-startup.test.ts` 已补对应回归
  - `src/web/src/pages/AgentServicesPage.tsx` 的“自动轮询”按钮已可切换暂停 / 恢复
  - Agent 服务页 visual QA 已在主仓路径下重新通过
  - 主线已通过 `npm run typecheck`、`npm test`，当前为 `16` 个测试文件、`58` 个用例
- 遗留：
  - 还没做一轮按 docs 的最终完成度审计
  - 完全不带 `http/web` 语义的自定义 mDNS 面板类型是否需要可配置纳入，仍待明确
