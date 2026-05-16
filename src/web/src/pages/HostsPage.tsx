import {
  ChevronLeft,
  ChevronRight,
  Filter,
  Globe,
  Info,
  Laptop2,
  RefreshCw,
  Search,
  ShieldCheck
} from "lucide-react";
import { hostsPageData, currentScanSummary } from "../mockData";
import {
  KeyValueList,
  MetricCard,
  ScanSummaryCard,
  SectionCard,
  ServiceIcon,
  StatusBadge
} from "../ui";

const metricIcons = {
  "web-count": <Globe size={20} />,
  "online-count": <ShieldCheck size={20} />,
  "managed-count": <Laptop2 size={20} />,
  refresh: <RefreshCw size={20} />
} as const;

export function HostsPage() {
  return (
    <div className="page-grid page-grid--hosts" data-ui-id="hosts-page">
      <div className="page-column page-column--sidebar">
        <SectionCard title={hostsPageData.hostCountLabel} dataUiId="hosts-list-panel">
          <label className="search-field">
            <Search size={18} />
            <input placeholder={hostsPageData.hostSearchPlaceholder} value="" readOnly />
          </label>

          <div className="host-list">
            {hostsPageData.list.map((host, index) => (
              <article
                key={host.id}
                className={`host-list-item${index === 0 ? " host-list-item--active" : ""}`}
              >
                <div className="host-list-item__icon">
                  <Laptop2 size={24} />
                </div>
                <div className="host-list-item__body">
                  <strong>{host.title}</strong>
                  <p>{host.subtitle}</p>
                  <StatusBadge compact text={host.statusText} tone={host.statusTone} />
                </div>
                <div className="host-list-item__count">
                  <strong>{host.serviceCount}</strong>
                  <span>服务</span>
                </div>
              </article>
            ))}
          </div>
        </SectionCard>

        <ScanSummaryCard
          {...currentScanSummary}
          dataUiId="hosts-scan-card"
        />
      </div>

      <div className="page-column page-column--main">
        <SectionCard
          title={hostsPageData.selectedTitle}
          actions={
            <div className="inline-actions">
              <button className="button button--filter" type="button">
                <Filter size={16} />
                筛选
              </button>
              <button className="button button--select" type="button">
                全部状态
              </button>
            </div>
          }
        >
          <div className="metric-grid" data-ui-id="hosts-summary-row">
            {hostsPageData.metrics.map((metric) => (
              <MetricCard
                key={metric.id}
                icon={metricIcons[metric.id as keyof typeof metricIcons]}
                label={metric.label}
                tone={metric.tone}
                value={metric.value}
              />
            ))}
          </div>
        </SectionCard>

        <SectionCard className="table-card" dataUiId="hosts-service-table">
          <div className="table table--services">
            <div className="table__head">
              <span>图标</span>
              <span>服务名称</span>
              <span>地址</span>
              <span>类型</span>
              <span>状态</span>
              <span>来源</span>
              <span>最近在线</span>
              <span>操作</span>
            </div>
            <div className="table__body">
              {hostsPageData.services.map((service) => (
                <div key={service.id} className="table__row">
                  <span className="table__icon-cell">
                    <ServiceIcon kind={service.icon} />
                  </span>
                  <span className="table__service-cell">
                    <strong>{service.name}</strong>
                    {service.managedLabel ? (
                      <span className="tag tag--managed">{service.managedLabel}</span>
                    ) : null}
                  </span>
                  <span className="table__url-cell">{service.url}</span>
                  <span>{service.type}</span>
                  <span>
                    <StatusBadge text={service.statusText} tone={service.statusTone} compact />
                  </span>
                  <span>{service.source}</span>
                  <span>{service.lastSeen}</span>
                  <span className="table__actions">
                    {service.actions.map((action) => (
                      <button key={action} className="icon-action" type="button" aria-label={action}>
                        {action === "open" ? <Globe size={16} /> : null}
                        {action === "detail" ? <Info size={16} /> : null}
                        {action === "refresh" ? <RefreshCw size={16} /> : null}
                        {action === "start" ? <ChevronRight size={16} /> : null}
                      </button>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <footer className="table-footer">
            <span>共 6 条</span>
            <div className="table-footer__pager">
              <button className="icon-action" type="button" aria-label="上一页">
                <ChevronLeft size={16} />
              </button>
              <span className="table-footer__page">1</span>
              <button className="icon-action" type="button" aria-label="下一页">
                <ChevronRight size={16} />
              </button>
            </div>
            <button className="button button--select" type="button">
              20 条/页
            </button>
          </footer>
        </SectionCard>
      </div>

      <aside className="page-column page-column--detail">
        <SectionCard
          title="主机详情"
          actions={
            <div className="inline-actions">
              <button className="icon-action" type="button" aria-label="固定">
                <Info size={16} />
              </button>
              <button className="icon-action" type="button" aria-label="关闭">
                <ChevronRight size={16} />
              </button>
            </div>
          }
          dataUiId="hosts-detail-panel"
        >
          <div className="detail-header">
            <div className="detail-header__icon">
              <Laptop2 size={34} />
            </div>
            <div>
              <h3>{hostsPageData.detail.title}</h3>
              <p>{hostsPageData.detail.address}</p>
            </div>
            <StatusBadge text={hostsPageData.detail.badge} tone={hostsPageData.detail.badgeTone} compact />
          </div>

          <KeyValueList items={hostsPageData.detail.fields} />

          <div className="mini-table">
            <div className="mini-table__head">
              <span>端口</span>
              <span>进程</span>
              <span>PID</span>
              <span>启动时间</span>
            </div>
            {hostsPageData.detail.processes.map((process) => (
              <div key={`${process.port}-${process.pid}`} className="mini-table__row">
                <span>{process.port}</span>
                <span>{process.processName}</span>
                <span>{process.pid}</span>
                <span>{process.startedAt}</span>
              </div>
            ))}
          </div>
        </SectionCard>
      </aside>
    </div>
  );
}
