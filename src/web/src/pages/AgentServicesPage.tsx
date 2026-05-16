import {
  CirclePlus,
  FolderOpen,
  Info,
  Pause,
  Play,
  Power,
  RefreshCw,
  Search
} from "lucide-react";
import { agentServicesPageData, currentScanSummary } from "../mockData";
import {
  FieldShell,
  KeyValueList,
  ScanSummaryCard,
  SectionCard,
  ServiceIcon,
  StatusBadge
} from "../ui";

function renderActionIcon(action: string) {
  if (action === "open") return <FolderOpen size={16} />;
  if (action === "refresh" || action === "restart") return <RefreshCw size={16} />;
  if (action === "stop") return <Power size={16} />;
  if (action === "start") return <Play size={16} />;
  if (action === "detail") return <Info size={16} />;
  return <Pause size={16} />;
}

export function AgentServicesPage() {
  return (
    <div className="page-grid page-grid--agents" data-ui-id="agent-services-page">
      <div className="page-column page-column--sidebar">
        <SectionCard title="服务状态" dataUiId="agent-status-panel">
          <div className="status-bucket-list">
            {agentServicesPageData.statusBuckets.map((bucket) => (
              <div key={bucket.id} className="status-bucket-list__item">
                <div className="status-bucket-list__label">
                  <span className={`status-bullet status-bullet--${bucket.tone}`} />
                  <span>{bucket.name}</span>
                </div>
                <strong>{bucket.count}</strong>
              </div>
            ))}
          </div>
        </SectionCard>

        <ScanSummaryCard {...currentScanSummary} />
      </div>

      <div className="page-column page-column--main">
        <SectionCard
          title="Agent 服务"
          subtitle="由 lsm-mcp 管理的本地开发服务"
          actions={
            <div className="toolbar-row toolbar-row--dense">
              <label className="search-field search-field--compact">
                <Search size={16} />
                <input placeholder="搜索服务名称 / 项目目录 / 端口" readOnly value="" />
              </label>
              <button className="button button--select" type="button">
                全部 Agent
              </button>
              <button className="button button--select" type="button">
                全部状态
              </button>
              <button className="button button--primary" type="button">
                <CirclePlus size={16} />
                注册服务
              </button>
              <button className="button button--ghost" type="button">
                <RefreshCw size={16} />
                刷新状态
              </button>
            </div>
          }
        >
          <div className="table table--agents" data-ui-id="agent-service-table">
            <div className="table__head">
              <span>服务名称</span>
              <span>Agent</span>
              <span>项目目录</span>
              <span>端口</span>
              <span>PID</span>
              <span>状态</span>
              <span>健康检查</span>
              <span>最近活动</span>
              <span>操作</span>
            </div>
            <div className="table__body">
              {agentServicesPageData.rows.map((row, index) => (
                <div
                  key={row.id}
                  className={`table__row${index === 0 ? " table__row--active" : ""}`}
                >
                  <span className="table__service-cell">
                    <ServiceIcon kind={row.icon} />
                    <strong>{row.name}</strong>
                  </span>
                  <span>{row.agent}</span>
                  <span className="table__path-cell">{row.projectPath}</span>
                  <span>{row.port}</span>
                  <span>{row.pid}</span>
                  <span>
                    <StatusBadge compact text={row.statusText} tone={row.statusTone} />
                  </span>
                  <span>
                    <StatusBadge compact text={row.healthText} tone={row.healthTone} />
                  </span>
                  <span>{row.lastActivity}</span>
                  <span className="table__actions">
                    {row.actions.map((action) => (
                      <button key={action} className="icon-action" type="button" aria-label={action}>
                        {renderActionIcon(action)}
                      </button>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </SectionCard>

        <div className="agent-bottom-grid">
          <SectionCard title="服务日志： 商城前端（PID 52314）" dataUiId="agent-log-panel">
            <div className="tab-strip">
              <button className="tab-strip__item tab-strip__item--active" type="button">
                stdout
              </button>
              <button className="tab-strip__item" type="button">
                stderr
              </button>
              <div className="tab-strip__toggle">
                <span>暂停刷新</span>
                <button className="icon-action" type="button" aria-label="暂停刷新">
                  <Pause size={14} />
                </button>
              </div>
            </div>
            <div className="log-columns">
              <pre>{agentServicesPageData.logLines.join("\n")}</pre>
              <pre>{agentServicesPageData.stderrLines.join("\n")}</pre>
            </div>
          </SectionCard>

          <SectionCard title="MCP 调用记录（最近 20 条）" dataUiId="agent-calls-panel">
            <div className="call-list">
              {agentServicesPageData.calls.map((call) => (
                <article key={`${call.time}-${call.method}`} className="call-list__item">
                  <div className="call-list__meta">
                    <strong>{call.time}</strong>
                    <span>{call.method}</span>
                  </div>
                  <StatusBadge compact text={call.status} tone={call.tone} />
                  <p>{call.summary}</p>
                </article>
              ))}
            </div>
          </SectionCard>
        </div>
      </div>

      <aside className="page-column page-column--detail">
        <SectionCard title="服务详情" dataUiId="agent-detail-panel">
          <div className="detail-header">
            <ServiceIcon kind="bolt" />
            <div>
              <h3>商城前端</h3>
              <p>lsm-mcp 管理</p>
            </div>
            <StatusBadge compact text="在线" tone="online" />
          </div>

          <FieldShell label="服务名称" value="商城前端" />
          <KeyValueList items={agentServicesPageData.detailFields} />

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

          <button className="button button--ghost button--full" type="button">
            解除管理
          </button>

          <SectionCard title="结构化返回预览">
            <pre className="json-preview">{agentServicesPageData.conflictPreview}</pre>
          </SectionCard>
        </SectionCard>
      </aside>
    </div>
  );
}
