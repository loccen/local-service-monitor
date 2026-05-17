# 后台扫描调度验证（2026-05-17）

## 目标

- 验证 `lsm serve` 在真实启动后，会按 `quickScanIntervalSeconds` 触发后台扫描。
- 验证已有运行中扫描时，后台调度不会继续堆积新任务。

## 执行命令

```bash
node --input-type=module <<'EOF'
import { mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { openSqliteDataStore } from './dist/db/index.js';

const repoRoot = process.cwd();
const rootDir = await mkdtemp(resolve(tmpdir(), 'lsm-scheduler-smoke-'));
await symlink(resolve(repoRoot, 'dist'), resolve(rootDir, 'dist'));
const store = openSqliteDataStore({ rootDir });
try {
  const config = store.repositories.appConfig.get();
  store.repositories.appConfig.save({
    ...config,
    activeCidr: '127.0.0.1/32',
    quickScanIntervalSeconds: 1,
    updatedAt: new Date().toISOString()
  });
} finally {
  store.close();
}

const child = spawn(process.execPath, [resolve(repoRoot, 'dist/cli/bin/lsm.js'), 'serve', '--host', '127.0.0.1', '--port', '4314'], {
  cwd: rootDir,
  env: process.env,
  stdio: ['ignore', 'pipe', 'pipe']
});
let stdout = '';
let stderr = '';
child.stdout.on('data', (chunk) => { stdout += chunk.toString('utf8'); });
child.stderr.on('data', (chunk) => { stderr += chunk.toString('utf8'); });
try {
  await new Promise((resolve) => setTimeout(resolve, 2600));
  const verifyStore = openSqliteDataStore({ rootDir });
  try {
    const scans = verifyStore.repositories.scanRuns.list(5);
    console.log(JSON.stringify({
      rootDir,
      scanCount: scans.length,
      latest: scans[0] ? {
        id: scans[0].id,
        mode: scans[0].mode,
        status: scans[0].status,
        startedAt: scans[0].startedAt
      } : null,
      stdout,
      stderr
    }, null, 2));
  } finally {
    verifyStore.close();
  }
} finally {
  child.kill('SIGTERM');
  await new Promise((resolve) => child.once('close', () => resolve()));
  await rm(rootDir, { recursive: true, force: true });
}
EOF
```

## 结果

- `scanCount=1`
- 最新扫描记录：
  - `mode=quick`
  - `status=running`
- `stdout` 中已出现：
  - `服务已启动`
  - `启动轻量检测完成`
  - `已触发后台扫描`
  - `跳过后台扫描 {"reason":"scan-running"}`

## 结论

- `lsm serve` 的后台扫描调度已经真实生效。
- 调度器在已有运行中扫描时会跳过，不会继续堆积新任务。
