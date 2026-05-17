import { reconcileAllServiceIconAssets } from "../core/icon-assets.js";
import { openSqliteDataStore } from "../db/index.js";
import { ensureAppConfig } from "../core/config.js";
import type { RuntimeStatus } from "../core/contracts.js";
import { refreshEnvironmentChecks } from "./environment.js";

export async function buildRuntimeStatus(rootDir = process.cwd()): Promise<RuntimeStatus> {
  const store = openSqliteDataStore({ rootDir });

  try {
    const [config, environmentChecks] = await Promise.all([
      ensureAppConfig(rootDir, store),
      refreshEnvironmentChecks(rootDir, store)
    ]);
    await reconcileAllServiceIconAssets(store);
    const latestFinishedRun = store.repositories.scanRuns.getLatestFinished();
    const runningRun = store.repositories.scanRuns.getRunning();

    return {
      activeCidr: config.activeCidr,
      backendPreference: config.scannerBackendPreference,
      lastScanAt: latestFinishedRun?.finishedAt ?? latestFinishedRun?.startedAt ?? null,
      runningScan: runningRun
        ? {
            mode: runningRun.mode,
            phase: runningRun.currentPhase
          }
        : null,
      environmentChecks
    };
  } finally {
    store.close();
  }
}
