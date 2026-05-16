import {
  CircleEllipsis,
  FolderOpen,
  Pencil,
  Power,
  RefreshCw
} from "lucide-react";
import { currentScanSummary, groupsPageData } from "../mockData";
import {
  FieldShell,
  KeyValueList,
  ScanSummaryCard,
  SectionCard,
  ServiceIcon,
  StatusBadge
} from "../ui";

export function GroupsPage() {
  return (
    <div className="page-grid page-grid--groups" data-ui-id="groups-page">
      <div className="page-column page-column--sidebar">
        <SectionCard title="分组" dataUiId="groups-list-panel">
          <div className="group-list">
            {groupsPageData.groups.map((group) => (
              <button
                key={group.id}
                className={`group-list__item${group.active ? " group-list__item--active" : ""}`}
                type="button"
              >
                <span>{group.name}</span>
                <strong>{group.count}</strong>
              </button>
            ))}
          </div>
        </SectionCard>

        <ScanSummaryCard {...currentScanSummary} />
      </div>

      <div className="page-column page-column--main">
        <SectionCard
          title={groupsPageData.selectedGroupTitle}
          actions={
            <div className="inline-actions">
              <button className="icon-action" type="button" aria-label="编辑">
                <Pencil size={16} />
              </button>
              <button className="icon-action" type="button" aria-label="更多">
                <CircleEllipsis size={16} />
              </button>
            </div>
          }
        >
          <div className="table table--services" data-ui-id="groups-service-table">
            <div className="table__head">
              <span>图标</span>
              <span>服务名称</span>
              <span>地址</span>
              <span>类型</span>
              <span>状态</span>
              <span>最近在线</span>
              <span>操作</span>
            </div>
            <div className="table__body">
              {groupsPageData.services.map((service) => (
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
                  <span>{service.lastSeen}</span>
                  <span className="table__actions">
                    <button className="icon-action" type="button" aria-label="打开">
                      <FolderOpen size={16} />
                    </button>
                    <button className="icon-action" type="button" aria-label="更多">
                      <CircleEllipsis size={16} />
                    </button>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </SectionCard>
      </div>

      <aside className="page-column page-column--detail">
        <SectionCard title="服务详情" dataUiId="groups-detail-panel">
          <div className="detail-header">
            <ServiceIcon kind="bolt" />
            <div>
              <h3>{groupsPageData.detailHeader.title}</h3>
              <p>{groupsPageData.detailHeader.subtitle}</p>
            </div>
            <StatusBadge text="由 MCP 管理" tone="managed" compact />
          </div>

          <FieldShell label="服务名称" value="商城前端" />
          <FieldShell label="URL" value="http://localhost:5173" />

          <KeyValueList items={groupsPageData.detailFields} />

          <div className="form-grid">
            <FieldShell label="分组" value="商城本地开发环境" />
            <div className="icon-mode-card">
              <span>图标设置</span>
              <label className="radio-row">
                <input checked readOnly type="radio" />
                <span>自动 favicon</span>
              </label>
              <label className="radio-row">
                <input readOnly type="radio" />
                <span>自定义图标</span>
                <span className="icon-mode-card__preview">
                  <ServiceIcon kind="bolt" />
                </span>
              </label>
            </div>
          </div>

          <div className="detail-footer-actions">
            <button className="button button--primary" type="button">
              打开服务
            </button>
            <button className="button button--secondary" type="button">
              <RefreshCw size={16} />
              重启
            </button>
            <button className="button button--danger" type="button">
              <Power size={16} />
              停止
            </button>
          </div>
        </SectionCard>
      </aside>
    </div>
  );
}
