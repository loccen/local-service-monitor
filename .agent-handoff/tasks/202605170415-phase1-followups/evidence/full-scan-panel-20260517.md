# full 扫描面板现场记录（2026-05-17）

## 目标

- 给 `docs/verification-plan.md` 中“能手动启动全端口扫描，并在面板或 CLI 中看到进度、完成状态和结果”补一条面板侧现场证据。

## 执行方式

- 使用隔离 root 启动：

```bash
node dist/cli/bin/lsm.js serve --host 127.0.0.1 --port 4317
```

- 通过 REST API 发起 `mode=full`：

```bash
POST http://127.0.0.1:4317/api/scans
```

- 再通过 Playwright 自动打开 `/scans`，抓面板截图。

## 当前拿到的证据

- 已拿到一条真实 `full` 扫描任务记录：
  - `scanId=scan-20260517-033832391-b1ddc67f`
  - 初始状态为 `pending`
  - `mode=full`
  - `currentPhase=queued`
- 已保存面板截图：
  - `src/web/visual-qa/scans/manual-flow-full-scan-pending.png`

## 当前限制

- 在本轮可接受等待时间内，没有拿到同一条 `full` 扫描的面板完成态截图。
- 因此这条证据只能证明：
  - 面板里能真实看到 `full` 扫描任务进入队列 / 待执行状态
  - 不能单独作为“面板中完整看到进行中到完成”的强证据

## 结论

- `full` 扫描的 CLI 侧已有强证据。
- 面板侧当前只有“已创建并展示任务”的部分现场证据，还应继续补强完成态或进行中态留档。
