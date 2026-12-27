import { createNewsService } from "../../services/news/newsService";
import { NewsWidget } from "./NewsWidget";
import { newsDataSchema, newsSettingsSchema } from "./schema";
import type { NewsData } from "./types";

export const newsDefinition = {
  type: "news",
  component: NewsWidget,
  settingsSchema: newsSettingsSchema,
  createService: createNewsService,
  cacheTtlHours: 12,
  dataSchema: newsDataSchema,
  isEmpty: (data: NewsData) => data.items.length === 0,
  // Generated and fetched every 30 minutes each, so healthy data stays under about 60 minutes old.
  freshness: {
    getGeneratedAt: (data: NewsData) => data.generatedAt,
    maxAgeMinutes: 90,
  },
  detailDisplayMode: "news",
} as const;
