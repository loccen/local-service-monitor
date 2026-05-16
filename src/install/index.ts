import { loadAppConfig } from "../core/config.js";
import type { RuntimeStatus } from "../core/contracts.js";
import { loadEnvironmentChecks } from "./environment.js";

export async function buildRuntimeStatus(rootDir = process.cwd()): Promise<RuntimeStatus> {
  const [config, environmentChecks] = await Promise.all([
    loadAppConfig(rootDir),
    loadEnvironmentChecks(rootDir)
  ]);

  return {
    activeCidr: config.activeCidr,
    backendPreference: config.scannerBackendPreference,
    lastScanAt: null,
    runningScan: null,
    environmentChecks
  };
}

