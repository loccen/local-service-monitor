import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { Command } from "commander";
import { DEFAULT_PANEL_HOST, DEFAULT_PANEL_PORT } from "../core/defaults.js";
import type { Service } from "../core/contracts.js";
import type { RestartServiceInput, StartServiceInput, StopServiceInput } from "../mcp/contracts.js";
import { startServer } from "../server/index.js";
import { LsmRuntime, type LsmRuntimeOperations } from "../server/runtime.js";
import { parsePortExpression } from "../scanners/index.js";
import { runMcpStdioServer } from "./mcp-stdio.js";

interface CreateProgramOptions {
  rootDir?: string;
  runtime?: LsmRuntimeOperations;
  stdout?: NodeJS.WritableStream;
  stderr?: NodeJS.WritableStream;
  stdin?: NodeJS.ReadableStream;
}

interface ServiceCommandOptions {
  name?: string;
  serviceId?: string;
  projectPath?: string;
  cwd?: string;
  displayName?: string;
  port?: string;
  url?: string;
  healthCheckUrl?: string;
  agentName?: string;
  agentSessionId?: string;
  startedBy?: string;
  env?: string[];
}

type ExportFormat = "json" | "csv";

const SERVICE_EXPORT_FIELDS = [
  "id",
  "hostAddress",
  "port",
  "protocol",
  "url",
  "displayName",
  "title",
  "serviceType",
  "statusCode",
  "lastStatus",
  "managedBy",
  "serviceName",
  "projectPath",
  "processName",
  "processId",
  "firstSeen",
  "lastSeen",
  "lastOpenedAt"
] as const;

function writeJson(stream: NodeJS.WritableStream, payload: unknown): void {
  stream.write(`${JSON.stringify(payload, null, 2)}\n`);
}

function writeCsv(
  stream: NodeJS.WritableStream,
  headers: readonly string[],
  rows: Array<Record<string, string | number | null>>
): void {
  const lines = [
    headers.join(","),
    ...rows.map((row) =>
      headers.map((header) => escapeCsvValue(row[header] ?? null)).join(",")
    )
  ];
  stream.write(`${lines.join("\n")}\n`);
}

function escapeCsvValue(value: string | number | null): string {
  if (value === null) {
    return "";
  }

  const normalized = String(value);

  if (!/[",\n]/.test(normalized)) {
    return normalized;
  }

  return `"${normalized.replaceAll("\"", "\"\"")}"`;
}

function toServiceExportRow(
  service: Service
): Record<(typeof SERVICE_EXPORT_FIELDS)[number], string | number | null> {
  return {
    id: service.id,
    hostAddress: service.hostAddress,
    port: service.port,
    protocol: service.protocol,
    url: service.url,
    displayName: service.displayName,
    title: service.title,
    serviceType: service.serviceType,
    statusCode: service.statusCode,
    lastStatus: service.lastStatus,
    managedBy: service.managedBy,
    serviceName: service.serviceName,
    projectPath: service.projectPath,
    processName: service.processName,
    processId: service.processId,
    firstSeen: service.firstSeen,
    lastSeen: service.lastSeen,
    lastOpenedAt: service.lastOpenedAt
  };
}

function parseExportFormat(value: string): ExportFormat {
  if (value === "json" || value === "csv") {
    return value;
  }

  throw new Error("export 仅支持 json 或 csv。");
}

function parseEnvEntries(entries: string[] | undefined): Record<string, string> | undefined {
  if (!entries || entries.length === 0) {
    return undefined;
  }

  const env: Record<string, string> = {};

  for (const entry of entries) {
    const separatorIndex = entry.indexOf("=");
    if (separatorIndex <= 0) {
      continue;
    }

    const key = entry.slice(0, separatorIndex).trim();
    const value = entry.slice(separatorIndex + 1);
    if (key.length > 0) {
      env[key] = value;
    }
  }

  return Object.keys(env).length > 0 ? env : undefined;
}

function requireCommand(commandParts: string[]): string {
  const command = commandParts.join(" ").trim();

  if (command.length === 0) {
    throw new Error("请在 -- 后提供要启动的命令。");
  }

  return command;
}

function parsePort(value: string | undefined): number | null | undefined {
  if (typeof value !== "string" || value.trim().length === 0) {
    return undefined;
  }

  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error("端口必须是正整数。");
  }

  return parsed;
}

function buildAgentContext(options: ServiceCommandOptions) {
  return {
    agentName: options.agentName ?? "cli",
    agentSessionId: options.agentSessionId ?? null,
    startedBy: options.startedBy ?? "lsm-cli"
  };
}

function buildStartInput(
  rootDir: string,
  options: ServiceCommandOptions,
  commandParts: string[]
): StartServiceInput {
  const projectPath = resolve(options.projectPath ?? process.cwd());

  return {
    projectPath,
    serviceName: options.name?.trim() || "service",
    displayName: options.displayName ?? null,
    command: requireCommand(commandParts),
    cwd: resolve(options.cwd ?? projectPath),
    env: parseEnvEntries(options.env),
    desiredPort: parsePort(options.port),
    url: options.url ?? null,
    healthCheckUrl: options.healthCheckUrl ?? null,
    agent: buildAgentContext(options)
  };
}

