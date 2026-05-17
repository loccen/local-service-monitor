# 服务掉线后最近在线时间验证（2026-05-17）

## 目标

- 给 `docs/verification-plan.md` 中“SQLite 中能保留历史记录，服务下线后能显示最近在线时间”补一条真实现场证据。

## 执行方式

1. 启动一个临时本地 HTTP 服务。
2. 对 `127.0.0.1/32` 跑一次 `quick` 扫描，记录该服务的 `lastSeen`。
3. 关闭 HTTP 服务。
4. 再对同一目标跑一次 `refresh` 扫描。
5. 读取 SQLite 中同一服务记录。

## 结果

- 服务 ID：
  - `127.0.0.1:49542:http`
- 第一次在线扫描记录：
  - `onlineLastSeen=2026-05-17T04:20:33.655Z`
- 第二次 `refresh` 后：
  - `offlineStatus=offline`
  - `offlineLastSeen=2026-05-17T04:20:33.655Z`

## 结论

- 当已发现服务在后续 `refresh` 中未再探测到时，记录会回写成 `offline`。
- 最近在线时间会保留上一次在线时的 `lastSeen`，不会被错误清空或覆盖。
