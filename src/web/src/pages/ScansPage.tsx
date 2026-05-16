import { Clock3, Radar, Workflow } from "lucide-react";
import { currentScanSummary, scanHistoryData } from "../mockData";
import { MetricCard, ScanSummaryCard, SectionCard } from "../ui";

export function ScansPage() {
  return (
    <div className="single-page" data-ui-id="scans-page">
      <div className="single-page__hero">
        <SectionCard
          title="扫描任务"
          subtitle={scanHistoryData.currentStage}
          actions={<button className="button button--primary" type="button">发起轻量扫描</button>}
        >
          <div className="metric-grid">
            <MetricCard icon={<Radar size={20} />} label="当前后端" tone="managed" value={currentScanSummary.scanner} />
            <MetricCard icon={<Clock3 size={20} />} label="最近耗时" tone="neutral" value={currentScanSummary.duration} />
            <MetricCard icon={<Workflow size={20} />} label="任务模式" tone="online" value={currentScanSummary.mode} />
          </div>
        </SectionCard>
      </div>

      <div className="single-page__grid">
        <ScanSummaryCard {...currentScanSummary} />
        <SectionCard title="最近任务">
          <div className="scan-history-list">
            {scanHistoryData.history.map((item) => (
              <article key={item.id} className="scan-history-list__item">
                <div>
                  <strong>{item.mode}</strong>
                  <p>
                    {item.startedAt} · {item.backend}
                  </p>
                </div>
                <div>
                  <strong>{item.status}</strong>
                  <p>{item.duration}</p>
                </div>
              </article>
            ))}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
