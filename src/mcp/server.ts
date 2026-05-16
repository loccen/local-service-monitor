import { randomUUID } from "node:crypto";
import type { McpCallRecord } from "../core/contracts.js";
import {
  detectAgentRuleTargets,
  previewAgentRuleWrite,
  writeAgentRuleBlock
} from "./agent-rules.js";
import type {
  AgentContext,
  ClaimExistingServiceInput,
  ManagedServiceOperationResult,
  RegisterServiceIntentInput,
  RestartServiceInput,
  ServiceSelector,
  StartServiceInput,
  StopServiceInput
} from "./contracts.js";
import { ManagedServiceManager } from "./managed-service-manager.js";

export interface JsonRpcRequest {
  jsonrpc?: "2.0";
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

const SERVER_INFO = {
  name: "lsm-mcp",
  version: "0.1.0"
};

const TOOLS: McpToolDefinition[] = [
  {
    name: "register_service_intent",
    description: "登记服务意图，不启动进程。",
    inputSchema: serviceRegistrationSchema(false)
  },
  {
    name: "start_service",
    description: "启动受管服务，已在线时返回 already_running。",
    inputSchema: serviceRegistrationSchema(true)
  },
  {
    name: "stop_service",
    description: "停止指定受管服务，仅对已登记服务生效。",
    inputSchema: selectorSchema()
  },
  {
    name: "restart_service",
    description: "重启指定受管服务。",
    inputSchema: {
      type: "object",
      properties: {
        managedServiceId: { type: "string" },
        projectPath: { type: "string" },
        serviceName: { type: "string" },
        command: { type: "string" },
        cwd: { type: "string" },
        desiredPort: { type: "number" },
        url: { type: "string" },
        healthCheckUrl: { type: "string" },
        displayName: { type: "string" },
        env: {
          type: "object",
          additionalProperties: { type: "string" }
        },
        agent: agentSchema()
      }
    }
  },
  {
    name: "list_services",
    description: "列出受管服务和已发现服务。",
    inputSchema: {
      type: "object",
      properties: {}
    }
  },
  {
    name: "get_service_status",
    description: "返回指定受管服务的运行状态。",
    inputSchema: selectorSchema()
  },
  {
    name: "claim_existing_service",
    description: "把已在线进程登记为 LSM 管理对象。",
    inputSchema: {
      ...serviceRegistrationSchema(true),
      properties: {
        ...(serviceRegistrationSchema(true).properties as Record<string, unknown>),
        managedServiceId: { type: "string" },
        pid: { type: "number" },
        actualPort: { type: "number" }
      }
    }
  },
  {
    name: "release_service",
    description: "解除管理关系，不停止进程。",
    inputSchema: selectorSchema()
  },
  {
    name: "detect_agent_rules",
    description: "检测 Codex 与 Claude 的规则文件位置和标记块状态。",
    inputSchema: {
      type: "object",
      properties: {
        projectPath: { type: "string" }
      }
    }
  },
  {
    name: "preview_agent_rule_write",
    description: "预览带标记块的规则写入结果，不修改文件。",
    inputSchema: {
      type: "object",
      properties: {
        targetPath: { type: "string" },
        createIfMissing: { type: "boolean" }
      },
      required: ["targetPath"]
    }
  },
  {
    name: "write_agent_rule_block",
    description: "把 LSM 管理规则写入目标文件，并在必要时创建备份。",
    inputSchema: {
      type: "object",
      properties: {
        targetPath: { type: "string" },
        createIfMissing: { type: "boolean" }
      },
      required: ["targetPath"]
    }
  }
];

export class LsmMcpServer {
  readonly manager: ManagedServiceManager;

  constructor(rootDir = process.env.LSM_ROOT_DIR ?? process.cwd()) {
    this.manager = new ManagedServiceManager({ rootDir });
  }

  close(): void {
    this.manager.close();
  }

  async handleRequest(request: JsonRpcRequest): Promise<JsonRpcResponse | null> {
    if (!request.method) {
      return errorResponse(request.id ?? null, -32600, "缺少 method。");
    }

    if (request.method === "notifications/initialized") {
      return null;
    }

    if (request.method === "initialize") {
      return {
        jsonrpc: "2.0",
        id: request.id ?? null,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: {
            tools: {}
          },
          serverInfo: SERVER_INFO
        }
      };
    }

