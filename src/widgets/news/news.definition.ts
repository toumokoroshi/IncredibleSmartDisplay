import { createNewsService } from "../../services/news/newsService";
import { NewsWidget } from "./NewsWidget";
import { newsDataSchema, newsSettingsSchema } from "./schema";
import type { NewsData } from "./types";

export const newsDefinition = {
  type: "news",
  component: NewsWidget,
  settingsSchema: newsSettingsSchema,
  createService: createNewsService,
  fallbackArea: "sub-right",
  defaultRefreshIntervalSec: 1800,
  cacheTtlHours: 12,
  dataSchema: newsDataSchema,
  isEmpty: (data: NewsData) => data.items.length === 0,
  detailDisplayMode: "news",
} as const;
