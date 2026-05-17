import { reconcileAllServiceIconAssets } from "../core/icon-assets.js";
import { openSqliteDataStore } from "../db/index.js";
import { ensureAppConfig } from "../core/config.js";
import type { RuntimeStatus } from "../core/contracts.js";
import { refreshEnvironmentChecks } from "./environment.js";

interface RuntimeStatusSnapshot {
  config: Awaited<ReturnType<typeof ensureAppConfig>>;
  environmentChecks: Awaited<ReturnType<typeof refreshEnvironmentChecks>>;
  latestFinishedRun: ReturnType<ReturnType<typeof openSqliteDataStore>["repositories"]["scanRuns"]["getLatestFinished"]>;
  runningRun: ReturnType<ReturnType<typeof openSqliteDataStore>["repositories"]["scanRuns"]["getRunning"]>;
}

async function collectRuntimeStatusSnapshot(rootDir = process.cwd()): Promise<RuntimeStatusSnapshot> {
  const store = openSqliteDataStore({ rootDir });

  try {
    const [config, environmentChecks] = await Promise.all([
      ensureAppConfig(rootDir, store),
      refreshEnvironmentChecks(rootDir, store)
    ]);
    await reconcileAllServiceIconAssets(store);
    return {
      config,
      environmentChecks,
      latestFinishedRun: store.repositories.scanRuns.getLatestFinished(),
      runningRun: store.repositories.scanRuns.getRunning()
    };
  } finally {
    store.close();
  }
}

export async function warmupRuntimeState(rootDir = process.cwd()): Promise<void> {
  await collectRuntimeStatusSnapshot(rootDir);
}

export async function buildRuntimeStatus(rootDir = process.cwd()): Promise<RuntimeStatus> {
  const snapshot = await collectRuntimeStatusSnapshot(rootDir);

  return {
    activeCidr: snapshot.config.activeCidr,
    backendPreference: snapshot.config.scannerBackendPreference,
    lastScanAt:
      snapshot.latestFinishedRun?.finishedAt
      ?? snapshot.latestFinishedRun?.startedAt
      ?? null,
    runningScan: snapshot.runningRun
      ? {
          mode: snapshot.runningRun.mode,
          phase: snapshot.runningRun.currentPhase
        }
      : null,
    environmentChecks: snapshot.environmentChecks
  };
}
