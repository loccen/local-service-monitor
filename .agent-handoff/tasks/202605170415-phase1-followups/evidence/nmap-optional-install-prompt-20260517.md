# nmap 可交互安装提示验证（2026-05-17）

## 目标

- 验证 `scripts/postinstall.mjs` 在交互 TTY 中检测不到 `nmap` 时，会提示用户是否安装。
- 验证用户拒绝后不会阻断执行，并会把 `installDecision=declined` 写入 SQLite。

## 执行方式

1. 创建临时包目录，复制一份 `scripts/postinstall.mjs`，并把 `dist/` 链接进去。
2. 用裁剪过的 `PATH` 隐掉 `nmap`，在 TTY 中执行：

```bash
env PATH="/Users/loccen/.nvm/versions/node/v22.14.0/bin:/usr/bin:/bin" node scripts/postinstall.mjs
```

3. 在提示出现后输入 `n`。
4. 读取该临时目录下 `.data/lsm.sqlite` 的 `environmentChecks`。

## 结果

- 终端实际出现提示：

```text
未检测到 nmap。是否现在尝试安装这个可选增强依赖？ [y/N]
```

- 输入 `n` 后，脚本继续完成，没有中断执行。
- 脚本输出：
  - `已记录为暂不安装，后续仍会使用内置扫描器。`
  - `未检测到 nmap，后续将使用内置扫描器。`
- SQLite 中写入结果：
  - `dependencyName=nmap`
  - `available=false`
  - `installDecision=declined`

## 结论

- `docs/npm-installation.md` 中“可交互 TTY 下提示是否安装 `nmap`、用户拒绝后不阻断安装”的行为已经有真实现场证据。
