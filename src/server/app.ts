import { existsSync } from "node:fs";
import { resolve } from "node:path";
import express from "express";
import { LsmRuntime, type LsmRuntimeOperations } from "./runtime.js";

function parseStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  return value.filter((item): item is string => typeof item === "string");
}

function parseNumberArray(value: unknown): number[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const numbers = value
    .map((item) => Number(item))
    .filter((item) => Number.isInteger(item) && item > 0);

  return numbers.length > 0 ? numbers : undefined;
}

function parsePositiveInteger(value: unknown): number | undefined {
  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed <= 0) {
    return undefined;
  }

  return parsed;
}

function parseOptionalString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function parseNullableString(value: unknown): string | null | undefined {
  if (value === null) {
    return null;
  }

  return typeof value === "string" ? value : undefined;
}

function parseEnvRecord(value: unknown): Record<string, string> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }

  const result: Record<string, string> = {};

  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === "string") {
      result[key] = entry;
    }
  }

  return Object.keys(result).length > 0 ? result : undefined;
}

function parseAgentContext(value: unknown) {
  const defaultAgent = {
    agentName: "rest-api",
    agentSessionId: null,
    startedBy: "lsm-rest"
  };

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return defaultAgent;
  }

  const agent = value as Record<string, unknown>;
  return {
    agentName: typeof agent.agentName === "string" ? agent.agentName : defaultAgent.agentName,
    agentSessionId: typeof agent.agentSessionId === "string" ? agent.agentSessionId : null,
    startedBy: typeof agent.startedBy === "string" ? agent.startedBy : defaultAgent.startedBy
  };
}

function sendInvalidRequest(response: express.Response, message: string): void {
  response.status(400).json({
    status: "invalid_request",
    message
  });
}

function sendNotFound(response: express.Response, message: string): void {
  response.status(404).json({
    status: "not_found",
    message
  });
}

