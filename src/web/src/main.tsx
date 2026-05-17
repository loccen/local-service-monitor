import React from "react";
import ReactDOM from "react-dom/client";
import {
  Navigate,
  createBrowserRouter,
  RouterProvider
} from "react-router-dom";
import { App } from "./App";
import { AgentServicesPage } from "./pages/AgentServicesPage";
import { GroupsPage } from "./pages/GroupsPage";
import { HostsPage } from "./pages/HostsPage";
import { ScansPage } from "./pages/ScansPage";
import { SettingsPage } from "./pages/SettingsPage";
import "./styles.css";

const router = createBrowserRouter([
  {
    path: "/",
    element: <App />,
    children: [
      {
        index: true,
        element: <Navigate replace to="/hosts" />
      },
      {
        path: "/hosts",
        element: <HostsPage />
      },
      {
        path: "/groups",
        element: <GroupsPage />
      },
      {
        path: "/groups/:groupId",
        element: <GroupsPage />
      },
      {
        path: "/agent-services",
        element: <AgentServicesPage />
      },
      {
        path: "/scans",
        element: <ScansPage />
      },
      {
        path: "/settings",
        element: <SettingsPage />
      }
    ]
  }
]);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>
);
