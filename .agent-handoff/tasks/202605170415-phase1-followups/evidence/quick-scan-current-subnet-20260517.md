# 当前子网 quick 扫描现场记录（2026-05-17）

## 目标

- 给 `docs/verification-plan.md` 中“能对当前子网执行轻量扫描，结果按主机分组”补一条真实现场证据。

## 执行命令

```bash
node dist/cli/bin/lsm.js scan --mode quick --target 192.168.31.0/24
```

随后验证主机分组输出：

```bash
node dist/cli/bin/lsm.js hosts
```

## 结果

- `quick` 扫描实际返回：
  - `backendUsed=nmap`
  - `targetCidrs=["192.168.31.0/24"]`
  - `counts.hostsDiscovered=7`
  - `counts.servicesDiscovered=38`
  - `scanRunId=scan-20260517-035915121`

- `lsm hosts` 当前主机分组输出摘要：
  - `hostCount=11`
  - 前三项示例：
    - `127.0.0.1`，`serviceCount=22`
    - `192.168.31.1`，`serviceCount=3`
    - `192.168.31.105`，`serviceCount=0`

## 结论

- 当前子网 `192.168.31.0/24` 的 `quick` 扫描已经有真实现场证据。
- 扫描结果确实会按主机聚合到 `lsm hosts` 的输出中。