function buildStopInput(options: ServiceCommandOptions, serviceId?: string): StopServiceInput {
  return {
    managedServiceId: serviceId ?? options.serviceId,
    projectPath: options.projectPath ? resolve(options.projectPath) : undefined,
    serviceName: options.name?.trim()
  };
}

function buildRestartInput(
  options: ServiceCommandOptions,
  serviceId: string | undefined,
  commandParts: string[]
): RestartServiceInput {
  const stopInput = buildStopInput(options, serviceId);

  return {
    ...stopInput,
    command: commandParts.length > 0 ? commandParts.join(" ").trim() : undefined,
    cwd: options.cwd ? resolve(options.cwd) : undefined,
    env: parseEnvEntries(options.env),
    desiredPort: parsePort(options.port),
    url: options.url,
    healthCheckUrl: options.healthCheckUrl,
    displayName: options.displayName,
    agent: buildAgentContext(options)
  };
}

async function confirm(message: string, stdin: NodeJS.ReadableStream, stdout: NodeJS.WritableStream): Promise<boolean> {
  const interactive =
    Boolean((stdin as NodeJS.ReadStream).isTTY) &&
    Boolean((stdout as NodeJS.WriteStream).isTTY);

  if (!interactive) {
    return false;
  }

  const readline = createInterface({
    input: stdin,
    output: stdout
  });

  try {
    const answer = (await readline.question(`${message} [y/N] `)).trim().toLowerCase();
    return answer === "y" || answer === "yes";
  } finally {
    readline.close();
  }
}

