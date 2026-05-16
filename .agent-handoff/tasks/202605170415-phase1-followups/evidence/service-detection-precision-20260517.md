# 扫描识别精度验证（2026-05-17）

## 变更目标

- 修正 `serviceType` 误判，避免把本项目 Web 面板识别成 `spring-boot`。
- 顺带修正 `/v2/` 前端回退路由被误判成 `docker-registry` 的问题。
- 本次未实现 favicon 本地化保存。

## 相关测试

命令：

```bash
npm test -- tests/unit/service-detection.test.ts tests/integration/service-detection-regression.test.ts tests/integration/scan-service.test.ts
```

结果：

- `tests/unit/service-detection.test.ts` 5 个用例通过。
- `tests/integration/service-detection-regression.test.ts` 1 个用例通过。
- `tests/integration/scan-service.test.ts` 2 个用例通过。
- `node:sqlite` experimental warning 为已知现象，不视为失败。

## 运行态验证

### 环境检查

命令：

```bash
node dist/cli/bin/lsm.js doctor
```

结果摘要：

- `dataDir`、`nmap`、`node`、`npm` 均可用。

### 半真实探测

命令：

```bash
node --input-type=module --eval 'import { createServer } from "node:http"; import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises"; import { tmpdir } from "node:os"; import { resolve } from "node:path"; import { createServerApp } from "./dist/server/app.js"; import { probeServiceEndpoint } from "./dist/scanners/http.js"; const rootDir = await mkdtemp(resolve(tmpdir(), "lsm-manual-")); const webDistDir = resolve(rootDir, "dist/web"); await mkdir(webDistDir, { recursive: true }); await writeFile(resolve(webDistDir, "index.html"), await readFile(resolve(process.cwd(), "src/web/index.html"), "utf8"), "utf8"); const app = createServerApp(rootDir); const server = createServer(app); await new Promise((resolvePromise) => server.listen(0, "127.0.0.1", resolvePromise)); const address = server.address(); if (!address || typeof address === "string") { throw new Error("无法获取测试端口"); } try { const result = await probeServiceEndpoint({ address: "127.0.0.1", port: address.port, source: "manual-check", bindAddress: "127.0.0.1", preferredProtocol: "http" }, 1500); console.log(JSON.stringify({ port: address.port, serviceType: result?.serviceType, confidence: result?.confidence, evidence: result?.evidence, iconUrl: result?.iconUrl }, null, 2)); } finally { await new Promise((resolvePromise, reject) => server.close((error) => error ? reject(error) : resolvePromise())); await rm(rootDir, { recursive: true, force: true }); }'
```

结果：

```json
{
  "serviceType": "unknown-web-service",
  "confidence": 40,
  "evidence": "标题: Local Service Monitor | HTTP 200 | /actuator/health: HTTP 200 | /api/health: 健康检查返回状态 | /metrics: HTTP 200 | /login: Local Service Monitor | /v2/: HTTP 200"
}
```

结论：

- 本项目面板不再被识别成 `spring-boot`。
- `/v2/` 返回首页时也不再被识别成 `docker-registry`。
