import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { AppConfig } from "./contracts.js";
import { createDefaultAppConfig } from "./defaults.js";

export async function loadAppConfig(rootDir = process.cwd()): Promise<AppConfig> {
  const configPath = resolve(rootDir, ".data/config.json");

  try {
    const raw = await readFile(configPath, "utf8");
    return {
      ...createDefaultAppConfig(),
      ...JSON.parse(raw)
    } satisfies AppConfig;
  } catch {
    return createDefaultAppConfig();
  }
}

