import {
  Activity,
  Boxes,
  CircleDot,
  MonitorCog,
  Network,
  RefreshCw,
  Settings2
} from "lucide-react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useRuntimeController } from "./data/runtime";
import { toRuntimeOverview } from "./data/view-models";

const navigationItems = [
  { to: "/hosts", label: "主机", icon: Network },
  { to: "/groups", label: "分组", icon: Boxes },
  { to: "/agent-services", label: "Agent 服务", icon: MonitorCog },
  { to: "/scans", label: "扫描任务", icon: Activity }
];

export function App() {
  const location = useLocation();
  const showExtraRefresh = location.pathname.startsWith("/groups");
  const settingsActive = location.pathname.startsWith("/settings");
  const runtime = useRuntimeController();
  const runtimeOverview = toRuntimeOverview(runtime.resource.data);
  const toolbarError = runtime.resource.error && !runtime.resource.data
    ? runtime.resource.error
    : runtime.actionMessage;

  return (
    <div className="app-shell">
      <aside className="sidebar" data-ui-id="app-sidebar">
        <div className="brand">
          <div className="brand__badge">LSM</div>
          <div>
            <strong>Local Service Monitor</strong>
            <p>本机与局域网服务监控台</p>
          </div>
        </div>

        <nav className="nav">
          {navigationItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                className={({ isActive }) =>
                  isActive ? "nav__item nav__item--active" : "nav__item"
                }
                to={item.to}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </aside>

      <main className="main-panel">
        <header className="toolbar" data-ui-id="app-toolbar">
          <div className="toolbar__main">
            <div className="toolbar__meta-list">
              <div className="toolbar__meta-item">
                <span>当前子网</span>
                <strong>{runtimeOverview.activeCidr}</strong>
              </div>
              <div className="toolbar__meta-item">
                <span>扫描后端</span>
                <strong className="toolbar__backend">{runtimeOverview.scannerBackend}</strong>
              </div>
              <div className="toolbar__meta-item">
                <span>最近扫描</span>
                <strong>{runtimeOverview.lastScanAt}</strong>
              </div>
              <button
                className="icon-action icon-action--toolbar"
                onClick={runtime.resource.refresh}
                type="button"
                aria-label="刷新顶部状态"
              >
                <RefreshCw size={18} />
              </button>
            </div>
            <p className="toolbar__hint">{toolbarError ?? runtimeOverview.refreshNote}</p>
          </div>
          <div className="toolbar__actions">
            <button
              className="button button--primary"
              disabled={runtime.pendingScanMode !== null}
              onClick={() => void runtime.triggerScan("quick")}
              type="button"
            >
              <CircleDot size={16} />
              {runtime.pendingScanMode === "quick" ? "轻量扫描中" : "轻量扫描"}
            </button>
            <button
              className="button button--secondary"
              disabled={runtime.pendingScanMode !== null}
              onClick={() => void runtime.triggerScan("full")}
              type="button"
            >
              <CircleDot size={16} />
              {runtime.pendingScanMode === "full" ? "全端口扫描中（耗时）" : "全端口扫描（耗时）"}
            </button>
            <NavLink
              className={settingsActive ? "button button--ghost button--nav-active" : "button button--ghost"}
              to="/settings"
            >
              <Settings2 size={16} />
              配置
            </NavLink>
            {showExtraRefresh ? (
              <button
                className="icon-action icon-action--toolbar"
                onClick={runtime.resource.refresh}
                type="button"
                aria-label="刷新当前分组"
              >
                <RefreshCw size={18} />
              </button>
            ) : null}
          </div>
        </header>

        <section className="app-content">
          <Outlet context={runtime} />
        </section>
      </main>
    </div>
  );
}
