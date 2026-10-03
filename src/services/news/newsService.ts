import type { WidgetService } from "../../types/widget";
import { fetchStaticJson } from "../jsonProvider";
import { newsDataSchema } from "../../widgets/news/schema";
import type { NewsData, NewsSettings } from "../../widgets/news";

async function fetchStaticJsonNews(settings: NewsSettings) {
  const payload = await fetchStaticJson({
    cacheBusterIntervalSec: settings.cacheBusterIntervalSec,
    failureMessagePrefix: "Failed to fetch news JSON",
    invalidMessage: "Invalid news JSON",
    url: settings.url,
    validate: (value): value is NewsData => newsDataSchema.safeParse(value).success,
  });

  return {
    generatedAt: payload.generatedAt,
    items: payload.items.slice(0, settings.maxItems),
  };
}

export function createNewsService(): WidgetService<NewsSettings, NewsData> {
  return {
    fetch: fetchStaticJsonNews,
  };
}
