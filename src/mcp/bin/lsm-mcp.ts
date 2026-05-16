#!/usr/bin/env node
const payload = {
  name: "lsm-mcp",
  version: "0.1.0",
  status: "pending",
  message: "MCP 工具定义将在后续子任务中补齐。"
};

process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);

