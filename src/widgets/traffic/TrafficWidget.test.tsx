import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { WidgetConfig } from "../../types/widget";
import { TrafficWidget } from "./TrafficWidget";
import type { TrafficData, TrafficSettings } from "./types";

const config: WidgetConfig<TrafficSettings> = {
  id: "traffic-main",
  type: "traffic",
  title: "Traffic",
  enabled: true,
  refreshIntervalSec: 300,
  order: 5,
  settings: {
    provider: "staticJson",
    url: "/data/traffic.json",
    maxItems: 8,
    showLineUpdatedAt: true,
    allowLocalOverride: false,
    lines: [],
  },
};

const homeConfig: WidgetConfig<TrafficSettings> = {
  ...config,
  settings: {
    ...(config.settings as TrafficSettings),
    lines: [
      { id: "toei-mita", name: "都営三田線", priority: 1 },
      { id: "tokyu-meguro", name: "東急目黒線", priority: 2 },
      { id: "jr-east-yamanote", name: "山手線", priority: 3 },
    ],
  },
};

// The service puts affected lines first, and the third line is missing.
const homeData: TrafficData = {
  updatedAt: "2026-05-19T07:40:00+09:00",
  lines: [
    { id: "tokyu-meguro", name: "東急目黒線", status: "suspended", statusText: "車両点検の影響で、運転を見合わせています。", updatedAt: "2026-05-19T07:40:00+09:00" },
    { id: "toei-mita", name: "都営三田線", status: "normal", updatedAt: "2026-05-19T07:40:00+09:00" },
  ],
};

describe("TrafficWidget", () => {
  it("shows one tile per configured line in a fixed order on the home screen", () => {
    render(<TrafficWidget config={homeConfig} data={homeData} isEmpty={false} isHighlighted={false} status="success" />);

    expect(screen.queryByText("Traffic")).not.toBeInTheDocument();
    const tiles = screen.getAllByRole("listitem");
    expect(tiles.map((tile) => tile.dataset.tone)).toEqual(["normal", "suspended", "unknown"]);
    expect(tiles[0]).toHaveTextContent("I都営三田線平常");
    expect(tiles[1]).toHaveTextContent("MG東急目黒線見合わせ");
    expect(tiles[2]).toHaveTextContent("JY山手線未確認");
  });

  it("replaces the status with the age of the data when it is old", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-19T10:45:00+09:00"));
    try {
      render(<TrafficWidget config={homeConfig} data={homeData} isEmpty={false} isHighlighted={false} status="stale" />);

      const tiles = screen.getAllByRole("listitem");
      expect(tiles.map((tile) => tile.dataset.tone)).toEqual(["unknown", "unknown", "unknown"]);
      expect(tiles[0]).toHaveTextContent("前回 平常3時間前");
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows the same lines in the same order in detail, with what the operator says", () => {
    render(<TrafficWidget config={homeConfig} data={homeData} isEmpty={false} isHighlighted status="success" />);

    const lines = screen.getAllByRole("listitem");
    expect(lines.map((item) => item.dataset.tone)).toEqual(["normal", "suspended", "unknown"]);
    expect(lines[1]).toHaveTextContent("MG東急目黒線見合わせ車両点検の影響で、運転を見合わせています。07:40 時点");
    expect(lines[2]).toHaveTextContent("JY山手線未確認運行情報を取得できません。");
  });

  it("keeps old data from passing for the current state in detail", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-19T10:45:00+09:00"));
    try {
      render(<TrafficWidget config={homeConfig} data={homeData} isEmpty={false} isHighlighted status="stale" />);

      const lines = screen.getAllByRole("listitem");
      expect(lines.map((item) => item.dataset.tone)).toEqual(["unknown", "unknown", "unknown"]);
      expect(lines[1]).toHaveTextContent("3時間前前回は「見合わせ」。車両点検の影響で");
    } finally {
      vi.useRealTimers();
    }
  });

  it("never looks normal when the data cannot be fetched", () => {
    const error = { code: "NETWORK_ERROR", message: "Network unavailable", retryable: true } as const;
    const { rerender } = render(<TrafficWidget config={homeConfig} error={error} isEmpty={false} status="error" />);
    expect(screen.getAllByText("未確認")).toHaveLength(3);
    expect(screen.queryByText("平常")).not.toBeInTheDocument();

    rerender(<TrafficWidget config={homeConfig} isEmpty={false} status="loading" />);
    expect(screen.getByText("読み込み中")).toBeInTheDocument();

    rerender(<TrafficWidget config={config} error={error} isEmpty={false} status="error" />);
    expect(screen.getByText("Network unavailable")).toBeInTheDocument();
  });
});
