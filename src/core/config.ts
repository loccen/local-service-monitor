import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { openSqliteDataStore, type DataStore } from "../db/index.js";
import type { AppConfig } from "./contracts.js";
import { mergeAppConfig } from "./defaults.js";

async function readLegacyAppConfig(rootDir: string): Promise<Partial<AppConfig> | null> {
  const configPath = resolve(rootDir, ".data/config.json");

  try {
    const raw = await readFile(configPath, "utf8");
    return JSON.parse(raw) as Partial<AppConfig>;
  } catch {
    return null;
  }
}

export async function ensureAppConfig(
  rootDir = process.cwd(),
  store?: DataStore
): Promise<AppConfig> {
  const ownedStore = store ?? openSqliteDataStore({ rootDir });

  try {
    const existing = ownedStore.repositories.appConfig.find();

    if (existing) {
      return existing;
    }

    const legacyConfig = await readLegacyAppConfig(rootDir);
    const config = mergeAppConfig(legacyConfig ?? {}, new Date());
    return ownedStore.repositories.appConfig.save(config);
  } finally {
    if (!store) {
      ownedStore.close();
    }
  }
}

export async function loadAppConfig(rootDir = process.cwd()): Promise<AppConfig> {
  return ensureAppConfig(rootDir);
}
