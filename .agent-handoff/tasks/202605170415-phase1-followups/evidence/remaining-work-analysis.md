# 剩余工作分析

## 本轮已经推进到的状态

- REST 聚合层：已补 `config`、`hosts/:address`、`services/:id` 编辑与打开、group CRUD/成员接口、managed service 详情/日志/操作接口、`agents/install-rules`。
- 前端：`Hosts`、`Groups`、`Agent Services` 已从直接依赖 `mockData` 改成真实 API 驱动，并带有基础加载态、空态、失败态和降级提示。
- 扫描识别：已修正本项目面板误判成 `spring-boot`，也修正了前端回退路由误判成 `docker-registry`。
- 安装打包：已补 `verify-package-install`，并实测通过 `npm pack`、隔离式全局安装、安装后的 `lsm doctor`、`lsm serve`、`lsm-mcp` smoke。

## 还没做完的事

### 1. 视觉验收

- `Groups` 页面还没有 visual QA。
- `Agent Services` 页面还没有 visual QA。
- `Hosts` 页面现有 mask 还可以继续缩小。

### 2. 扫描链路深化

- 自动 favicon 仍然只记录远程地址，没有下载保存到本地、哈希去重、清理与回填逻辑。
- 还没有 `arp`、`dns-sd` 辅助发现。
- `refresh`、取消粒度和更细的进度反馈还可以继续增强。

### 3. 更深的业务验收

- 还没有围绕前端真实交互跑完整手工验收，例如服务编辑、分组编辑、受管服务启停/重启/解除管理在页面中的真实链路。
- 还没有补 `Groups` / `Agent Services` 的视觉比对产物。

### 4. 安装期事实源统一

- `postinstall` 仍是先写 `.data/install/environment-checks.json`，运行时再导入 SQLite。
- 如果要把安装期和运行时彻底统一，还需要把安装检测直接写入当前统一数据入口，或明确迁移策略。

## 推荐顺序

1. 跑 `Groups` / `Agent Services` visual QA，并根据真实 API 结果修正前端细节。
2. 补一轮基于真实页面的手工链路验收，至少覆盖服务编辑、分组编辑、managed service 操作。
3. 实现 favicon 本地缓存与引用回填。
4. 再处理 `arp`、`dns-sd`、刷新模式和更细粒度取消。
