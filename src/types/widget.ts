import type { ComponentType } from "react";
import type { ZodType } from "zod";
import type { DisplayMode } from "./command";

export type WidgetId = string;
export type WidgetType = "header" | "weather" | "calendar" | "stocks" | "news" | "traffic" | "petPhoto";
export type WidgetStatus = "idle" | "loading" | "success" | "error" | "stale" | "offline";

export type WidgetErrorCode =
  | "NETWORK_ERROR"
  | "CORS_ERROR"
  | "API_RATE_LIMIT"
  | "AUTH_ERROR"
  | "DATA_EMPTY"
  | "DATA_INVALID"
  | "TIMEOUT"
  | "UNKNOWN_ERROR";

export type WidgetError = {
  code: WidgetErrorCode;
  message: string;
  retryable?: boolean;
};

export type WidgetConfig<TSettings = unknown> = {
  id: WidgetId;
  type: string;
  title: string;
  enabled: boolean;
  refreshIntervalSec: number;
  order: number;
  settings?: TSettings;
};

export type WidgetDataResult<TData> = {
  data?: TData;
  status: WidgetStatus;
  lastFetchedAt?: string;
  error?: WidgetError;
  isEmpty?: boolean;
};

export type WidgetProps<TSettings = unknown, TData = unknown> = {
  config: WidgetConfig<TSettings>;
  data?: TData;
  status: WidgetStatus;
  error?: WidgetError;
  isEmpty?: boolean;
  isHighlighted?: boolean;
};

export type WidgetService<TSettings, TData> = {
  fetch(settings: TSettings): Promise<TData>;
};

export type WidgetDefinition<TSettings = unknown, TData = unknown> = {
  type: WidgetType;
  component: ComponentType<WidgetProps<TSettings, TData>>;
  settingsSchema: ZodType<TSettings>;
  createService?: () => WidgetService<TSettings, TData>;
  cacheTtlHours: number;
  // Contract for this widget's data; used to validate restored localStorage cache.
  dataSchema: ZodType<TData>;
  isEmpty: (data: TData) => boolean;
  detailDisplayMode?: DisplayMode;
  // For data generated on the server: a successful fetch can still return an old file when generation has stopped,
  // so the widget turns stale once the data itself is older than this.
  freshness?: {
    getGeneratedAt: (data: TData) => string | undefined;
    maxAgeMinutes: number;
  };
  // Date-dependent widgets refetch right after local midnight so "today" labels and forecasts roll over.
  refreshAtMidnight?: boolean;
};

export type AnyWidgetDefinition = WidgetDefinition<any, any>;
export type WidgetRegistry = Record<string, AnyWidgetDefinition>;
