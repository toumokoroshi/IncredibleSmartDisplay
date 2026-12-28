import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { WidgetConfig } from "../../types/widget";
import { mockNewsData } from "../../test/mocks/news";
import { NewsWidget } from "./NewsWidget";
import type { NewsSettings } from "./types";

const config: WidgetConfig<NewsSettings> = {
  id: "news-main",
  type: "news",
  title: "News",
  enabled: true,
  refreshIntervalSec: 1800,
  order: 4,
  settings: {
    provider: "staticJson",
    url: "/data/news.json",
    maxItems: 5,
    showSource: true,
    showPublishedAt: true,
  },
};

describe("NewsWidget", () => {
  it("shows only the top headline on the home screen", () => {
    render(<NewsWidget config={config} data={mockNewsData} isEmpty={false} isHighlighted={false} status="success" />);

    expect(screen.queryByText("News")).not.toBeInTheDocument();
    expect(screen.queryByText("更新遅延")).not.toBeInTheDocument();
    expect(screen.getByText("政府、家庭向け電気料金支援の新方針を発表")).toBeInTheDocument();
  });

  it("says so on the home screen when the news is old", () => {
    render(<NewsWidget config={config} data={mockNewsData} isEmpty={false} isHighlighted={false} status="stale" />);

    expect(screen.getAllByText("更新遅延")).toHaveLength(1);
  });

  it("opens the detail on the top article and switches to the one tapped", () => {
    render(<NewsWidget config={config} data={mockNewsData} isEmpty={false} isHighlighted status="success" />);

    const article = screen.getByRole("article");
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
    expect(within(article).getByRole("heading")).toHaveTextContent("政府、家庭向け電気料金支援の新方針を発表");
    expect(within(article).getByText("夏の電力需要が高まる前に、補助制度と地域別の支援策を見直す方針です。")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /東京市場/ }));

    expect(screen.getByRole("article")).toHaveTextContent("為替の値動きが限定的となる中");
    expect(screen.getByRole("button", { pressed: true })).toHaveTextContent("東京市場");
  });

  it("falls back to the top article when the chosen one is gone", () => {
    const { rerender } = render(<NewsWidget config={config} data={mockNewsData} isEmpty={false} isHighlighted status="success" />);
    fireEvent.click(screen.getByRole("button", { name: /東京市場/ }));

    rerender(<NewsWidget config={config} data={{ items: mockNewsData.items.filter(({ id }) => id !== "2") }} isEmpty={false} isHighlighted status="success" />);

    expect(within(screen.getByRole("article")).getByRole("heading")).toHaveTextContent("政府、家庭向け電気料金支援の新方針を発表");
  });
});
