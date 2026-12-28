import { useState } from "react";

import { StaleBadge } from "../../components/StaleBadge";
import { WidgetFrame } from "../../components/WidgetFrame";
import { useNow } from "../../hooks/useNow";
import type { WidgetProps } from "../../types/widget";
import { formatDistanceToNowLabel } from "../../utils/date";
import type { NewsData, NewsItem, NewsSettings } from "./types";

// Longer summaries switch to a smaller size so that they still fit without scrolling.
const longSummaryLength = 250;

export function NewsWidget({ config, data, error, isEmpty, isHighlighted, status }: WidgetProps<NewsSettings, NewsData>) {
  useNow();
  const isStale = status === "stale";
  const isReady = data !== undefined && !isEmpty && status !== "error" && status !== "loading";

  if (isHighlighted && isReady) {
    return <NewsDetail isStale={isStale} items={data.items.slice(0, config.settings?.maxItems ?? 5)} />;
  }

  const frame = (
    <WidgetFrame cardPaddingClassName="p-0" error={error} hasData={data !== undefined} isEmpty={isEmpty} showHeading={false} showStaleBadge={false} status={status} title={config.title}>
      {data?.items[0] ? <NewsHome isStale={isStale} item={data.items[0]} /> : null}
    </WidgetFrame>
  );
  return isHighlighted ? <div className="h-full pt-20">{frame}</div> : frame;
}

function NewsHome({ isStale, item }: { isStale: boolean; item: NewsItem }) {
  return (
    <div className="news-home grid h-full [overflow-wrap:anywhere] grid-cols-[minmax(0,1fr)_auto] items-center gap-8 px-7">
      <p className="line-clamp-2 text-balance text-[28px] font-medium leading-[1.35] text-ink">{item.title}</p>
      <div className="whitespace-nowrap text-right text-[20px] leading-[1.4] text-ink-muted">
        {item.source ? <p>{item.source}</p> : null}
        {isStale ? <StaleBadge /> : item.publishedAt ? <p>{formatDistanceToNowLabel(item.publishedAt)}</p> : null}
      </div>
    </div>
  );
}

function NewsDetail({ isStale, items }: { isStale: boolean; items: NewsItem[] }) {
  const [chosenId, setChosenId] = useState<string>();
  // The chosen article can disappear with the next update.
  const article = items.find(({ id }) => id === chosenId) ?? items[0];

  if (!article) {
    return null;
  }

  return (
    <div className="widget-detail-root news-detail-root grid h-full grid-cols-[572px_minmax(0,1fr)] gap-4 pt-20">
      <ul className="widget-detail-list news-detail-list grid min-h-0 gap-2" style={{ gridTemplateRows: `repeat(${Math.max(items.length, 5)}, minmax(0, 1fr))` }}>
        {items.map((item) => {
          const isSelected = item === article;

          return (
            <li key={item.id} className="min-h-0">
              <button type="button" aria-pressed={isSelected} className={`grid h-full w-full content-center gap-1.5 overflow-hidden rounded-[28px] px-7 text-left ${isSelected ? "bg-surface" : ""}`} onClick={() => setChosenId(item.id)}>
                <span className={`line-clamp-3 [overflow-wrap:anywhere] text-[27px] leading-[1.4] ${isSelected ? "font-medium" : ""}`}>{item.title}</span>
                {item.publishedAt ? <span className="text-[20px] leading-[1.25] text-ink-muted">{formatDistanceToNowLabel(item.publishedAt)}</span> : null}
              </button>
            </li>
          );
        })}
      </ul>
      <NewsArticle key={article.id} isStale={isStale} item={article} />
    </div>
  );
}

function NewsArticle({ isStale, item }: { isStale: boolean; item: NewsItem }) {
  const summary = item.summary ?? "この記事の要約はありません。";

  return (
    <article className="widget-detail-primary widget-scroll-region news-detail-article min-h-0 overflow-y-auto [overflow-wrap:anywhere] rounded-[var(--radius-card)] bg-surface px-[52px] py-11">
      <h2 className="text-[42px] font-medium leading-[1.4]">{item.title}</h2>
      <div className="mb-[22px] mt-3.5 flex items-center gap-6 text-[24px] leading-[1.25] text-ink-muted">
        {item.source ? <p>{item.source}</p> : null}
        {item.publishedAt ? <p>{formatDistanceToNowLabel(item.publishedAt)}</p> : null}
        {isStale ? <StaleBadge /> : null}
      </div>
      <p className={`text-ink-soft ${summary.length > longSummaryLength ? "text-[25px] leading-[1.68]" : "text-[29px] leading-[1.8]"}`}>{summary}</p>
    </article>
  );
}
