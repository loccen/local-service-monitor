import { createServer } from "node:http";
import type { Server as HttpServer } from "node:http";
import { createConsoleLogger } from "../core/logger.js";
import { warmupRuntimeState } from "../install/index.js";
import {
  createBackgroundScanScheduler,
  type BackgroundScanRuntime,
  type BackgroundScanScheduler
} from "./background-scan-scheduler.js";
import { createServerApp } from "./app.js";
import { LsmRuntime, type LsmRuntimeOperations } from "./runtime.js";

const logger = createConsoleLogger("server");

export interface StartServerOptions {
  host: string;
  port: number;
  rootDir?: string;
  runtime?: LsmRuntimeOperations & BackgroundScanRuntime;
  startupWarmup?: (rootDir: string) => Promise<void>;
  schedulerFactory?: (runtime: BackgroundScanRuntime) => BackgroundScanScheduler;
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
  const runtime = options.runtime ?? new LsmRuntime(rootDir);
  const app = createServerApp(rootDir, runtime);
  const startupWarmup = options.startupWarmup ?? warmupRuntimeState;
  const schedulerFactory = options.schedulerFactory ?? ((schedulerRuntime) =>
    createBackgroundScanScheduler(schedulerRuntime));

  return await new Promise<HttpServer>((resolve, reject) => {
    const server = createServer(app);
    const scheduler = schedulerFactory(runtime);

    server.once("error", reject);
    server.once("close", () => {
      scheduler.stop();
    });
    server.listen(options.port, options.host, () => {
      logger.info("服务已启动", {
        host: options.host,
        port: options.port
      });
      triggerStartupWarmup(rootDir, startupWarmup);
      scheduler.start();
      resolve(server);
    });
  });
}
