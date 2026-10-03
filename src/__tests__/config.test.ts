import { describe, expect, it } from "vitest";

import { dashboardConfig } from "../config/dashboard.config";
import { validateDashboardConfig } from "../config/validateConfig";
import { widgetRegistry } from "../registry/widgetRegistry";

describe("config validation", () => {
  it("has enabled widgets resolvable in registry", () => {
    const enabledWidgets = dashboardConfig.widgets.filter((widget) => widget.enabled);
    expect(enabledWidgets.every((widget) => widget.type in widgetRegistry)).toBe(true);
  });

  it("marks only the widget with a negative refreshIntervalSec as invalid", () => {
    const original = dashboardConfig.widgets[0].refreshIntervalSec;
    dashboardConfig.widgets[0].refreshIntervalSec = -1;

    try {
      const result = validateDashboardConfig();
      const [invalidWidget, ...otherWidgets] = result.widgets;

      expect(invalidWidget?.id).toBe(dashboardConfig.widgets[0].id);
      expect(invalidWidget?.settingsError).toBeDefined();
      expect(otherWidgets.every((widget) => widget.settingsError === undefined)).toBe(true);
      expect(result.warnings).toContainEqual({ code: "INVALID_REFRESH_INTERVAL", field: "refreshIntervalSec", widgetId: dashboardConfig.widgets[0].id });
    } finally {
      dashboardConfig.widgets[0].refreshIntervalSec = original;
    }
  });
});
