import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { EnvironmentCheck } from "../core/contracts.js";

interface EnvironmentCheckReport {
  checks?: EnvironmentCheck[];
}

export async function loadEnvironmentChecks(rootDir = process.cwd()): Promise<EnvironmentCheck[]> {
  const reportPath = resolve(rootDir, ".data/install/environment-checks.json");

  try {
    const raw = await readFile(reportPath, "utf8");
    const report = JSON.parse(raw) as EnvironmentCheckReport;
    return report.checks ?? [];
  } catch {
    return [];
  }
}

