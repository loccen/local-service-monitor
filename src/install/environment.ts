import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { openSqliteDataStore, type DataStore } from "../db/index.js";
import type { EnvironmentCheck } from "../core/contracts.js";

interface EnvironmentCheckReport {
  checks?: EnvironmentCheck[];
}

async function readLegacyEnvironmentChecks(
  rootDir: string
): Promise<EnvironmentCheck[]> {
  const reportPath = resolve(rootDir, ".data/install/environment-checks.json");

  try {
    const raw = await readFile(reportPath, "utf8");
    const report = JSON.parse(raw) as EnvironmentCheckReport;
    return report.checks ?? [];
  } catch {
    return [];
  }
}

export async function ensureEnvironmentChecks(
  rootDir = process.cwd(),
  store?: DataStore
): Promise<EnvironmentCheck[]> {
  const ownedStore = store ?? openSqliteDataStore({ rootDir });

  try {
    const existing = ownedStore.repositories.environmentChecks.list();

    if (existing.length > 0) {
      return existing;
    }

    const legacyChecks = await readLegacyEnvironmentChecks(rootDir);

    if (legacyChecks.length === 0) {
      return [];
    }

    return ownedStore.repositories.environmentChecks.replaceAll(legacyChecks);
  } finally {
    if (!store) {
      ownedStore.close();
    }
  }
}

export async function loadEnvironmentChecks(
  rootDir = process.cwd()
): Promise<EnvironmentCheck[]> {
  return ensureEnvironmentChecks(rootDir);
}
