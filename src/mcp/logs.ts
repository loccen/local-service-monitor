import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { ManagedServiceLogPaths } from "./contracts.js";

export interface LogSummaryOptions {
  maxLines?: number;
  maxBytes?: number;
}

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "service";
}

export function buildManagedServiceLogPaths(
  logsDir: string,
  projectPath: string,
  serviceName: string,
  managedServiceId: string
): ManagedServiceLogPaths {
  const projectSlug = slugify(projectPath.split("/").filter(Boolean).at(-1) ?? "project");
  const serviceSlug = slugify(serviceName);
  const directory = resolve(
    logsDir,
    "managed-services",
    `${projectSlug}-${serviceSlug}-${managedServiceId}`
  );

  return {
    directory,
    stdout: resolve(directory, "stdout.log"),
    stderr: resolve(directory, "stderr.log")
  };
}

export async function ensureManagedServiceLogDirectory(
  paths: ManagedServiceLogPaths
): Promise<void> {
  await mkdir(paths.directory, { recursive: true });
}

export async function readLogTail(
  path: string,
  options: LogSummaryOptions = {}
): Promise<string | null> {
  const { maxBytes = 4096, maxLines = 20 } = options;

  try {
    const content = await readFile(path, "utf8");
    if (!content) {
      return null;
    }

    const trimmedByBytes = content.slice(Math.max(0, content.length - maxBytes));
    const lines = trimmedByBytes.split(/\r?\n/).filter((line) => line.length > 0);

    if (lines.length === 0) {
      return null;
    }

    return lines.slice(-maxLines).join("\n");
  } catch {
    return null;
  }
}
