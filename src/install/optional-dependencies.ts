import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";

export interface InstallCommand {
  command: string;
  args: string[];
  label: string;
}

export interface PromptOptionalNmapInstallOptions {
  platform?: NodeJS.Platform;
  isInteractive?: boolean;
  checkCommandAvailable?: (command: string) => boolean;
  askConfirmation?: (message: string) => Promise<boolean>;
  runInstallCommand?: (command: string, args: string[]) => { status: number | null };
}

export interface OptionalInstallPromptResult {
  installDecision: "accepted" | "declined" | "unknown";
  attempted: boolean;
  installCommand: string | null;
  installSucceeded: boolean;
  note: string | null;
}

function defaultCheckCommandAvailable(command: string): boolean {
  const result = spawnSync(command, ["--version"], {
    stdio: "ignore"
  });
  return result.status === 0;
}

function defaultRunInstallCommand(command: string, args: string[]): { status: number | null } {
  const result = spawnSync(command, args, {
    stdio: "inherit"
  });
  return {
    status: result.status
  };
}

function defaultAskConfirmation(message: string): Promise<boolean> {
  const readline = createInterface({
    input: process.stdin,
    output: process.stdout
  });

  return readline.question(`${message} [y/N] `)
    .then((answer) => {
      const normalized = answer.trim().toLowerCase();
      return normalized === "y" || normalized === "yes";
    })
    .finally(() => readline.close());
}

export function resolveNmapInstallCommand(
  platform: NodeJS.Platform,
  checkCommandAvailable: (command: string) => boolean = defaultCheckCommandAvailable
): InstallCommand | null {
  if (platform === "darwin") {
    return checkCommandAvailable("brew")
      ? {
          command: "brew",
          args: ["install", "nmap"],
          label: "brew install nmap"
        }
      : null;
  }

  if (platform === "linux") {
    if (checkCommandAvailable("apt")) {
      return {
        command: "apt",
        args: ["install", "-y", "nmap"],
        label: "apt install -y nmap"
      };
    }
    if (checkCommandAvailable("dnf")) {
      return {
        command: "dnf",
        args: ["install", "-y", "nmap"],
        label: "dnf install -y nmap"
      };
    }
    if (checkCommandAvailable("pacman")) {
      return {
        command: "pacman",
        args: ["-S", "--noconfirm", "nmap"],
        label: "pacman -S --noconfirm nmap"
      };
    }
    return null;
  }

  if (platform === "win32") {
    if (checkCommandAvailable("winget")) {
      return {
        command: "winget",
        args: ["install", "--id", "Insecure.Nmap", "--accept-package-agreements", "--accept-source-agreements"],
        label: "winget install --id Insecure.Nmap"
      };
    }
    if (checkCommandAvailable("choco")) {
      return {
        command: "choco",
        args: ["install", "nmap", "-y"],
        label: "choco install nmap -y"
      };
    }
    return null;
  }

  return null;
}

export async function promptOptionalNmapInstall(
  options: PromptOptionalNmapInstallOptions = {}
): Promise<OptionalInstallPromptResult> {
  const platform = options.platform ?? process.platform;
  const isInteractive = options.isInteractive
    ?? (Boolean((process.stdin as NodeJS.ReadStream).isTTY) && Boolean((process.stdout as NodeJS.WriteStream).isTTY));

  if (!isInteractive) {
    return {
      installDecision: "declined",
      attempted: false,
      installCommand: null,
      installSucceeded: false,
      note: "当前是非交互环境，跳过可选依赖安装提示。"
    };
  }

  const checkCommandAvailable = options.checkCommandAvailable ?? defaultCheckCommandAvailable;
  const installCommand = resolveNmapInstallCommand(platform, checkCommandAvailable);
  const askConfirmation = options.askConfirmation ?? defaultAskConfirmation;
  const shouldInstall = await askConfirmation("未检测到 nmap。是否现在尝试安装这个可选增强依赖？");

  if (!shouldInstall) {
    return {
      installDecision: "declined",
      attempted: false,
      installCommand: installCommand?.label ?? null,
      installSucceeded: false,
      note: "已记录为暂不安装，后续仍会使用内置扫描器。"
    };
  }

  if (!installCommand) {
    return {
      installDecision: "accepted",
      attempted: false,
      installCommand: null,
      installSucceeded: false,
      note: "当前平台没有可直接调用的包管理器，请手动安装 nmap。"
    };
  }

  const runInstallCommand = options.runInstallCommand ?? defaultRunInstallCommand;
  const result = runInstallCommand(installCommand.command, installCommand.args);
  const installSucceeded = result.status === 0;

  return {
    installDecision: "accepted",
    attempted: true,
    installCommand: installCommand.label,
    installSucceeded,
    note: installSucceeded
      ? "nmap 安装命令执行完成。"
      : "nmap 安装命令执行失败，将继续使用内置扫描器。"
  };
}
