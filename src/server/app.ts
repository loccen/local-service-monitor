import { existsSync } from "node:fs";
import { resolve } from "node:path";
import express from "express";
import { buildRuntimeStatus } from "../install/index.js";

export function createServerApp(rootDir = process.cwd()) {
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
      response.json(await buildRuntimeStatus(rootDir));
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

