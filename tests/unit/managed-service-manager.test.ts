import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { afterEach, describe, expect, it } from "vitest";
import { ManagedServiceManager } from "../../src/mcp/managed-service-manager.js";

const tempRoots: string[] = [];
const childPids = new Set<number>();

afterEach(async () => {
  for (const pid of childPids) {
    try {
      process.kill(pid, "SIGKILL");
    } catch {}
  }
  childPids.clear();

  await Promise.all(
    tempRoots.splice(0).map((rootDir) => rm(rootDir, { recursive: true, force: true }))
  );
});

async function createTempRoot(): Promise<string> {
  const rootDir = await mkdtemp(resolve(tmpdir(), "lsm-managed-services-"));
  tempRoots.push(rootDir);
  return rootDir;
}

async function allocatePort(): Promise<number> {
  return await new Promise((resolvePort, reject) => {
    const server = createServer();
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error("未能分配端口"));
        return;
      }
      const port = address.port;
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolvePort(port);
      });
    });
  });
}

async function writeServerScript(rootDir: string): Promise<string> {
  const scriptPath = resolve(rootDir, "mock-server.mjs");
  await writeFile(
    scriptPath,
    `
import http from "node:http";

const port = Number(process.env.PORT ?? process.argv[2]);
const host = process.env.HOST ?? process.argv[3] ?? "127.0.0.1";
const server = http.createServer((_req, res) => {
  res.writeHead(200, { "content-type": "text/plain" });
  res.end("ok");
});

server.listen(port, host, () => {
  console.log("ready:" + host + ":" + port);
  console.error("stderr:" + host + ":" + port);
});

const shutdown = () => server.close(() => process.exit(0));
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
`,
    "utf8"
  );
  return scriptPath;
}

async function spawnExternalServer(
  scriptPath: string,
  port: number,
  host = "127.0.0.1"
): Promise<number> {
  return await new Promise((resolvePid, reject) => {
    const child = spawn("node", [scriptPath, String(port)], {
      env: {
        ...process.env,
        PORT: String(port),
        HOST: host
      },
      detached: true,
      stdio: "ignore"
    });

    child.once("error", reject);
    child.once("spawn", async () => {
      child.unref();
      if (!child.pid) {
        reject(new Error("未获取到外部进程 PID"));
        return;
      }
      childPids.add(child.pid);
      await delay(300);
      resolvePid(child.pid);
    });
  });
}

