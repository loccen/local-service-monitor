# 剩余工作分析

## 本轮已经推进到的状态

- REST 聚合层：已补 `config`、`hosts/:address`、`services/:id` 编辑与打开、group CRUD/成员接口、managed service 详情/日志/操作接口、`agents/install-rules`。
- 前端：
  - `Hosts`、`Groups`、`Agent Services` 已接真实 API。
  - `Groups` / `Agent Services` 已有通过的 `image2code-skill` visual QA 报告。
  - 分组页已接上服务改名与 managed service 启停动作。
  - Agent 服务页已接上 start / stop / restart / release 动作。
- 运行时：
  - 修复 `useApiResource` 自我 abort 导致页面永远停在 `loading`。
  - 修复受管服务镜像改名会被 refresh 覆盖回旧值的问题，并补回归测试。
- 安装打包：`verify-package-install` 和隔离式全局安装 smoke 已稳定。

## 还没做完的事

### 1. Agent 服务页剩余交互

- “注册服务”入口仍是占位，没有补完整登记表单。
- `release` 虽已接通，但还没有单独做 UI 级手工回归。

### 2. 服务整理剩余交互

- 图标设置仍停在展示层，没有补真正的自定义图标上传 / 选择链路。
- 分组成员增删目前只通过接口可用，还没有补完整页面交互。

### 3. 扫描链路深化

- 自动 favicon 仍只记录远程地址，没有下载保存到本地、哈希去重、清理与回填逻辑。
- `arp`、`dns-sd` 辅助发现仍未做。
- `refresh`、取消粒度和更细的进度反馈仍可继续增强。

### 4. 安装期事实源统一

- `postinstall` 仍是先写 `.data/install/environment-checks.json`，运行时再导入 SQLite。
- 如果要把安装期和运行时彻底统一，还需要把安装检测直接写入当前统一数据入口，或明确迁移策略。

## 推荐顺序

1. 先补 Agent 服务页“注册服务”入口和 `release` 的 UI 回归。
2. 再补分组成员增删与图标设置的真实页面交互。
3. 实现 favicon 本地缓存与引用回填。
4. 最后继续 `arp`、`dns-sd`、刷新模式和更细粒度取消。
