import { describe, expect, it, vi } from "vitest";
import {
  promptOptionalNmapInstall,
  resolveNmapInstallCommand
} from "../../src/install/optional-dependencies.js";

describe("可选依赖安装提示", () => {
  it("会为 macOS 选择 brew 安装命令", () => {
    const command = resolveNmapInstallCommand("darwin", (value) => value === "brew");

    expect(command).toEqual({
      command: "brew",
      args: ["install", "nmap"],
      label: "brew install nmap"
    });
  });

  it("会在 Windows 上优先选择 winget", () => {
    const command = resolveNmapInstallCommand("win32", (value) => value === "winget" || value === "choco");

    expect(command).toEqual({
      command: "winget",
      args: ["install", "--id", "Insecure.Nmap", "--accept-package-agreements", "--accept-source-agreements"],
      label: "winget install --id Insecure.Nmap"
    });
  });

  it("非交互环境会跳过安装提示并记为 declined", async () => {
    await expect(promptOptionalNmapInstall({
      isInteractive: false
    })).resolves.toMatchObject({
      installDecision: "declined",
      attempted: false,
      installSucceeded: false
    });
  });

  it("用户拒绝时不会执行安装命令", async () => {
    const runInstallCommand = vi.fn(() => ({ status: 0 }));

    await expect(promptOptionalNmapInstall({
      platform: "darwin",
      isInteractive: true,
      checkCommandAvailable: () => true,
      askConfirmation: async () => false,
      runInstallCommand
    })).resolves.toMatchObject({
      installDecision: "declined",
      attempted: false,
      installCommand: "brew install nmap"
    });

    expect(runInstallCommand).not.toHaveBeenCalled();
  });

  it("用户接受后会执行安装命令并记为 accepted", async () => {
    const runInstallCommand = vi.fn(() => ({ status: 0 }));

    await expect(promptOptionalNmapInstall({
      platform: "darwin",
      isInteractive: true,
      checkCommandAvailable: () => true,
      askConfirmation: async () => true,
      runInstallCommand
    })).resolves.toMatchObject({
      installDecision: "accepted",
      attempted: true,
      installCommand: "brew install nmap",
      installSucceeded: true
    });

    expect(runInstallCommand).toHaveBeenCalledWith("brew", ["install", "nmap"]);
  });

  it("用户接受但没有可用包管理器时会提示手动安装", async () => {
    await expect(promptOptionalNmapInstall({
      platform: "linux",
      isInteractive: true,
      checkCommandAvailable: () => false,
      askConfirmation: async () => true
    })).resolves.toMatchObject({
      installDecision: "accepted",
      attempted: false,
      installCommand: null,
      installSucceeded: false
    });
  });
});
