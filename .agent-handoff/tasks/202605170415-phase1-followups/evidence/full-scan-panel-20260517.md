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

- 第一条真实 `full` 扫描任务记录：
  - `scanId=scan-20260517-033832391-b1ddc67f`
  - 初始状态为 `pending`
  - `mode=full`
  - `currentPhase=queued`
  - 面板截图：
    - `src/web/visual-qa/scans/manual-flow-full-scan-pending.png`

- 第二条受控 `full` 扫描任务记录：
  - `scanId=scan-20260517-041911521-f8f84e5c`
  - 通过 API 以 `mode=full` + `targetCidrs=["127.0.0.1/32"]` + `ports=[4310]` 发起
  - 面板队列态截图：
    - `src/web/visual-qa/scans/manual-flow-full-scan-ui-pending.png`
  - 面板完成态截图：
    - `src/web/visual-qa/scans/manual-flow-full-scan-ui-completed.png`
  - 完成态字段：
    - `status=completed`
    - `mode=full`
    - `progress.percent=100`
    - `counts.hostsDiscovered=2`
    - `counts.servicesDiscovered=16`

## 结论

- `full` 扫描的 CLI 侧已有强证据。
- 面板侧现在已经有真实 `full` 任务的队列态和完成态截图。
- 其中第二条证据使用受控端口列表缩短等待时间，只用于证明面板对 `mode=full` 任务的状态展示链路。
