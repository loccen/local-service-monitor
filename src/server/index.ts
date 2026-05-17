import { createServer } from "node:http";
import type { Server as HttpServer } from "node:http";
import { createConsoleLogger } from "../core/logger.js";
import { warmupRuntimeState } from "../install/index.js";
import { createServerApp } from "./app.js";

const logger = createConsoleLogger("server");

export interface StartServerOptions {
  host: string;
  port: number;
  rootDir?: string;
  startupWarmup?: (rootDir: string) => Promise<void>;
}

function triggerStartupWarmup(
  rootDir: string,
  startupWarmup: (rootDir: string) => Promise<void>
): void {
  void startupWarmup(rootDir)
    .then(() => {
      logger.info("启动轻量检测完成", {
        rootDir
      });
    })
    .catch((error: unknown) => {
      logger.warn("启动轻量检测失败", {
        rootDir,
        error: error instanceof Error ? error.message : String(error)
      });
    });
}

export async function startServer(options: StartServerOptions): Promise<HttpServer> {
  const rootDir = options.rootDir ?? process.cwd();
  const app = createServerApp(rootDir);
  const startupWarmup = options.startupWarmup ?? warmupRuntimeState;

  return await new Promise<HttpServer>((resolve, reject) => {
    const server = createServer(app);

    server.once("error", reject);
    server.listen(options.port, options.host, () => {
      logger.info("服务已启动", {
        host: options.host,
        port: options.port
      });
      triggerStartupWarmup(rootDir, startupWarmup);
      resolve(server);
    });
  });
}
