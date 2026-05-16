import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { homedir } from "node:os";

export const LSM_MCP_BLOCK_START = "<!-- lsm-mcp:start -->";
export const LSM_MCP_BLOCK_END = "<!-- lsm-mcp:end -->";

export interface AgentRuleTarget {
  id: string;
  agentName: "codex" | "claude";
  scope: "user" | "project";
  path: string;
  exists: boolean;
  hasManagedBlock: boolean;
  managedBlockHash: string | null;
}

export interface DetectAgentRuleTargetsOptions {
  projectPath?: string;
}

export interface AgentRuleWritePreview {
  path: string;
  exists: boolean;
  action: "create" | "update" | "unchanged" | "skip";
  backupPath: string | null;
  hasManagedBlock: boolean;
  managedBlock: string;
  nextContent: string | null;
}

export interface PreviewAgentRuleWriteInput {
  targetPath: string;
  createIfMissing?: boolean;
  managedBlock?: string;
}

export interface WriteAgentRuleBlockInput extends PreviewAgentRuleWriteInput {}

export interface WriteAgentRuleBlockResult {
  path: string;
  action: "create" | "update" | "unchanged" | "skip";
  backupPath: string | null;
  managedBlockHash: string | null;
}

const DEFAULT_MANAGED_BLOCK_BODY = [
  "## 本地服务管理",
  "",
  "所有由 agent 启动的本地 Web 服务，必须先通过 `lsm-mcp` 注册，再通过 `lsm-mcp` 启动、停止或重启。",
  "",
  "- 启动前调用 `register_service_intent` 或 `list_services` 检查是否已有同项目同服务在运行。",
  "- 启动服务使用 `start_service`，不要直接在后台执行长期运行的 dev server。",
  "- 停止和重启服务使用 `stop_service` / `restart_service`。",
  "- 遇到端口占用时，根据 `register_service_intent` 或 `start_service` 返回的冲突信息、占用服务和 stdout/stderr 摘要，选择换端口重新注册或复用已有服务。",
  "- 只有确认进程由 LSM 管理或用户授权后，才允许停止进程。"
].join("\n");

function hashContent(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}

export function createDefaultManagedBlock(
  body = DEFAULT_MANAGED_BLOCK_BODY
): string {
  return `${LSM_MCP_BLOCK_START}\n${body}\n${LSM_MCP_BLOCK_END}`;
}

async function readOptionalFile(path: string): Promise<string | null> {
  try {
    return await readFile(path, "utf8");
  } catch {
    return null;
  }
}

function upsertManagedBlock(
  source: string,
  managedBlock: string
): { content: string; hasManagedBlock: boolean } {
  const startIndex = source.indexOf(LSM_MCP_BLOCK_START);
  const endIndex = source.indexOf(LSM_MCP_BLOCK_END);

  if (startIndex >= 0 && endIndex > startIndex) {
    const nextContent = `${source.slice(0, startIndex)}${managedBlock}${source.slice(
      endIndex + LSM_MCP_BLOCK_END.length
    )}`;
    return {
      content: normalizeTrailingNewline(nextContent),
      hasManagedBlock: true
    };
  }

  const separator = source.trim().length === 0 ? "" : "\n\n";
  return {
    content: normalizeTrailingNewline(`${source.trimEnd()}${separator}${managedBlock}`),
    hasManagedBlock: false
  };
}

function normalizeTrailingNewline(content: string): string {
  return content.endsWith("\n") ? content : `${content}\n`;
}

export async function detectAgentRuleTargets(
  options: DetectAgentRuleTargetsOptions = {}
): Promise<AgentRuleTarget[]> {
  const projectPath = options.projectPath ?? process.cwd();
  const candidates = [
    {
      id: "codex-user",
      agentName: "codex" as const,
      scope: "user" as const,
      path: resolve(homedir(), ".codex", "AGENTS.md")
    },
    {
      id: "codex-project",
      agentName: "codex" as const,
      scope: "project" as const,
      path: resolve(projectPath, "AGENTS.md")
    },
    {
      id: "claude-project",
      agentName: "claude" as const,
      scope: "project" as const,
      path: resolve(projectPath, "CLAUDE.md")
    },
    {
      id: "claude-user",
      agentName: "claude" as const,
      scope: "user" as const,
      path: resolve(homedir(), ".claude", "CLAUDE.md")
    }
  ];

  const targets: AgentRuleTarget[] = [];

  for (const candidate of candidates) {
    const content = await readOptionalFile(candidate.path);
    const hasManagedBlock =
      content !== null &&
      content.includes(LSM_MCP_BLOCK_START) &&
      content.includes(LSM_MCP_BLOCK_END);

    targets.push({
      ...candidate,
      exists: content !== null,
      hasManagedBlock,
      managedBlockHash: hasManagedBlock && content
        ? hashContent(extractManagedBlock(content) ?? "")
        : null
    });
  }

  return targets;
}

export async function previewAgentRuleWrite(
  input: PreviewAgentRuleWriteInput
): Promise<AgentRuleWritePreview> {
  const managedBlock = input.managedBlock ?? createDefaultManagedBlock();
  const existing = await readOptionalFile(input.targetPath);

  if (existing === null && !input.createIfMissing) {
    return {
      path: input.targetPath,
      exists: false,
      action: "skip",
      backupPath: null,
      hasManagedBlock: false,
      managedBlock,
      nextContent: null
    };
  }

  const baseContent = existing ?? "";
  const next = upsertManagedBlock(baseContent, managedBlock);

  if (existing !== null && normalizeTrailingNewline(existing) === next.content) {
    return {
      path: input.targetPath,
      exists: true,
      action: "unchanged",
      backupPath: null,
      hasManagedBlock: next.hasManagedBlock,
      managedBlock,
      nextContent: next.content
    };
  }

  return {
    path: input.targetPath,
    exists: existing !== null,
    action: existing === null ? "create" : "update",
    backupPath: existing === null
      ? null
      : `${input.targetPath}.lsm-mcp.bak-${new Date().toISOString().replaceAll(":", "-")}`,
    hasManagedBlock: next.hasManagedBlock,
    managedBlock,
    nextContent: next.content
  };
}

export async function writeAgentRuleBlock(
  input: WriteAgentRuleBlockInput
): Promise<WriteAgentRuleBlockResult> {
  const preview = await previewAgentRuleWrite(input);

  if (preview.action === "skip" || preview.action === "unchanged") {
    return {
      path: preview.path,
      action: preview.action,
      backupPath: preview.backupPath,
      managedBlockHash: preview.action === "unchanged"
        ? hashContent(preview.managedBlock)
        : null
    };
  }

  await mkdir(dirname(preview.path), { recursive: true });

  if (preview.exists && preview.backupPath) {
    await mkdir(dirname(preview.backupPath), { recursive: true });
    await copyFile(preview.path, preview.backupPath);
  }

  await writeFile(preview.path, preview.nextContent ?? "", "utf8");

  return {
    path: preview.path,
    action: preview.action,
    backupPath: preview.backupPath,
    managedBlockHash: hashContent(preview.managedBlock)
  };
}

export function extractManagedBlock(content: string): string | null {
  const startIndex = content.indexOf(LSM_MCP_BLOCK_START);
  const endIndex = content.indexOf(LSM_MCP_BLOCK_END);

  if (startIndex < 0 || endIndex < 0 || endIndex <= startIndex) {
    return null;
  }

  return content.slice(startIndex, endIndex + LSM_MCP_BLOCK_END.length);
}
