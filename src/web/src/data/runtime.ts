import { useState } from "react";
import type { ScanMode } from "../../../core/contracts";
import { createScanTask, getConfig, getRuntimeStatus } from "./api";
import { useApiResource } from "./useApiResource";

function toActionMessage(mode: ScanMode): string {
  if (mode === "full") {
    return "已发起全端口扫描，状态刷新后会显示在顶部。";
  }
  if (mode === "refresh") {
    return "已发起刷新扫描，状态刷新后会显示在顶部。";
  }
  return "已发起扫描，状态刷新后会显示在顶部。";
}

export function useRuntimeController() {
  const configResource = useApiResource([], getConfig, { pollMs: 30_000 });
  const uiRefreshPollMs = Math.max(
    1_000,
    (configResource.data?.uiRefreshIntervalSeconds ?? 30) * 1_000
  );
  const resource = useApiResource([], getRuntimeStatus, { pollMs: uiRefreshPollMs });
  const [pendingScanMode, setPendingScanMode] = useState<ScanMode | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  async function triggerScan(mode: ScanMode) {
    setPendingScanMode(mode);
    setActionMessage(null);

    try {
      await createScanTask(mode);
      setActionMessage(toActionMessage(mode));
      configResource.refresh();
      resource.refresh();
    } catch (error) {
      setActionMessage(error instanceof Error ? error.message : "发起扫描失败，请稍后重试。");
    } finally {
      setPendingScanMode(null);
    }
  }

  return {
    configResource,
    resource,
    uiRefreshPollMs,
    pendingScanMode,
    actionMessage,
    clearActionMessage() {
      setActionMessage(null);
    },
    triggerScan
  };
}

export type RuntimeController = ReturnType<typeof useRuntimeController>;
