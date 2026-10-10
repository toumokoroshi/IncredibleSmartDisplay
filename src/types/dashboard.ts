import type { ColorSchemeSetting } from "../utils/colorScheme";
import type { DisplayMode } from "./command";
import type { WidgetConfig, WidgetStatus } from "./widget";

export type HeaderStatus = {
  online: boolean;
  lastSyncedAt?: string;
  refreshingCount: number;
  errorCount: number;
  staleCount: number;
};

export type DashboardConfig = {
  app: {
    locationName: string;
    defaultDisplayMode: DisplayMode;
    autoReload: {
      enabled: boolean;
      intervalMinutes: number;
    };
    colorScheme: ColorSchemeSetting;
  };
  widgets: WidgetConfig[];
};

export type WidgetStatusMap = Record<string, WidgetStatus>;