export function createProgram(options: CreateProgramOptions = {}): Command {
  const rootDir = options.rootDir ?? process.cwd();
  const runtime = options.runtime ?? new LsmRuntime(rootDir);
  const stdout = options.stdout ?? process.stdout;
  const stderr = options.stderr ?? process.stderr;
  const stdin = options.stdin ?? process.stdin;
  const program = new Command();
  program.enablePositionalOptions();

  program
    .name("lsm")
    .description("本机与局域网 Web 服务自动发现工具")
    .version("0.1.0");

  program
    .command("serve")
    .description("启动 REST API 和 Web 面板")
    .option("--host <host>", "监听地址", DEFAULT_PANEL_HOST)
    .option("--port <port>", "监听端口", String(DEFAULT_PANEL_PORT))
    .action(async (commandOptions) => {
      const port = Number(commandOptions.port);
      await startServer({
        host: commandOptions.host,
        port,
        rootDir
      });
    });

  program
    .command("scan")
    .description("执行一次扫描并写入本地 SQLite")
    .option("--mode <mode>", "扫描模式", "quick")
    .option("--scanner <scanner>", "扫描后端", "auto")
    .option("--target <cidr...>", "目标 CIDR 或主机地址")
    .option("--ports <ports>", "端口列表，例如 80,443,3000-3010")
    .action(async (commandOptions) => {
      const ports = typeof commandOptions.ports === "string"
        ? parsePortExpression(commandOptions.ports)
        : undefined;
      const result = await runtime.runScan({
        mode: commandOptions.mode,
        scannerPreference: commandOptions.scanner,
        targetCidrs: commandOptions.target,
        ports
      });

      writeJson(stdout, {
        status: result.run.status,
        backendUsed: result.backendUsed,
        fallbackReason: result.fallbackReason,
        targetCidrs: result.targetCidrs,
        ports: result.ports,
        counts: result.run.counts,
        scanRunId: result.run.id
      });
    });

  program
    .command("doctor")
    .description("检查运行环境")
    .action(async () => {
      writeJson(stdout, await runtime.runDoctor());
    });

  program
    .command("hosts")
    .description("按主机输出发现结果")
    .action(async () => {
      writeJson(stdout, await runtime.listHosts());
    });

  program
    .command("services")
    .description("按服务输出发现结果")
    .action(async () => {
      writeJson(stdout, await runtime.listServices());
    });

  program
    .command("export")
    .description("导出发现结果")
    .option("--format <format>", "导出格式：json 或 csv", "json")
    .action(async (commandOptions: { format: string }) => {
      const format = parseExportFormat(commandOptions.format);

      if (format === "json") {
        const [{ hosts }, { services }] = await Promise.all([
          runtime.listHosts(),
          runtime.listServices()
        ]);
        writeJson(stdout, { hosts, services });
        return;
      }

      const { services } = await runtime.listServices();
      writeCsv(stdout, SERVICE_EXPORT_FIELDS, services.map((service) => toServiceExportRow(service)));
    });

  program
    .command("mcp")
    .description("启动 lsm-mcp 标准输入输出服务")
    .action(async () => {
      await runMcpStdioServer(rootDir);
    });

  const agents = program.command("agents").description("管理 agent 规则");

  agents
    .command("detect")
    .description("检测 Codex 与 Claude 规则文件位置")
    .option("--project-path <path>", "项目根目录", rootDir)
    .action(async (commandOptions) => {
      writeJson(stdout, await runtime.detectAgents(resolve(commandOptions.projectPath)));
    });

  agents
    .command("doctor")
    .description("检查规则是否存在以及是否已写入 LSM 管理块")
    .option("--project-path <path>", "项目根目录", rootDir)
    .action(async (commandOptions) => {
      writeJson(stdout, await runtime.detectAgents(resolve(commandOptions.projectPath)));
    });

  agents
    .command("install-rules")
    .description("向规则文件写入 LSM 管理块")
    .option("--project-path <path>", "项目根目录", rootDir)
    .option("--target <ids>", "逗号分隔的目标 id，例如 codex-user,codex-project")
    .option("--create-if-missing", "目标文件不存在时允许创建", false)
    .option("--yes", "跳过确认", false)
    .action(async (commandOptions) => {
      const detected = await runtime.detectAgents(resolve(commandOptions.projectPath));
      const targetIds = typeof commandOptions.target === "string"
        ? commandOptions.target.split(",").map((item: string) => item.trim()).filter(Boolean)
        : undefined;
      const selected = targetIds?.length
        ? detected.agents.filter((agent) => targetIds.includes(agent.id))
        : detected.agents.filter((agent) => agent.exists || commandOptions.createIfMissing);

      if (selected.length === 0) {
        throw new Error("没有可写入的目标文件。");
      }

      if (!commandOptions.yes) {
        const ok = await confirm(
          `将写入 ${selected.length} 个规则文件：${selected.map((item) => item.path).join("、")}。是否继续？`,
          stdin,
          stdout
        );

        if (!ok) {
          throw new Error("用户取消写入。");
        }
      }

      writeJson(
        stdout,
        await runtime.installAgentRules({
          projectPath: resolve(commandOptions.projectPath),
          targetIds: selected.map((item) => item.id),
          createIfMissing: Boolean(commandOptions.createIfMissing)
        })
      );
    });

  const service = program.command("service").description("管理受管服务");
  service.enablePositionalOptions();

  service
    .command("start")
    .description("登记并启动服务")
    .allowUnknownOption()
    .passThroughOptions()
    .argument("[command...]", "用于启动服务的命令")
    .requiredOption("--name <name>", "服务名")
    .option("--project-path <path>", "项目目录", process.cwd())
    .option("--cwd <path>", "命令工作目录")
    .option("--display-name <name>", "显示名称")
    .option("--port <port>", "期望端口")
    .option("--url <url>", "服务 URL")
    .option("--health-check-url <url>", "健康检查 URL")
    .option("--env <entry...>", "环境变量，格式 KEY=VALUE")
    .option("--agent-name <name>", "记录来源 agent 名称", "cli")
    .option("--agent-session-id <id>", "记录来源 session id")
    .option("--started-by <name>", "启动者")
    .action(async (commandParts: string[], commandOptions: ServiceCommandOptions) => {
      writeJson(stdout, await runtime.startManagedService(buildStartInput(rootDir, commandOptions, commandParts)));
    });

  service
    .command("stop")
    .description("停止受管服务")
    .argument("[serviceId]", "受管服务 id")
    .option("--service-id <id>", "受管服务 id")
    .option("--project-path <path>", "项目目录")
    .option("--name <name>", "服务名")
    .action(async (serviceId: string | undefined, commandOptions: ServiceCommandOptions) => {
      const input = buildStopInput(commandOptions, serviceId);
      if (!input.managedServiceId && !(input.projectPath && input.serviceName)) {
        throw new Error("请提供 serviceId，或同时提供 --project-path 与 --name。");
      }

      writeJson(stdout, await runtime.stopManagedService(input));
    });

  service
    .command("restart")
    .description("重启受管服务")
    .allowUnknownOption()
    .passThroughOptions()
    .argument("[serviceId]", "受管服务 id")
    .argument("[command...]", "可选的新启动命令")
    .option("--service-id <id>", "受管服务 id")
    .option("--project-path <path>", "项目目录")
    .option("--name <name>", "服务名")
    .option("--cwd <path>", "命令工作目录")
    .option("--display-name <name>", "显示名称")
    .option("--port <port>", "期望端口")
    .option("--url <url>", "服务 URL")
    .option("--health-check-url <url>", "健康检查 URL")
    .option("--env <entry...>", "环境变量，格式 KEY=VALUE")
    .option("--agent-name <name>", "记录来源 agent 名称", "cli")
    .option("--agent-session-id <id>", "记录来源 session id")
    .option("--started-by <name>", "启动者")
    .action(
      async (
        serviceId: string | undefined,
        commandParts: string[],
        commandOptions: ServiceCommandOptions
      ) => {
        const input = buildRestartInput(commandOptions, serviceId, commandParts);
        if (!input.managedServiceId && !(input.projectPath && input.serviceName)) {
          throw new Error("请提供 serviceId，或同时提供 --project-path 与 --name。");
        }

        writeJson(stdout, await runtime.restartManagedService(input));
      }
    );

  program.exitOverride((error) => {
    throw error;
  });
  program.configureOutput({
    writeErr: (message) => {
      stderr.write(message);
    },
    writeOut: (message) => {
      stdout.write(message);
    }
  });

  return program;
}
