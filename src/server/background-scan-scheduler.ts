import { createConsoleLogger } from "../core/logger.js";
import { createDefaultAppConfig } from "../core/defaults.js";
import type { ScanMode } from "../core/contracts.js";

const logger = createConsoleLogger("server-scheduler");

export interface BackgroundScanDispatchResult {
  action: "started" | "skipped";
  mode?: ScanMode;
  reason?: string;
  scanId?: string;
}

export interface BackgroundScanRuntime {
  getConfig(): Promise<{ quickScanIntervalSeconds: number }>;
  scheduleBackgroundScan(): Promise<BackgroundScanDispatchResult>;
}

export interface BackgroundScanScheduler {
  reschedule(): void;
  start(): void;
  stop(): void;
}

export interface BackgroundScanSchedulerDependencies {
  setTimeoutFn?: typeof setTimeout;
  clearTimeoutFn?: typeof clearTimeout;
}

const FALLBACK_INTERVAL_MS = createDefaultAppConfig().quickScanIntervalSeconds * 1000;

function resolveDelayMs(intervalSeconds: number | undefined): number {
  if (!Number.isFinite(intervalSeconds) || !intervalSeconds || intervalSeconds <= 0) {
    return FALLBACK_INTERVAL_MS;
  }

  return intervalSeconds * 1000;
}

export function createBackgroundScanScheduler(
  runtime: BackgroundScanRuntime,
  dependencies: BackgroundScanSchedulerDependencies = {}
): BackgroundScanScheduler {
  const setTimeoutFn = dependencies.setTimeoutFn ?? setTimeout;
  const clearTimeoutFn = dependencies.clearTimeoutFn ?? clearTimeout;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let ticking = false;

  const armNextTick = async (): Promise<void> => {
    if (stopped || timer) {
      return;
    }

    let delayMs = FALLBACK_INTERVAL_MS;

    try {
      const config = await runtime.getConfig();
      delayMs = resolveDelayMs(config.quickScanIntervalSeconds);
    } catch (error) {
      logger.warn("读取后台扫描间隔失败，使用默认间隔", {
        error: error instanceof Error ? error.message : String(error)
      });
    }

    timer = setTimeoutFn(() => {
      timer = null;
      void tick();
    }, delayMs);
  };

  const tick = async (): Promise<void> => {
    if (stopped || ticking) {
      return;
    }

    ticking = true;

    try {
      const result = await runtime.scheduleBackgroundScan();

      if (result.action === "started") {
        logger.info("已触发后台扫描", {
          mode: result.mode,
          scanId: result.scanId
        });
      } else {
        logger.info("跳过后台扫描", {
          reason: result.reason
        });
      }
    } catch (error) {
      logger.warn("后台扫描调度失败", {
        error: error instanceof Error ? error.message : String(error)
      });
    } finally {
      ticking = false;
      void armNextTick();
    }
  };

  return {
    reschedule() {
      if (stopped) {
        return;
      }

      if (timer) {
        clearTimeoutFn(timer);
        timer = null;
      }

      if (!ticking) {
        void armNextTick();
      }
    },
    start() {
      stopped = false;
      void armNextTick();
    },
    stop() {
      stopped = true;
      if (timer) {
        clearTimeoutFn(timer);
        timer = null;
      }
    }
  };
}
