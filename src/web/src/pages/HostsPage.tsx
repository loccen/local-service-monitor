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
import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { listHosts } from "../data/api";
import type { RuntimeController } from "../data/runtime";
import { useApiResource } from "../data/useApiResource";
import {
  toHostDetail,
  toHostListItem,
  toHostMetrics,
  toScanSummary,
  toServiceRow
} from "../data/view-models";
import {
  KeyValueList,
  MetricCard,
  ScanSummaryCard,
  SectionCard,
  ServiceIcon,
  StateMessage,
  StatusBadge
} from "../ui";

const metricIcons = {
  "web-count": <Globe size={20} />,
  "online-count": <ShieldCheck size={20} />,
  "managed-count": <Laptop2 size={20} />,
  refresh: <RefreshCw size={20} />
} as const;

export function HostsPage() {
  const runtime = useOutletContext<RuntimeController>();
  const hostsResource = useApiResource([], listHosts, { pollMs: runtime.uiRefreshPollMs });
  const [searchText, setSearchText] = useState("");
  const [selectedHostId, setSelectedHostId] = useState<string | null>(null);
  const scanSummary = toScanSummary(runtime.resource.data);
  const hosts = hostsResource.data?.hosts ?? [];
  const filteredHosts = hosts.filter((host) => {
    const keyword = searchText.trim().toLowerCase();
    if (!keyword) {
      return true;
    }

    return [
      host.address,
      host.hostname ?? "",
      ...host.aliases
    ].join(" ").toLowerCase().includes(keyword);
  });

  useEffect(() => {
    if (filteredHosts.length === 0) {
      if (selectedHostId !== null) {
        setSelectedHostId(null);
      }
      return;
    }

    if (!selectedHostId || !filteredHosts.some((host) => host.address === selectedHostId)) {
      setSelectedHostId(filteredHosts[0]!.address);
    }
  }, [filteredHosts, selectedHostId]);

  const selectedHost = filteredHosts.find((host) => host.address === selectedHostId) ?? filteredHosts[0] ?? null;
  const selectedHostListItem = selectedHost ? toHostListItem(selectedHost) : null;
  const selectedHostDetail = selectedHost ? toHostDetail(selectedHost) : null;
  const selectedHostMetrics = selectedHost ? toHostMetrics(selectedHost) : [];
  const selectedHostServices = selectedHost ? selectedHost.services.map(toServiceRow) : [];

  function openUrl(url: string) {
    window.open(url, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="page-grid page-grid--hosts" data-ui-id="hosts-page">
      <div className="page-column page-column--sidebar">
        <SectionCard
          title={`主机 (${filteredHosts.length})`}
          dataUiId="hosts-list-panel"
        >
          <label className="search-field">
            <Search size={18} />
            <input
              onChange={(event) => setSearchText(event.target.value)}
              placeholder="搜索主机地址/名称"
              value={searchText}
            />
          </label>

          {hostsResource.error ? (
            <p className="section-hint section-hint--danger">{hostsResource.error}</p>
          ) : null}

          {hostsResource.status === "loading" && !hostsResource.data ? (
            <StateMessage
              title="正在读取主机列表"
              description="前端已切到真实 API，等待 /api/hosts 返回。"
              tone="managed"
            />
          ) : null}

          {hostsResource.status !== "loading" && filteredHosts.length === 0 ? (
            <StateMessage
              title="还没有主机数据"
              description="当前没有可展示的发现结果，先运行一次扫描再回来查看。"
            />
          ) : null}

          {filteredHosts.length > 0 ? (
            <div className="host-list">
              {filteredHosts.map((host) => {
                const item = toHostListItem(host);
                const active = item.id === selectedHostListItem?.id;

                return (
                  <button
                    key={item.id}
                    className={`host-list-item${active ? " host-list-item--active" : ""}`}
                    onClick={() => setSelectedHostId(item.id)}
                    type="button"
                  >
                    <div className="host-list-item__icon">
                      <Laptop2 size={24} />
                    </div>
                    <div className="host-list-item__body">
                      <strong>{item.title}</strong>
                      <p>{item.subtitle}</p>
                      <StatusBadge compact text={item.statusText} tone={item.statusTone} />
                    </div>
                    <div className="host-list-item__count">
                      <strong>{item.serviceCount}</strong>
                      <span>服务</span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : null}
        </SectionCard>

        <ScanSummaryCard
          {...scanSummary}
          actionDisabled
          dataUiId="hosts-scan-card"
        />
      </div>

      <div className="page-column page-column--main">
        <SectionCard
          title={selectedHostListItem ? `主机： ${selectedHostListItem.title}` : "主机： 暂无可选主机"}
          actions={
            <div className="inline-actions">
              <button className="button button--filter" disabled type="button">
                <Filter size={16} />
                筛选
              </button>
              <button
                className="button button--select"
                onClick={hostsResource.refresh}
                type="button"
              >
                刷新列表
              </button>
            </div>
          }
        >
          <div className="metric-grid" data-ui-id="hosts-summary-row">
            {selectedHostMetrics.map((metric) => (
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
              {selectedHostServices.map((service) => (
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
                    <button
                      className="icon-action"
                      onClick={() => openUrl(service.url)}
                      type="button"
                      aria-label="打开服务"
                    >
                      <Globe size={16} />
                    </button>
                    <button
                      className="icon-action"
                      disabled
                      type="button"
                      aria-label="主机页服务详情待补"
                    >
                      <Info size={16} />
                    </button>
                  </span>
                </div>
              ))}
            </div>
          </div>

          {selectedHost && selectedHostServices.length === 0 ? (
            <div className="section-stack">
              <StateMessage
                title="当前主机没有服务记录"
                description="主机已接入真实 API，但这台主机还没有发现到可展示的 Web 服务。"
              />
            </div>
          ) : null}

          <footer className="table-footer">
            <span>共 {selectedHostServices.length} 条</span>
            <div className="table-footer__pager">
              <button className="icon-action" disabled type="button" aria-label="上一页">
                <ChevronLeft size={16} />
              </button>
              <span className="table-footer__page">1</span>
              <button className="icon-action" disabled type="button" aria-label="下一页">
                <ChevronRight size={16} />
              </button>
            </div>
            <button className="button button--select" disabled type="button">
              暂不分页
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
          {selectedHostDetail ? (
            <>
              <div className="detail-header">
                <div className="detail-header__icon">
                  <Laptop2 size={34} />
                </div>
                <div>
                  <h3>{selectedHostDetail.title}</h3>
                  <p>{selectedHostDetail.address}</p>
                </div>
                <StatusBadge text={selectedHostDetail.badge} tone={selectedHostDetail.badgeTone} compact />
              </div>

              <KeyValueList items={selectedHostDetail.fields} />

              {selectedHostDetail.processes.length > 0 ? (
                <div className="mini-table">
                  <div className="mini-table__head">
                    <span>端口</span>
                    <span>进程</span>
                    <span>PID</span>
                    <span>启动时间</span>
                  </div>
                  {selectedHostDetail.processes.map((process) => (
                    <div key={`${process.port}-${process.pid}`} className="mini-table__row">
                      <span>{process.port}</span>
                      <span>{process.processName}</span>
                      <span>{process.pid}</span>
                      <span>{process.startedAt}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="section-stack">
                  <StateMessage
                    title="还没有进程摘要"
                    description="当前 API 还没返回这台主机的进程信息，后续可由主机详情接口补全。"
                  />
                </div>
              )}
            </>
          ) : (
            <StateMessage
              title="请选择一台主机"
              description="左侧列表已接到真实 API，选中后会在这里展示主机详情。"
            />
          )}
        </SectionCard>
      </aside>
    </div>
  );
}
