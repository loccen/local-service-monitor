# 前端视觉与交互验收（2026-05-17）

## 覆盖范围

- `Groups` 页面真实 API 数据展示
- `Agent Services` 页面真实 API 数据展示
- 分组页服务重命名
- 分组页受管服务停止 / 启动
- 分组页成员添加 / 移除
- 分组页图标正式链路：
  - 自定义图标文件上传
  - 切回自动 favicon
  - 自动图标走本地 `IconAsset` 内容路由
- Agent 服务页登记表单
- Agent 服务页 `release` 页面回归
- Agent 服务页“纳入现有服务 / claim existing service”页面链路
- Agent 服务页“登记后自动启动再 release”组合回归
- 两页 `image2code-skill` visual QA runner

## 页面准备

- 启动 `lsm serve --host 127.0.0.1 --port 4312`
- 使用真实数据准备以下现场：
  - 分组 `视觉验收组`
  - 扫描服务 `127.0.0.1:5173:http`
  - 受管服务 `qa-http`
- 用 `LsmMcpServer` 写入 `get_service_status` 与 `list_services` 记录，保证 Agent 服务页有真实 MCP 调用摘要

## 本轮新增修复

- 后端：
  - 新增 `src/core/icon-assets.ts`，补自定义图标本地文件保存、自动 favicon 缓存、本地内容路由读取
  - 扫描写库阶段会尝试把自动图标缓存成本地资源
  - `claimExistingService` 现在支持只给端口时识别 `::1` / 本机现有监听进程
- 前端：
  - 分组页图标上传不再停在 `data:` URL，改成调用正式上传接口
  - Agent 服务页登记浮层支持两种模式：
    - `登记并启动`
    - `纳入现有服务`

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
node --input-type=module ...Playwright agent-services claim existing...
node --input-type=module ...Playwright groups 成员增删 + 图标上传 / 自动图标...
node --input-type=module ...Playwright agent-services 登记后自动启动再 release...
```

## 结果

- `npm run typecheck`
  - 通过
- `npm run build`
  - 通过
- `npm test`
  - 通过，当前 `13` 个测试文件、`32` 个用例
- `src/web/visual-qa/groups/visual-qa-report.json`
  - `passed=true`
- `src/web/visual-qa/agent-services/visual-qa-report.json`
  - `passed=true`
- 分组页手工链路：
  - 通过页面把 `127.0.0.1:4310:http` 加入当前分组
  - 再通过页面把它移出当前分组
  - 通过页面上传图标文件，再切回自动 favicon
  - 结果截图：
    - `src/web/visual-qa/groups/manual-flow-members-icon.png`
    - `src/web/visual-qa/groups/manual-flow-icon-asset.png`
- Agent 服务页手工链路：
  - 通过页面登记 `ui-release-test`
  - 通过页面执行 `release`
  - 通过页面把发现服务纳入管理
  - 通过页面完成“登记后自动启动再 release”组合回归
  - 结果截图：
    - `src/web/visual-qa/agent-services/manual-flow-register-release.png`
    - `src/web/visual-qa/agent-services/manual-flow-claim.png`
    - `src/web/visual-qa/agent-services/manual-flow-register-start-release.png`
- 数据核对：
  - `127.0.0.1:5173:http` 的 `iconUrl` 已回到 `/api/icon-assets/<id>/content`
  - `icon_assets` 表里同时能看到 `auto-favicon` 与 `custom-upload` 记录

## 已知限制

- 图标正式链路已打通，但旧图标清理、去重策略和历史 remote icon 迁入还没做
- Agent 服务页的 claim / release 已可用，但更深的管理引导和筛选文案还没收细
