type NewsBaseSettings = {
  maxItems: number;
  showSource: boolean;
  showPublishedAt: boolean;
};

export type StaticJsonNewsSettings = NewsBaseSettings & {
  provider: "staticJson";
  url: string;
  cacheBusterIntervalSec?: number;
};

export type NewsSettings = StaticJsonNewsSettings;

export type NewsItem = {
  id: string;
  title: string;
  summary?: string;
  category?: string;
  priority?: "top" | "normal";
  source?: string;
  publishedAt?: string;
};

export type NewsData = {
  generatedAt?: string;
  items: NewsItem[];
};
