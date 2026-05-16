import { createServer } from "node:net";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export interface PortProcessInfo {
  pid: number | null;
  command: string | null;
  bindAddress: string | null;
}

export async function isPortAvailable(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = createServer();

    server.once("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "EADDRINUSE") {
        resolve(false);
        return;
      }

      resolve(false);
    });

    server.once("listening", () => {
      server.close(() => resolve(true));
    });

    server.listen(port, "127.0.0.1");
  });
}

export async function inspectListeningPort(
  port: number
): Promise<PortProcessInfo | null> {
  try {
    const { stdout } = await execFileAsync("lsof", [
      "-nP",
      `-iTCP:${port}`,
      "-sTCP:LISTEN",
      "-Fpcn"
    ]);

    const info: PortProcessInfo = {
      pid: null,
      command: null,
      bindAddress: null
    };

    for (const line of stdout.split(/\r?\n/)) {
      if (!line) {
        continue;
      }

      const prefix = line[0];
      const value = line.slice(1);

      if (prefix === "p" && info.pid === null) {
        const pid = Number(value);
        info.pid = Number.isFinite(pid) ? pid : null;
      } else if (prefix === "c" && info.command === null) {
        info.command = value || null;
      } else if (prefix === "n" && info.bindAddress === null) {
        info.bindAddress = value || null;
      }
    }

    if (info.pid === null && info.command === null && info.bindAddress === null) {
      return null;
    }

    return info;
  } catch {
    return null;
  }
}

export function isProcessRunning(pid: number | null): boolean {
  if (!pid || pid <= 0) {
    return false;
  }

  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}
