import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createDefaultManagedBlock,
  detectAgentRuleTargets,
  previewAgentRuleWrite,
  writeAgentRuleBlock
} from "../../src/mcp/agent-rules.js";

const tempRoots: string[] = [];
let originalHome: string | undefined;

beforeEach(() => {
  originalHome = process.env.HOME;
});

afterEach(async () => {
  process.env.HOME = originalHome;
  await Promise.all(
    tempRoots.splice(0).map((rootDir) => rm(rootDir, { recursive: true, force: true }))
  );
});

async function createTempRoot(): Promise<string> {
  const rootDir = await mkdtemp(resolve(tmpdir(), "lsm-agent-rules-"));
  tempRoots.push(rootDir);
  return rootDir;
}

describe("Agent 规则文件处理", () => {
  it("能检测项目级和用户级规则文件，并识别标记块", async () => {
    const rootDir = await createTempRoot();
    process.env.HOME = rootDir;

    await mkdir(resolve(rootDir, ".codex"), { recursive: true });
    await mkdir(resolve(rootDir, ".claude"), { recursive: true });

    await writeFile(
      resolve(rootDir, ".codex", "AGENTS.md"),
      `${createDefaultManagedBlock()}\n`,
      "utf8"
    );
    await writeFile(resolve(rootDir, "AGENTS.md"), "# 项目规则\n", "utf8");
    await writeFile(resolve(rootDir, "CLAUDE.md"), "# Claude 规则\n", "utf8");

    const targets = await detectAgentRuleTargets({ projectPath: rootDir });
    const codexUser = targets.find((item) => item.id === "codex-user");
    const codexProject = targets.find((item) => item.id === "codex-project");
    const claudeProject = targets.find((item) => item.id === "claude-project");

    expect(codexUser?.exists).toBe(true);
    expect(codexUser?.hasManagedBlock).toBe(true);
    expect(codexProject?.exists).toBe(true);
    expect(codexProject?.hasManagedBlock).toBe(false);
    expect(claudeProject?.exists).toBe(true);
  });

  it("预览和写入会保持幂等，并在更新时创建备份", async () => {
    const rootDir = await createTempRoot();
    const targetPath = resolve(rootDir, "AGENTS.md");

    const initialPreview = await previewAgentRuleWrite({
      targetPath,
      createIfMissing: true
    });
    expect(initialPreview.action).toBe("create");
    expect(initialPreview.nextContent).toContain("lsm-mcp:start");

    const firstWrite = await writeAgentRuleBlock({
      targetPath,
      createIfMissing: true
    });
    expect(firstWrite.action).toBe("create");

    const secondPreview = await previewAgentRuleWrite({
      targetPath,
      createIfMissing: true
    });
    expect(secondPreview.action).toBe("unchanged");

    const oldContent = await readFile(targetPath, "utf8");
    await writeFile(
      targetPath,
      oldContent.replace("所有由 agent 启动的本地 Web 服务", "旧规则占位"),
      "utf8"
    );

    const updatePreview = await previewAgentRuleWrite({
      targetPath,
      createIfMissing: true
    });
    expect(updatePreview.action).toBe("update");
    expect(updatePreview.backupPath).not.toBeNull();

    const updateWrite = await writeAgentRuleBlock({
      targetPath,
      createIfMissing: true
    });
    expect(updateWrite.action).toBe("update");
    expect(updateWrite.backupPath).not.toBeNull();

    const finalContent = await readFile(targetPath, "utf8");
    expect(finalContent).toContain("## 本地服务管理");
  });
});
