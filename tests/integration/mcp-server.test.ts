import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { LsmMcpServer } from "../../src/mcp/server.js";

const tempRoots: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempRoots.splice(0).map((rootDir) => rm(rootDir, { recursive: true, force: true }))
  );
});

async function createTempRoot(): Promise<string> {
  const rootDir = await mkdtemp(resolve(tmpdir(), "lsm-mcp-server-"));
  tempRoots.push(rootDir);
  return rootDir;
}

describe("lsm-mcp stdio 调度", () => {
  it("能完成 initialize 和 tools/list", async () => {
    const rootDir = await createTempRoot();
    const server = new LsmMcpServer(rootDir);

    try {
      const initialized = await server.handleRequest({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize"
      });
      expect(initialized?.result).toMatchObject({
        serverInfo: {
          name: "lsm-mcp"
        }
      });

      const listed = await server.handleRequest({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/list"
      });
      const tools = (listed?.result as { tools: Array<{ name: string }> }).tools;
      expect(tools.some((tool) => tool.name === "register_service_intent")).toBe(true);
      expect(tools.some((tool) => tool.name === "write_agent_rule_block")).toBe(true);
    } finally {
      server.close();
    }
  });

  it("能通过 tools/call 执行规则检测", async () => {
    const rootDir = await createTempRoot();
    const server = new LsmMcpServer(rootDir);

    try {
      const response = await server.handleRequest({
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: {
          name: "detect_agent_rules",
          arguments: {
            projectPath: rootDir,
            agent: {
              agentName: "codex",
              agentSessionId: "session-4"
            }
          }
        }
      });

      const result = response?.result as {
        structuredContent: {
          status: string;
          targets: Array<{ id: string }>;
        };
      };

      expect(result.structuredContent.status).toBe("ok");
      expect(result.structuredContent.targets.some((item) => item.id === "codex-project")).toBe(true);
    } finally {
      server.close();
    }
  });
});