    if (request.method === "ping") {
      return {
        jsonrpc: "2.0",
        id: request.id ?? null,
        result: {}
      };
    }

    if (request.method === "tools/list") {
      return {
        jsonrpc: "2.0",
        id: request.id ?? null,
        result: {
          tools: TOOLS
        }
      };
    }

    if (request.method !== "tools/call") {
      return errorResponse(request.id ?? null, -32601, `未知方法：${request.method}`);
    }

    const toolName = String(request.params?.name ?? "");
    const args = (request.params?.arguments ?? {}) as Record<string, unknown>;

    try {
      const result = await this.callTool(toolName, args);
      return {
        jsonrpc: "2.0",
        id: request.id ?? null,
        result: buildToolResponse(result)
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "工具调用失败。";
      return {
        jsonrpc: "2.0",
        id: request.id ?? null,
        result: buildToolResponse(
          {
            status: "failed",
            message,
            managedService: null
          },
          true
        )
      };
    }
  }

  private async callTool(
    toolName: string,
    args: Record<string, unknown>
  ): Promise<unknown> {
    const agent = readAgentContext(args);
    let result: unknown;
    let managedServiceId: string | null = null;

    switch (toolName) {
      case "register_service_intent": {
        const operation = await this.manager.registerServiceIntent(
          args as unknown as RegisterServiceIntentInput
        );
        result = operation;
        managedServiceId = operation.managedService?.id ?? null;
        break;
      }
      case "start_service": {
        const operation = await this.manager.startService(
          args as unknown as StartServiceInput
        );
        result = operation;
        managedServiceId = operation.managedService?.id ?? null;
        break;
      }
      case "stop_service": {
        const operation = await this.manager.stopService(
          args as unknown as StopServiceInput
        );
        result = operation;
        managedServiceId = operation.managedService?.id ?? null;
        break;
      }
      case "restart_service": {
        const operation = await this.manager.restartService(
          args as unknown as RestartServiceInput
        );
        result = operation;
        managedServiceId = operation.managedService?.id ?? null;
        break;
      }
      case "list_services": {
        result = await this.manager.listServices();
        break;
      }
      case "get_service_status": {
        const operation = await this.manager.getServiceStatus(
          args as unknown as ServiceSelector
        );
        result = operation;
        managedServiceId = operation.managedService?.id ?? null;
        break;
      }
      case "claim_existing_service": {
        const operation = await this.manager.claimExistingService(
          args as unknown as ClaimExistingServiceInput
        );
        result = operation;
        managedServiceId = operation.managedService?.id ?? null;
        break;
      }
      case "release_service": {
        const operation = await this.manager.releaseService(
          args as unknown as ServiceSelector
        );
        result = operation;
        managedServiceId = operation.managedService?.id ?? null;
        break;
      }
      case "detect_agent_rules": {
        const projectPath = typeof args.projectPath === "string"
          ? args.projectPath
          : process.cwd();
        const targets = await detectAgentRuleTargets({ projectPath });
        const timestamp = new Date().toISOString();

        for (const target of targets) {
          this.manager.dataStore.repositories.agentIntegrations.save({
            id: `${target.agentName}:${target.path}`,
            agentName: target.agentName,
            configPath: target.path,
            status: target.hasManagedBlock ? "configured" : "detected",
            managedBlockHash: target.managedBlockHash,
            lastCheckedAt: timestamp
          });
        }

        result = {
          status: "ok",
          targets
        };
        break;
      }
      case "preview_agent_rule_write": {
        const preview = await previewAgentRuleWrite({
          targetPath: String(args.targetPath),
          createIfMissing: Boolean(args.createIfMissing)
        });
        result = {
          status: "ok",
          preview
        };
        break;
      }
      case "write_agent_rule_block": {
        const writeResult = await writeAgentRuleBlock({
          targetPath: String(args.targetPath),
          createIfMissing: Boolean(args.createIfMissing)
        });
        const detected = await detectAgentRuleTargets({
          projectPath: process.cwd()
        });
        const matched = detected.find((item) => item.path === writeResult.path);
        this.manager.dataStore.repositories.agentIntegrations.save({
          id: `${matched?.agentName ?? "unknown"}:${writeResult.path}`,
          agentName: matched?.agentName ?? "codex",
          configPath: writeResult.path,
          status: writeResult.action === "skip" ? "skipped" : "configured",
          managedBlockHash: writeResult.managedBlockHash,
          lastCheckedAt: new Date().toISOString()
        });
        result = {
          status: "ok",
          result: writeResult
        };
        break;
      }
      default:
        throw new Error(`未知工具：${toolName}`);
    }

    this.saveMcpCall({
      toolName,
      agent,
      managedServiceId,
      args,
      result
    });

    return result;
  }

