# 前端视觉与交互验收（2026-05-17）

## 覆盖范围

- `Groups` 页面真实 API 数据展示
- `Agent Services` 页面真实 API 数据展示
- 分组页服务重命名
- 分组页受管服务停止 / 启动
- Agent 服务页显示重命名后的受管服务名称
- 两页 `image2code-skill` visual QA runner

## 页面准备

- 启动 `lsm serve --host 127.0.0.1 --port 4312`
- 通过真实 API 创建验收分组 `视觉验收组`
- 起一条受管服务 `qa-http`
- 把扫描服务 `127.0.0.1:5173:http` 与受管服务 `127.0.0.1:4315:http` 放进同一分组
- 用 `LsmMcpServer` 额外写入 `get_service_status` 与 `list_services` 记录，保证 Agent 服务页有真实 MCP 调用摘要

## 关键修复

- 修复 `useApiResource` 把 `runLoad` 放进 effect 依赖后反复 abort 自己请求，导致所有 API 页面永远停在 `loading`
- 修复 `PATCH /api/services/:id` 只改镜像 `Service.displayName`、不改 `ManagedService.displayName`，导致受管服务改名会在下一次刷新时被覆盖回旧值
- 接通分组页和 Agent 服务页里的真实动作：
  - 分组改名
  - 服务改名
  - start / stop / restart / release

## 执行命令

```bash
npm run typecheck
npm run build
node /Users/loccen/.codex/skills/image2code-skill/scripts/visual-qa-runner.mjs \
  --spec src/web/ui-spec/groups.ui-spec.json \
  --target-url http://127.0.0.1:4312/groups/ecd5386f-c0b3-485a-8380-455439769946 \
  --out src/web/visual-qa/groups
node /Users/loccen/.codex/skills/image2code-skill/scripts/visual-qa-runner.mjs \
  --spec src/web/ui-spec/agent-services.ui-spec.json \
  --target-url http://127.0.0.1:4312/agent-services \
  --out src/web/visual-qa/agent-services
node --input-type=module ...Playwright groups 手工链路...
node --input-type=module ...Playwright groups->agent-services 改名持久化链路...
```

## 结果

- `src/web/visual-qa/groups/visual-qa-report.json`
  - `passed=true`
- `src/web/visual-qa/agent-services/visual-qa-report.json`
  - `passed=true`
- 分组页手工链路：
  - 通过页面按钮把 `QA HTTP` 改名为 `QA HTTP 持久`
  - 通过页面按钮停止服务，再重新启动
  - 结果截图：`src/web/visual-qa/groups/manual-flow.png`
- Agent 服务页手工链路：
  - 改名后的 `QA HTTP 持久` 能在 Agent 服务页展示
  - 结果截图：`src/web/visual-qa/agent-services/manual-flow.png`

## 剩余缺口

- `Agent Services` 页的“注册服务”入口仍是占位，没有补完整登记表单
- `release` 动作虽已接通，但本轮没有单独做 UI 级手工回归
- `icon` 相关仍停在显示与模式占位，没有补真正的自定义图标上传 / 选择链路
