import { Activity, Boxes, MonitorCog, Network, Search } from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";

const navigationItems = [
  { to: "/", label: "主机", icon: Network },
  { to: "/groups", label: "分组", icon: Boxes },
  { to: "/agents", label: "Agent 服务", icon: MonitorCog },
  { to: "/scans", label: "扫描任务", icon: Activity }
];

export function App() {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand__badge">LSM</div>
          <div>
            <strong>Local Service Monitor</strong>
            <p>本机与局域网服务看板</p>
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
        <header className="toolbar">
          <div className="toolbar__headline">
            <h1>实施中</h1>
            <p>当前页面是骨架版本，后续将按原型补齐主机、分组和 Agent 服务布局。</p>
          </div>
          <div className="toolbar__actions">
            <div className="toolbar__meta">
              <span>当前子网</span>
              <strong>127.0.0.1/32</strong>
            </div>
            <button className="ghost-button" type="button">
              <Search size={16} />
              轻量扫描
            </button>
          </div>
        </header>

        <Outlet />
      </main>
    </div>
  );
}

