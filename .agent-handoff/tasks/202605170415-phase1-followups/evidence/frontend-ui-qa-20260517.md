# 前端视觉与交互验收（2026-05-17）

## 覆盖范围

- `Groups` 页面真实 API 数据展示
- `Agent Services` 页面真实 API 数据展示
- 分组页服务重命名
- 分组页受管服务停止 / 启动
- 分组页成员添加 / 移除
- 分组页自定义图标 URL 设置
- Agent 服务页登记表单
- Agent 服务页 `release` 页面回归
- Agent 服务页显示改名后的受管服务名称
- 两页 `image2code-skill` visual QA runner

## 页面准备

- 启动 `lsm serve --host 127.0.0.1 --port 4312`
- 使用真实数据准备以下现场：
  - 分组 `视觉验收组`
  - 扫描服务 `127.0.0.1:5173:http`
  - 受管服务 `qa-http`
- 用 `LsmMcpServer` 写入 `get_service_status` 与 `list_services` 记录，保证 Agent 服务页有真实 MCP 调用摘要

## 本轮新增修复

- 修复 Agent 服务页登记表单占位，改成可提交的浮层表单
- 补 `registerManagedService`、`listServices`、分组成员增删等共享前端 API 包装
- 补分组页成员添加 / 移除交互
- 补分组页图标设置交互：
  - 自动 favicon
  - 自定义图标 URL
  - 本地图标上传（当前用 data URL 直存）
- 保留之前的修复：
  - `useApiResource` 自我 abort 导致页面长期 `loading`
  - 受管服务镜像改名会被 refresh 覆盖回旧值

## 执行命令

```bash
npm run typecheck
npm run build
npm test
node /Users/loccen/.codex/skills/image2code-skill/scripts/visual-qa-runner.mjs \
  --spec src/web/ui-spec/groups.ui-spec.json \
  --target-url http://127.0.0.1:4312/groups/ecd5386f-c0b3-485a-8380-455439769946 \
  --out src/web/visual-qa/groups
node /Users/loccen/.codex/skills/image2code-skill/scripts/visual-qa-runner.mjs \
  --spec src/web/ui-spec/agent-services.ui-spec.json \
  --target-url http://127.0.0.1:4312/agent-services \
  --out src/web/visual-qa/agent-services
node --input-type=module ...Playwright agent-services 登记 + release...
node --input-type=module ...Playwright groups 成员增删 + 图标设置...
```

## 结果

- `npm run typecheck`
  - 通过
- `npm run build`
  - 通过
- `npm test`
  - 通过，当前 `13` 个测试文件、`31` 个用例
- `src/web/visual-qa/groups/visual-qa-report.json`
  - `passed=true`
- `src/web/visual-qa/agent-services/visual-qa-report.json`
  - `passed=true`
- 分组页手工链路：
  - 通过页面把 `127.0.0.1:4310:http` 加入当前分组
  - 再通过页面把它移出当前分组
  - 通过页面给 `前端预览` 设置自定义图标 URL
  - 结果截图：`src/web/visual-qa/groups/manual-flow-members-icon.png`
- Agent 服务页手工链路：
  - 通过页面登记 `ui-release-test`
  - 通过页面执行 `release`
  - 结果截图：`src/web/visual-qa/agent-services/manual-flow-register-release.png`
- 先前链路仍保留：
  - 分组页服务改名、停止、重新启动
  - Agent 服务页显示改名后的受管服务名称

## 已知限制

- Agent 服务页“登记后立即启动”目前仍是可用性优先做法，依赖表单底部复选框；没有更复杂的多步骤引导
- 本地图标上传当前直接把 data URL 写进 `Service.iconUrl`，还没有进入 `IconAsset` + 本地文件落库链路
- `release` 已做页面级回归，但“注册后自动启动再 release”这一条组合链路本轮没有单独补
