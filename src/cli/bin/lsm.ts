#!/usr/bin/env node
import { Command } from "commander";
import { DEFAULT_PANEL_HOST, DEFAULT_PANEL_PORT } from "../../core/defaults.js";
import { buildRuntimeStatus } from "../../install/index.js";
import { parsePortExpression, runScan } from "../../scanners/index.js";
import { startServer } from "../../server/index.js";

const program = new Command();

program
  .name("lsm")
  .description("本机与局域网 Web 服务自动发现工具")
  .version("0.1.0");

program
  .command("serve")
  .description("启动 REST API 和 Web 面板")
  .option("--host <host>", "监听地址", DEFAULT_PANEL_HOST)
  .option("--port <port>", "监听端口", String(DEFAULT_PANEL_PORT))
  .action(async (options) => {
    const port = Number(options.port);
    await startServer({
      host: options.host,
      port
    });
  });

program
  .command("doctor")
  .description("检查运行环境")
  .action(async () => {
    const status = await buildRuntimeStatus(process.cwd());
    console.log(JSON.stringify(status, null, 2));
  });

program
  .command("scan")
  .description("执行一次扫描并写入本地 SQLite")
  .option("--mode <mode>", "扫描模式", "quick")
  .option("--scanner <scanner>", "扫描后端", "auto")
  .option("--target <cidr...>", "目标 CIDR 或主机地址")
  .option("--ports <ports>", "端口列表，例如 80,443,3000-3010")
  .action(async (options) => {
    const ports = typeof options.ports === "string"
      ? parsePortExpression(options.ports)
      : undefined;
    const result = await runScan({
      mode: options.mode,
      scannerPreference: options.scanner,
      targetCidrs: options.target,
      ports
    });

    console.log(
      JSON.stringify(
        {
          status: result.run.status,
          backendUsed: result.backendUsed,
          fallbackReason: result.fallbackReason,
          targetCidrs: result.targetCidrs,
          ports: result.ports,
          counts: result.run.counts,
          scanRunId: result.run.id
        },
        null,
        2
      )
    );
  });

program
  .command("agents")
  .description("Agent 规则与集成能力待接入")
  .action(() => {
    console.log("Agent 规则管理待接入。");
  });

program
  .command("service")
  .description("受管服务能力待接入")
  .action(() => {
    console.log("受管服务管理待接入。");
  });

await program.parseAsync(process.argv);
