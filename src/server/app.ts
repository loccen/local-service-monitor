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

  app.get("/api/hosts", async (_request, response, next) => {
    try {
      response.json(await runtime.listHosts());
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

  app.get("/api/groups", async (_request, response, next) => {
    try {
      response.json(await runtime.listGroups());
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

  app.post("/api/scans", async (request, response, next) => {
    try {
      const mode = request.body?.mode;

      if (mode !== "quick" && mode !== "full" && mode !== "refresh") {
        response.status(400).json({
          status: "invalid_request",
          message: "mode 必须是 quick、full 或 refresh。"
        });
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

  app.get("/api/scans/:id", async (request, response, next) => {
    try {
      const scan = await runtime.getScan(request.params.id);

      if (!scan) {
        response.status(404).json({
          status: "not_found",
          message: "未找到扫描任务。"
        });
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
        response.status(404).json({
          status: "not_found",
          message: "未找到扫描任务。"
        });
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
