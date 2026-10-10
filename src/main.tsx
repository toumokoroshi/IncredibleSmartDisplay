import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import App from "./app/App";
import { dashboardConfig } from "./config/dashboard.config";
import "./index.css";
import { applyColorScheme } from "./utils/colorScheme";
import { exposeLayoutProbe } from "./utils/exposeLayoutProbe";

// Set the theme before the first render so a night-time load does not flash the light theme.
applyColorScheme(dashboardConfig.app.colorScheme);
exposeLayoutProbe();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