export function createServerApp(
  rootDir = process.cwd(),
  runtime: LsmRuntimeOperations = new LsmRuntime(rootDir)
) {
  const app = express();
  const webDistDir = resolve(rootDir, "dist/web");

  app.use(express.json());

  app.get("/api/health", (_request, response) => {
    response.json({
      status: "ok"
    });
  });

  app.get("/api/runtime/status", async (_request, response, next) => {
    try {
      response.json(await runtime.getRuntimeStatus());
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/config", async (_request, response, next) => {
    try {
      response.json(await runtime.getConfig());
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/config", async (request, response, next) => {
    try {
      const body = request.body ?? {};
      const scannerBackendPreference = parseOptionalString(body.scannerBackendPreference);

      if (
        scannerBackendPreference !== undefined &&
        scannerBackendPreference !== "auto" &&
        scannerBackendPreference !== "nmap" &&
        scannerBackendPreference !== "builtin"
      ) {
        sendInvalidRequest(response, "scannerBackendPreference 必须是 auto、nmap 或 builtin。");
        return;
      }

      const defaultPorts = body.defaultPorts === undefined
        ? undefined
        : parseNumberArray(body.defaultPorts);

      if (body.defaultPorts !== undefined && !defaultPorts) {
        sendInvalidRequest(response, "defaultPorts 必须是正整数数组。");
        return;
      }

      const numericFields = {
        quickScanIntervalSeconds: body.quickScanIntervalSeconds,
        uiRefreshIntervalSeconds: body.uiRefreshIntervalSeconds,
        tcpConnectTimeoutMs: body.tcpConnectTimeoutMs,
        httpRequestTimeoutMs: body.httpRequestTimeoutMs,
        lanConcurrency: body.lanConcurrency
      };

      for (const [key, value] of Object.entries(numericFields)) {
        if (value !== undefined && parsePositiveInteger(value) === undefined) {
          sendInvalidRequest(response, `${key} 必须是正整数。`);
          return;
        }
      }

      response.json(await runtime.updateConfig({
        activeCidr: parseOptionalString(body.activeCidr),
        scannerBackendPreference:
          scannerBackendPreference === "auto" ||
          scannerBackendPreference === "nmap" ||
          scannerBackendPreference === "builtin"
            ? scannerBackendPreference
            : undefined,
        quickScanIntervalSeconds: parsePositiveInteger(body.quickScanIntervalSeconds),
        uiRefreshIntervalSeconds: parsePositiveInteger(body.uiRefreshIntervalSeconds),
        defaultPorts,
        tcpConnectTimeoutMs: parsePositiveInteger(body.tcpConnectTimeoutMs),
        httpRequestTimeoutMs: parsePositiveInteger(body.httpRequestTimeoutMs),
        lanConcurrency: parsePositiveInteger(body.lanConcurrency)
      }));
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/hosts", async (_request, response, next) => {
    try {
      response.json(await runtime.listHosts());
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/hosts/:address", async (request, response, next) => {
    try {
      const host = await runtime.getHost(request.params.address);

      if (!host) {
        sendNotFound(response, "未找到主机。");
        return;
      }

      response.json({ host });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/services", async (_request, response, next) => {
    try {
      response.json(await runtime.listServices());
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/services/:id", async (request, response, next) => {
    try {
      const body = request.body ?? {};
      const iconSource = parseOptionalString(body.iconSource);

      if (
        iconSource !== undefined &&
        iconSource !== "auto" &&
        iconSource !== "custom" &&
        iconSource !== "none"
      ) {
        sendInvalidRequest(response, "iconSource 必须是 auto、custom 或 none。");
        return;
      }

      const service = await runtime.updateService(request.params.id, {
        displayName: parseNullableString(body.displayName),
        iconUrl: parseNullableString(body.iconUrl),
        iconSource: iconSource as "auto" | "custom" | "none" | undefined
      });

      if (!service) {
        sendNotFound(response, "未找到服务。");
        return;
      }

      response.json({ service });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/services/:id/icon-upload", async (request, response, next) => {
    try {
      const dataUrl = parseOptionalString(request.body?.dataUrl);

      if (!dataUrl?.startsWith("data:")) {
        sendInvalidRequest(response, "上传图标时必须提供 dataUrl。");
        return;
      }

      const result = await runtime.uploadServiceIcon(request.params.id, dataUrl);

      if (!result) {
        sendNotFound(response, "未找到服务。");
        return;
      }

      response.status(201).json(result);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/services/:id/icon-sync-auto", async (request, response, next) => {
    try {
      const service = await runtime.syncServiceAutoIcon(request.params.id);

      if (!service) {
        sendNotFound(response, "未找到服务。");
        return;
      }

      response.json({ service });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/services/:id/open", async (request, response, next) => {
    try {
      const result = await runtime.openService(request.params.id);

      if (!result) {
        sendNotFound(response, "未找到服务。");
        return;
      }

      response.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/groups", async (_request, response, next) => {
    try {
      response.json(await runtime.listGroups());
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/groups", async (request, response, next) => {
    try {
      const name = parseOptionalString(request.body?.name)?.trim();

      if (!name) {
        sendInvalidRequest(response, "创建分组时必须提供 name。");
        return;
      }

      response.status(201).json({
        group: await runtime.createGroup({
          name,
          description: parseNullableString(request.body?.description)
        })
      });
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/groups/:id", async (request, response, next) => {
    try {
      const group = await runtime.updateGroup(request.params.id, {
        name: parseOptionalString(request.body?.name)?.trim(),
        description: parseNullableString(request.body?.description)
      });

      if (!group) {
        sendNotFound(response, "未找到分组。");
        return;
      }

      response.json({ group });
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/groups/:id", async (request, response, next) => {
    try {
      const deleted = await runtime.deleteGroup(request.params.id);

      if (!deleted) {
        sendNotFound(response, "未找到分组。");
        return;
      }

      response.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/groups/:id/services", async (request, response, next) => {
    try {
      const serviceId = parseOptionalString(request.body?.serviceId);

      if (!serviceId) {
        sendInvalidRequest(response, "加入分组时必须提供 serviceId。");
        return;
      }

      const group = await runtime.addServiceToGroup(request.params.id, serviceId);

      if (!group) {
        sendNotFound(response, "未找到分组或服务。");
        return;
      }

      response.json({ group });
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/groups/:id/services/:serviceId", async (request, response, next) => {
    try {
      const group = await runtime.removeServiceFromGroup(
        request.params.id,
        request.params.serviceId
      );

      if (!group) {
        sendNotFound(response, "未找到分组。");
        return;
      }

      response.json({ group });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/managed-services", async (_request, response, next) => {
    try {
      response.json(await runtime.listManagedServices());
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/managed-services/:id", async (request, response, next) => {
    try {
      const detail = await runtime.getManagedService(request.params.id);

      if (!detail) {
        sendNotFound(response, "未找到受管服务。");
        return;
      }

      response.json(detail);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/managed-services/:id/logs", async (request, response, next) => {
    try {
      const maxLines = request.query.maxLines === undefined
        ? undefined
        : parsePositiveInteger(request.query.maxLines);
      const maxBytes = request.query.maxBytes === undefined
        ? undefined
        : parsePositiveInteger(request.query.maxBytes);

      if (
        (request.query.maxLines !== undefined && maxLines === undefined) ||
        (request.query.maxBytes !== undefined && maxBytes === undefined)
      ) {
        sendInvalidRequest(response, "maxLines 和 maxBytes 必须是正整数。");
        return;
      }

      const logs = await runtime.getManagedServiceLogs(request.params.id, {
        maxLines,
        maxBytes
      });

      if (!logs) {
        sendNotFound(response, "未找到受管服务。");
        return;
      }

      response.json(logs);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/icon-assets/:id/content", async (request, response, next) => {
    try {
      const asset = await runtime.getIconAssetContent(request.params.id);

      if (!asset) {
        sendNotFound(response, "未找到图标资源。");
        return;
      }

      response.type(asset.asset.mimeType);
      response.send(asset.bytes);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/managed-services", async (request, response, next) => {
    try {
      const projectPath = parseOptionalString(request.body?.projectPath);
      const serviceName = parseOptionalString(request.body?.serviceName)?.trim();
      const command = parseOptionalString(request.body?.command)?.trim();

      if (!projectPath || !serviceName || !command) {
        sendInvalidRequest(response, "projectPath、serviceName 和 command 必须提供。");
        return;
      }

      const desiredPort = request.body?.desiredPort === undefined
        ? undefined
        : Number(request.body.desiredPort);

      response.status(201).json(
        await runtime.registerManagedService({
          projectPath,
          serviceName,
          displayName: parseNullableString(request.body?.displayName),
          command,
          cwd: parseOptionalString(request.body?.cwd),
          desiredPort: Number.isFinite(desiredPort) ? desiredPort : undefined,
          url: parseNullableString(request.body?.url),
          healthCheckUrl: parseNullableString(request.body?.healthCheckUrl),
          env: parseEnvRecord(request.body?.env),
          agent: parseAgentContext(request.body?.agent)
        })
      );
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/managed-services/:id/start", async (request, response, next) => {
    try {
      const detail = await runtime.getManagedService(request.params.id);

      if (!detail) {
        sendNotFound(response, "未找到受管服务。");
        return;
      }

      const desiredPort = request.body?.desiredPort === undefined
        ? detail.managedService.desiredPort
        : Number(request.body.desiredPort);

      response.json(
        await runtime.startManagedService({
          managedServiceId: request.params.id,
          projectPath: detail.managedService.projectPath,
          serviceName: detail.managedService.serviceName,
          displayName: parseNullableString(request.body?.displayName) ?? detail.managedService.displayName,
          command: parseOptionalString(request.body?.command)?.trim() ?? detail.managedService.command,
          cwd: parseOptionalString(request.body?.cwd) ?? detail.managedService.cwd,
          desiredPort: Number.isFinite(desiredPort) ? desiredPort : detail.managedService.desiredPort,
          url: parseNullableString(request.body?.url) ?? detail.managedService.url,
          healthCheckUrl:
            parseNullableString(request.body?.healthCheckUrl) ?? detail.managedService.healthCheckUrl,
          env: parseEnvRecord(request.body?.env),
          agent: parseAgentContext(request.body?.agent)
        })
      );
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/managed-services/:id/stop", async (request, response, next) => {
    try {
      response.json(await runtime.stopManagedService({
        managedServiceId: request.params.id
      }));
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/managed-services/:id/restart", async (request, response, next) => {
    try {
      const detail = await runtime.getManagedService(request.params.id);

      if (!detail) {
        sendNotFound(response, "未找到受管服务。");
        return;
      }

      const desiredPort = request.body?.desiredPort === undefined
        ? detail.managedService.desiredPort
        : Number(request.body.desiredPort);

      response.json(
        await runtime.restartManagedService({
          managedServiceId: request.params.id,
          projectPath: detail.managedService.projectPath,
          serviceName: detail.managedService.serviceName,
          displayName: parseNullableString(request.body?.displayName) ?? detail.managedService.displayName,
          command: parseOptionalString(request.body?.command)?.trim(),
          cwd: parseOptionalString(request.body?.cwd),
          desiredPort: Number.isFinite(desiredPort) ? desiredPort : detail.managedService.desiredPort,
          url: parseNullableString(request.body?.url),
          healthCheckUrl: parseNullableString(request.body?.healthCheckUrl),
          env: parseEnvRecord(request.body?.env),
          agent: parseAgentContext(request.body?.agent)
        })
      );
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/managed-services/:id/claim", async (request, response, next) => {
    try {
      const detail = await runtime.getManagedService(request.params.id);

      if (!detail) {
        sendNotFound(response, "未找到受管服务。");
        return;
      }

      const pid = request.body?.pid === undefined ? undefined : Number(request.body.pid);
      const actualPort = request.body?.actualPort === undefined
        ? detail.managedService.actualPort
        : Number(request.body.actualPort);
      const desiredPort = request.body?.desiredPort === undefined
        ? detail.managedService.desiredPort
        : Number(request.body.desiredPort);

      response.json(
        await runtime.claimManagedService({
          managedServiceId: request.params.id,
          projectPath: detail.managedService.projectPath,
          serviceName: detail.managedService.serviceName,
          displayName: parseNullableString(request.body?.displayName) ?? detail.managedService.displayName,
          command: parseOptionalString(request.body?.command)?.trim() ?? detail.managedService.command,
          cwd: parseOptionalString(request.body?.cwd) ?? detail.managedService.cwd,
          desiredPort: Number.isFinite(desiredPort) ? desiredPort : detail.managedService.desiredPort,
          url: parseNullableString(request.body?.url) ?? detail.managedService.url,
          healthCheckUrl:
            parseNullableString(request.body?.healthCheckUrl) ?? detail.managedService.healthCheckUrl,
          env: parseEnvRecord(request.body?.env),
          pid: Number.isFinite(pid) ? pid : undefined,
          actualPort: Number.isFinite(actualPort) ? actualPort : detail.managedService.actualPort,
          agent: parseAgentContext(request.body?.agent)
        })
      );
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/managed-services/:id/release", async (request, response, next) => {
    try {
      response.json(
        await runtime.releaseManagedService({
          managedServiceId: request.params.id
        })
      );
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/mcp-calls", async (request, response, next) => {
    try {
      const limit = request.query.limit ? Number(request.query.limit) : undefined;

      response.json(
        await runtime.listMcpCalls({
          managedServiceId: typeof request.query.managedServiceId === "string"
            ? request.query.managedServiceId
            : undefined,
          agentName: typeof request.query.agentName === "string"
            ? request.query.agentName
            : undefined,
          status: typeof request.query.status === "string"
            ? request.query.status
            : undefined,
          limit: typeof limit === "number" && Number.isFinite(limit) ? limit : undefined
        })
      );
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/agents", async (request, response, next) => {
    try {
      const projectPath = typeof request.query.projectPath === "string"
        ? request.query.projectPath
        : rootDir;
      response.json(await runtime.detectAgents(projectPath));
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/agents/install-rules", async (request, response, next) => {
    try {
      response.json(
        await runtime.installAgentRules({
          projectPath: parseOptionalString(request.body?.projectPath) ?? rootDir,
          targetIds: parseStringArray(request.body?.targetIds),
          createIfMissing: request.body?.createIfMissing === true
        })
      );
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/scans", async (request, response, next) => {
    try {
      const mode = request.body?.mode;

      if (mode !== "quick" && mode !== "full" && mode !== "refresh") {
        sendInvalidRequest(response, "mode 必须是 quick、full 或 refresh。");
        return;
      }

      const created = await runtime.createScanTask({
        mode,
        scannerPreference:
          request.body?.scannerPreference === "builtin" ||
          request.body?.scannerPreference === "nmap" ||
          request.body?.scannerPreference === "auto"
            ? request.body.scannerPreference
            : undefined,
        targetCidrs: parseStringArray(request.body?.targetCidrs),
        ports: parseNumberArray(request.body?.ports)
      });

      response.status(202).json(created);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/scans", async (request, response, next) => {
    try {
      const limit = request.query.limit === undefined
        ? undefined
        : parsePositiveInteger(request.query.limit);

      if (request.query.limit !== undefined && limit === undefined) {
        sendInvalidRequest(response, "limit 必须是正整数。");
        return;
      }

      response.json(await runtime.listScans(limit));
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/scans/:id", async (request, response, next) => {
    try {
      const scan = await runtime.getScan(request.params.id);

      if (!scan) {
        sendNotFound(response, "未找到扫描任务。");
        return;
      }

      response.json({
        scan
      });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/scans/:id/cancel", async (request, response, next) => {
    try {
      const scan = await runtime.requestScanCancellation(request.params.id);

      if (!scan) {
        sendNotFound(response, "未找到扫描任务。");
        return;
      }

      response.json({
        scan
      });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/*rest", (request, response) => {
    response.status(501).json({
      path: request.path,
      status: "not_implemented"
    });
  });

  app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
    response.status(500).json({
      status: "error",
      message: error instanceof Error ? error.message : "服务器内部错误。"
    });
  });

  if (existsSync(webDistDir)) {
    app.use(express.static(webDistDir));
    app.get("/{*path}", (_request, response) => {
      response.sendFile(resolve(webDistDir, "index.html"));
    });
  } else {
    app.get("/{*path}", (_request, response) => {
      response
        .status(503)
        .type("text/plain; charset=utf-8")
        .send("Web 面板尚未构建，请先运行 npm run build:web。");
    });
  }

  return app;
}
