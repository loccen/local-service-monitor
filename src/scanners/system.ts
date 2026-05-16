import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export interface CommandRunOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
}

export interface CommandRunnerResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export interface CommandRunner {
  run(
    command: string,
    args?: string[],
    options?: CommandRunOptions
  ): Promise<CommandRunnerResult>;
}

export class CommandRunnerError extends Error {
  readonly command: string;
  readonly args: string[];
  readonly stdout: string;
  readonly stderr: string;
  readonly exitCode: number | null;

  constructor(params: {
    command: string;
    args: string[];
    stdout?: string;
    stderr?: string;
    exitCode?: number | null;
    cause?: unknown;
  }) {
    super(
      [
        `命令执行失败: ${params.command}`,
        params.stderr?.trim() || params.stdout?.trim() || "无额外输出"
      ].join(" | "),
      { cause: params.cause }
    );
    this.name = "CommandRunnerError";
    this.command = params.command;
    this.args = params.args;
    this.stdout = params.stdout ?? "";
    this.stderr = params.stderr ?? "";
    this.exitCode = params.exitCode ?? null;
  }
}

export const defaultCommandRunner: CommandRunner = {
  async run(command, args = [], options = {}) {
    try {
      const result = await execFileAsync(command, args, {
        cwd: options.cwd,
        env: options.env,
        timeout: options.timeoutMs,
        encoding: "utf8",
        maxBuffer: 1024 * 1024
      });

      return {
        stdout: result.stdout,
        stderr: result.stderr,
        exitCode: 0
      };
    } catch (error) {
      const cause = error as NodeJS.ErrnoException & {
        code?: string | number;
        stdout?: string;
        stderr?: string;
      };

      throw new CommandRunnerError({
        command,
        args,
        stdout: cause.stdout,
        stderr: cause.stderr,
        exitCode:
          typeof cause.code === "number" ? cause.code : cause.code ? 1 : null,
        cause: error
      });
    }
  }
};