describe("受管服务核心能力", () => {
  it("能登记、启动、查询、重复启动复用现有服务，并且只保存环境变量键名", async () => {
    const rootDir = await createTempRoot();
    const projectPath = resolve(rootDir, "project-a");
    const scriptPath = await writeServerScript(rootDir);
    const port = await allocatePort();
    const manager = new ManagedServiceManager({ rootDir });

    try {
      await mkdir(projectPath, { recursive: true });
      const registered = await manager.registerServiceIntent({
        projectPath,
        serviceName: "frontend",
        displayName: "前端服务",
        command: `PORT=${port} node ${scriptPath} ${port}`,
        cwd: projectPath,
        env: {
          PORT: String(port),
          SECRET_VALUE: "should-not-be-stored"
        },
        desiredPort: port,
        healthCheckUrl: `http://127.0.0.1:${port}`,
        agent: {
          agentName: "codex",
          agentSessionId: "session-1"
        }
      });

      expect(registered.status).toBe("ok");
      expect(registered.managedService?.envKeys).toEqual(["PORT", "SECRET_VALUE"]);

      const started = await manager.startService({
        projectPath,
        serviceName: "frontend",
        displayName: "前端服务",
        command: `PORT=${port} node ${scriptPath} ${port}`,
        cwd: projectPath,
        env: {
          PORT: String(port),
          SECRET_VALUE: "should-not-be-stored"
        },
        desiredPort: port,
        healthCheckUrl: `http://127.0.0.1:${port}`,
        agent: {
          agentName: "codex",
          agentSessionId: "session-1"
        }
      });

      expect(started.status).toBe("started");
      expect(started.managedService?.pid).toBeTruthy();
      expect(started.managedService?.stdoutTail).toContain(`:${port}`);
      expect(started.managedService?.stderrTail).toContain(`:${port}`);
      if (started.managedService?.pid) {
        childPids.add(started.managedService.pid);
      }

      const status = await manager.getServiceStatus({
        managedServiceId: started.managedService?.id
      });
      expect(status.status).toBe("ok");
      expect(status.managedService?.status).toBe("running");

      const duplicated = await manager.startService({
        projectPath,
        serviceName: "frontend",
        displayName: "前端服务",
        command: `PORT=${port} node ${scriptPath} ${port}`,
        cwd: projectPath,
        env: {
          PORT: String(port)
        },
        desiredPort: port,
        healthCheckUrl: `http://127.0.0.1:${port}`,
        agent: {
          agentName: "codex",
          agentSessionId: "session-1"
        }
      });

      expect(duplicated.status).toBe("already_running");
      expect(duplicated.managedService?.id).toBe(started.managedService?.id);

      const stopped = await manager.stopService({
        managedServiceId: started.managedService?.id
      });
      expect(stopped.status).toBe("stopped");
      childPids.delete(started.managedService?.pid ?? 0);
    } finally {
      manager.close();
    }
  });

  it("端口冲突时返回结构化占用信息", async () => {
    const rootDir = await createTempRoot();
    const projectPath = resolve(rootDir, "project-b");
    const scriptPath = await writeServerScript(rootDir);
    const port = await allocatePort();
    const pid = await spawnExternalServer(scriptPath, port);
    const manager = new ManagedServiceManager({ rootDir });

    try {
      await mkdir(projectPath, { recursive: true });
      const conflict = await manager.registerServiceIntent({
        projectPath,
        serviceName: "admin",
        command: `PORT=${port} node ${scriptPath} ${port}`,
        cwd: projectPath,
        env: {
          PORT: String(port)
        },
        desiredPort: port,
        healthCheckUrl: `http://127.0.0.1:${port}`,
        agent: {
          agentName: "claude",
          agentSessionId: "session-2"
        }
      });

      expect(conflict.status).toBe("port_conflict");
      expect(conflict.requestedPort).toBe(port);
      expect(conflict.occupiedBy?.pid).toBe(pid);
      expect(conflict.occupiedBy?.port).toBe(port);
      expect(conflict.nextActions).toContain("retry_with_new_port");
    } finally {
      manager.close();
    }
  });

  it("能 claim 外部进程并 release，release 不会停止外部服务", async () => {
    const rootDir = await createTempRoot();
    const projectPath = resolve(rootDir, "project-c");
    const scriptPath = await writeServerScript(rootDir);
    const port = await allocatePort();
    const pid = await spawnExternalServer(scriptPath, port);
    const manager = new ManagedServiceManager({ rootDir });

    try {
      await mkdir(projectPath, { recursive: true });
      const claimed = await manager.claimExistingService({
        projectPath,
        serviceName: "mock",
        command: `PORT=${port} node ${scriptPath} ${port}`,
        cwd: projectPath,
        env: {
          PORT: String(port)
        },
        desiredPort: port,
        actualPort: port,
        healthCheckUrl: `http://127.0.0.1:${port}`,
        agent: {
          agentName: "codex",
          agentSessionId: "session-3"
        }
      });

      expect(claimed.status).toBe("claimed");
      expect(claimed.managedService?.pid).toBe(pid);

      const released = await manager.releaseService({
        managedServiceId: claimed.managedService?.id
      });
      expect(released.status).toBe("released");

      const response = await fetch(`http://127.0.0.1:${port}`);
      expect(response.status).toBe(200);
    } finally {
      manager.close();
    }
  });

  it("只给端口时也能 claim 监听在 ::1 的现有服务", async () => {
    const rootDir = await createTempRoot();
    const projectPath = resolve(rootDir, "project-d");
    const scriptPath = await writeServerScript(rootDir);
    const port = await allocatePort();
    const pid = await spawnExternalServer(scriptPath, port, "::1");
    const manager = new ManagedServiceManager({ rootDir });

    try {
      await mkdir(projectPath, { recursive: true });
      const claimed = await manager.claimExistingService({
        projectPath,
        serviceName: "ipv6-frontend",
        displayName: "IPv6 Frontend",
        command: `PORT=${port} HOST=::1 node ${scriptPath} ${port} ::1`,
        cwd: projectPath,
        desiredPort: port,
        actualPort: port,
        url: `http://[::1]:${port}`,
        healthCheckUrl: `http://[::1]:${port}`,
        agent: {
          agentName: "codex",
          agentSessionId: "session-ipv6"
        }
      });

      expect(claimed.status).toBe("claimed");
      expect(claimed.managedService?.pid).toBe(pid);
      expect(claimed.managedService?.actualPort).toBe(port);
    } finally {
      manager.close();
    }
  });
});