  private saveMcpCall(input: {
    toolName: string;
    agent: AgentContext;
    managedServiceId: string | null;
    args: Record<string, unknown>;
    result: unknown;
  }): McpCallRecord {
    const sanitizedRequest = sanitizeValue(input.args);
    const resultObject = (
      input.result && typeof input.result === "object"
        ? input.result
        : {}
    ) as Record<string, unknown>;
    const status =
      typeof resultObject.status === "string" ? resultObject.status : "ok";
    const record: McpCallRecord = {
      id: randomUUID(),
      managedServiceId: input.managedServiceId,
      agentName: input.agent.agentName,
      agentSessionId: input.agent.agentSessionId ?? null,
      toolName: input.toolName,
      status: status as McpCallRecord["status"],
      requestSummary: summarizeValue(sanitizedRequest),
      responseSummary: summarizeValue({
        status: resultObject.status ?? "ok",
        message: resultObject.message ?? null
      }),
      responseJson: sanitizeValue(resultObject) as Record<string, unknown>,
      createdAt: new Date().toISOString()
    };

    return this.manager.dataStore.repositories.mcpCallRecords.save(record);
  }
}

function buildToolResponse(
  result: unknown,
  isError = false
): Record<string, unknown> {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(result, null, 2)
      }
    ],
    structuredContent: result,
    isError
  };
}

function errorResponse(
  id: string | number | null,
  code: number,
  message: string,
  data?: unknown
): JsonRpcResponse {
  return {
    jsonrpc: "2.0",
    id,
    error: {
      code,
      message,
      data
    }
  };
}

function agentSchema(): Record<string, unknown> {
  return {
    type: "object",
    properties: {
      agentName: { type: "string" },
      agentSessionId: { type: "string" },
      startedBy: { type: "string" }
    },
    required: ["agentName"]
  };
}

function selectorSchema(): Record<string, unknown> {
  return {
    type: "object",
    properties: {
      managedServiceId: { type: "string" },
      projectPath: { type: "string" },
      serviceName: { type: "string" }
    }
  };
}

function serviceRegistrationSchema(includeManagedServiceId: boolean): Record<string, unknown> {
  const schema: Record<string, unknown> = {
    type: "object",
    properties: {
      projectPath: { type: "string" },
      serviceName: { type: "string" },
      displayName: { type: "string" },
      command: { type: "string" },
      cwd: { type: "string" },
      desiredPort: { type: "number" },
      url: { type: "string" },
      healthCheckUrl: { type: "string" },
      env: {
        type: "object",
        additionalProperties: { type: "string" }
      },
      agent: agentSchema()
    },
    required: ["projectPath", "serviceName", "command", "agent"]
  };

  if (includeManagedServiceId) {
    (schema.properties as Record<string, unknown>).managedServiceId = { type: "string" };
  }

  return schema;
}

function readAgentContext(args: Record<string, unknown>): AgentContext {
  const value = args.agent;

  if (
    value &&
    typeof value === "object" &&
    typeof (value as Record<string, unknown>).agentName === "string"
  ) {
    const agent = value as Record<string, unknown>;
    return {
      agentName: String(agent.agentName),
      agentSessionId: typeof agent.agentSessionId === "string"
        ? agent.agentSessionId
        : null,
      startedBy: typeof agent.startedBy === "string" ? agent.startedBy : null
    };
  }

  return {
    agentName: "unknown",
    agentSessionId: null,
    startedBy: null
  };
}

function sanitizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item));
  }

  if (value && typeof value === "object") {
    const result: Record<string, unknown> = {};

    for (const [key, entry] of Object.entries(value)) {
      if (key === "env" && entry && typeof entry === "object") {
        result.envKeys = Object.keys(entry as Record<string, unknown>).sort();
        continue;
      }

      result[key] = sanitizeValue(entry);
    }

    return result;
  }

  return value;
}

function summarizeValue(value: unknown): string {
  const raw = JSON.stringify(value);
  if (!raw) {
    return "";
  }

  return raw.length > 320 ? `${raw.slice(0, 317)}...` : raw;
}
