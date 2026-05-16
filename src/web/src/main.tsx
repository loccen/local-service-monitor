import React from "react";
import ReactDOM from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { App } from "./App";
import "./styles.css";

function PlaceholderPage(props: { title: string; description: string }) {
  return (
    <section className="placeholder-page">
      <div className="placeholder-card">
        <h2>{props.title}</h2>
        <p>{props.description}</p>
      </div>
      <div className="placeholder-grid">
        <article className="placeholder-card">
          <h3>数据契约</h3>
          <p>等待接入真实 API、扫描结果和受管服务信息。</p>
        </article>
        <article className="placeholder-card">
          <h3>页面实现</h3>
          <p>等待根据原型图完成结构、视觉与交互实现。</p>
        </article>
      </div>
    </section>
  );
}

const router = createBrowserRouter([
  {
    path: "/",
    element: <App />,
    children: [
      {
        index: true,
        element: (
          <PlaceholderPage
            title="主机页骨架"
            description="主机列表、服务表格和详情抽屉将在前端子任务中补齐。"
          />
        )
      },
      {
        path: "/groups",
        element: (
          <PlaceholderPage
            title="分组页骨架"
            description="分组列表、组内服务表格和服务详情侧栏将在前端子任务中补齐。"
          />
        )
      },
      {
        path: "/agents",
        element: (
          <PlaceholderPage
            title="Agent 服务页骨架"
            description="受管服务表格、MCP 调用记录和日志摘要将在后续实现。"
          />
        )
      },
      {
        path: "/scans",
        element: (
          <PlaceholderPage
            title="扫描任务页骨架"
            description="任务进度、队列和失败原因将在扫描与 API 子任务中接入。"
          />
        )
      }
    ]
  }
]);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>
);

