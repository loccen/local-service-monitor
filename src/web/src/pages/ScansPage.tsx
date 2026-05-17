import { Clock3, Radar, Workflow } from "lucide-react";
import { useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { cancelScan, listScans } from "../data/api";
import type { RuntimeController } from "../data/runtime";
import { useApiResource } from "../data/useApiResource";
import type { ScanSummaryView } from "../data/view-models";
import { formatAbsoluteTime, toScanHistoryItems, toScanSummary } from "../data/view-models";
import {
  MetricCard,
  ScanSummaryCard,
  SectionCard,
  StateMessage,
  StatusBadge
} from "../ui";

export function ScansPage() {
  const runtime = useOutletContext<RuntimeController>();
  const [pendingCancellationIds, setPendingCancellationIds] = useState<string[]>([]);
  const scansResource = useApiResource(
    [],
    (signal) => listScans(signal, { limit: 20 }),
    { pollMs: runtime.uiRefreshPollMs }
  );

  const currentScan = scansResource.data?.currentScan ?? null;
  const queueScans = scansResource.data?.queue ?? [];
  const recentScans = scansResource.data?.recentScans ?? [];
  const queueItems = toScanHistoryItems(queueScans);
  const recentItems = toScanHistoryItems(recentScans);
  const runtimeScanSummary = toScanSummary(runtime.resource.data);
  const latestCompleted = recentItems.find((item) => item.status === "已完成") ?? null;
  const pendingCancellationSet = useMemo(
    () => new Set(pendingCancellationIds),
    [pendingCancellationIds]
  );
  const currentScanCancelPending = Boolean(
    currentScan && (currentScan.cancelRequestedAt || pendingCancellationSet.has(currentScan.id))
  );
  const currentScanSummary: ScanSummaryView = currentScan
    ? {
        ...runtimeScanSummary,
        statusText: currentScanCancelPending
          ? "取消中"
          : currentScan.status === "running"
            ? "进行中"
            : "排队中",
        statusTone: currentScanCancelPending
          ? "warning"
          : currentScan.status === "running"
            ? "managed"
            : "warning",
        mode: currentScan.mode === "full" ? "全端口扫描" : currentScan.mode === "refresh" ? "刷新扫描" : "轻量扫描",
        startedAt: formatAbsoluteTime(currentScan.startedAt),
        duration: currentScan.progress?.message ?? currentScan.currentPhase,
        scanner: currentScan.scannerBackend,
        hostCount: currentScan.counts ? String(currentScan.counts.hostsDiscovered) : "--",
        serviceCount: currentScan.counts ? String(currentScan.counts.servicesDiscovered) : "--",
        actionLabel: currentScanCancelPending ? "取消请求已发送" : "取消当前任务"
      }
    : runtimeScanSummary;

  function markCancellationPending(scanId: string, pending: boolean) {
    setPendingCancellationIds((current) => {
      const next = new Set(current);
      if (pending) {
        next.add(scanId);
      } else {
        next.delete(scanId);
      }
      return [...next];
    });
  }

  async function cancelCurrentScan() {
    if (!currentScan || currentScanCancelPending) {
      return;
    }

    markCancellationPending(currentScan.id, true);

    try {
      await cancelScan(currentScan.id);
      scansResource.refresh();
      runtime.resource.refresh();
    } finally {
      markCancellationPending(currentScan.id, false);
    }
  }

  async function cancelQueuedScan(scanId: string) {
    markCancellationPending(scanId, true);

    try {
      await cancelScan(scanId);
      scansResource.refresh();
      runtime.resource.refresh();
    } finally {
      markCancellationPending(scanId, false);
    }
  }

  return (
    <div className="single-page" data-ui-id="scans-page">
      <div className="single-page__hero">
        <SectionCard
          title="扫描任务"
          subtitle={currentScan ? currentScan.currentPhase : "当前没有运行中的扫描任务"}
          dataUiId="scans-hero-panel"
          actions={
            <div className="inline-actions">
              <button
                className="button button--primary"
                disabled={runtime.pendingScanMode !== null}
                onClick={() => void runtime.triggerScan("quick")}
                type="button"
              >
                发起轻量扫描
              </button>
              <button
                className="button button--secondary"
                disabled={runtime.pendingScanMode !== null}
                onClick={() => void runtime.triggerScan("refresh")}
                type="button"
              >
                发起刷新扫描
              </button>
              <button
                className="button button--secondary"
                disabled={runtime.pendingScanMode !== null}
                onClick={() => void runtime.triggerScan("full")}
                type="button"
              >
                发起全端口扫描（耗时）
              </button>
              <button
                className="button button--danger"
                disabled={!currentScan || currentScanCancelPending}
                onClick={() => void cancelCurrentScan()}
                type="button"
              >
                {currentScanCancelPending ? "取消请求已发送" : "取消当前任务"}
              </button>
            </div>
          }
        >
          <div className="metric-grid">
            <MetricCard
              icon={<Radar size={20} />}
              label="当前后端"
              tone="managed"
              value={currentScanSummary.scanner}
            />
            <MetricCard
              icon={<Clock3 size={20} />}
              label="最近耗时"
              tone="neutral"
              value={latestCompleted?.duration ?? "--"}
            />
            <MetricCard
              icon={<Workflow size={20} />}
              label="任务模式"
              tone={currentScan ? "managed" : "online"}
              value={currentScanSummary.mode}
            />
          </div>
        </SectionCard>
      </div>

      <div className="single-page__grid">
        <ScanSummaryCard
          {...currentScanSummary}
          actionLabel={currentScanSummary.actionLabel}
          actionDisabled={!currentScan || currentScanCancelPending}
          onAction={() => void cancelCurrentScan()}
          dataUiId="scans-summary-panel"
        />

        <SectionCard title="任务历史" dataUiId="scans-history-panel">
          {scansResource.error ? (
            <p className="section-hint section-hint--danger">{scansResource.error}</p>
          ) : null}

          {scansResource.status === "loading" && !scansResource.data ? (
            <StateMessage
              title="正在读取扫描任务"
              description="等待 /api/scans 返回当前任务、队列和最近记录。"
              tone="managed"
            />
          ) : null}

          {queueItems.length === 0 && recentItems.length === 0 && scansResource.status !== "loading" ? (
            <StateMessage
              title="还没有扫描记录"
              description="先发起一次轻量扫描或全端口扫描，再回来查看任务列表。"
            />
          ) : null}

          {queueItems.length > 0 ? (
            <div className="section-stack">
              <h3 className="section-subtitle">队列</h3>
              <div className="scan-history-list">
                {queueItems.map((item, index) => {
                  const rawScan = queueScans[index];
                  const cancelPending = rawScan
                    ? Boolean(rawScan.cancelRequestedAt || pendingCancellationSet.has(rawScan.id))
                    : false;

                  return (
                    <article key={item.id} className="scan-history-list__item">
                      <div>
                        <strong>{item.mode}</strong>
                        <p>{item.startedAt}</p>
                      </div>
                      <div className="scan-history-list__meta">
                        {rawScan ? (
                          <button
                            className="button button--ghost scan-history-list__action"
                            disabled={cancelPending}
                            onClick={() => void cancelQueuedScan(rawScan.id)}
                            type="button"
                          >
                            {cancelPending ? "取消中" : "取消排队"}
                          </button>
                        ) : null}
                        <StatusBadge compact text={item.status} tone={item.statusTone} />
                        <p>{item.duration}</p>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ) : null}

          {recentItems.length > 0 ? (
            <div className="section-stack">
              <h3 className="section-subtitle">最近任务</h3>
              <div className="scan-history-list">
                {recentItems.map((item) => (
                  <article key={item.id} className="scan-history-list__item">
                    <div>
                      <strong>{item.mode}</strong>
                      <p>
                        {item.startedAt} · {item.backend}
                      </p>
                      {item.failureText ? (
                        <p className="scan-history-list__error">{item.failureText}</p>
                      ) : null}
                    </div>
                    <div className="scan-history-list__meta">
                      <StatusBadge compact text={item.status} tone={item.statusTone} />
                      <p>{item.duration}</p>
                      <p>主机 {item.hostCount} / 服务 {item.serviceCount}</p>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          ) : null}
        </SectionCard>
      </div>
    </div>
  );
}
