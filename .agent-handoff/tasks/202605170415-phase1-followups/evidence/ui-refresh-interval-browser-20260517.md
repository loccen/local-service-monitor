# uiRefreshIntervalSeconds 浏览器侧验证（2026-05-17）

## 目标

- 给 `uiRefreshIntervalSeconds` 的浏览器侧生效补一条真实现场证据。

## 执行方式

- 使用隔离 root 启动：

```bash
node dist/cli/bin/lsm.js serve --host 127.0.0.1 --port 4318
```

- 预先把配置中的 `uiRefreshIntervalSeconds` 写成 `1`。
- 打开 `/hosts` 页面，确认初始服务名为“轮询前名称”。
- 直接修改该隔离 root SQLite 中同一服务的 `displayName` 为“轮询后名称”。
- 不手动刷新页面，等待前端轮询自动生效。

## 结果

- 初始页面确实包含“轮询前名称”。
- 在未手动刷新的情况下，页面后续自动出现“轮询后名称”。
- 已保存截图：
  - `src/web/visual-qa/hosts/manual-flow-ui-refresh-interval.png`

## 结论

- `uiRefreshIntervalSeconds` 已经不只是代码接通，而是有浏览器侧真实生效证据。
