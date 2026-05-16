import { createServer } from "node:http";
import type { Server as HttpServer } from "node:http";
import { createConsoleLogger } from "../core/logger.js";
import { createServerApp } from "./app.js";

const logger = createConsoleLogger("server");

export interface StartServerOptions {
  host: string;
  port: number;
  rootDir?: string;
}

export async function startServer(options: StartServerOptions): Promise<HttpServer> {
  const app = createServerApp(options.rootDir ?? process.cwd());

  return await new Promise<HttpServer>((resolve, reject) => {
    const server = createServer(app);

    server.once("error", reject);
    server.listen(options.port, options.host, () => {
      logger.info("服务已启动", {
        host: options.host,
        port: options.port
      });
      resolve(server);
    });
  });
}
