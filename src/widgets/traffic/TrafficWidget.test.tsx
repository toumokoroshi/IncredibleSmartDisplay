import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { WidgetConfig } from "../../types/widget";
import { mockTrafficLines } from "../../test/mocks/traffic";
import { TrafficWidget } from "./TrafficWidget";
import type { TrafficData, TrafficLineData, TrafficSettings } from "./types";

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

const suspendedLine: TrafficLineData = {
  id: "keio-line",
  name: "京王線",
  operator: "京王電鉄",
  status: "suspended",
  updatedAt: "2026-05-19T07:36:00+09:00",
  detail: "笹塚〜調布間",
  reason: "車両点検",
  recoveryEstimate: "未定",
  alternateTransport: "京王井の頭線",
};

const mixedLines: TrafficLineData[] = mockTrafficLines.map((line) =>
  line.id === "keio-line" ? suspendedLine : line,
);

const mixedData: TrafficData = {
  generatedAt: "2026-05-19T07:40:00+09:00",
  updatedAt: "2026-05-19T07:40:00+09:00",
  lines: mixedLines,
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
    { id: "tokyu-meguro", name: "東急目黒線", status: "suspended", updatedAt: "2026-05-19T07:40:00+09:00" },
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

  it("renders the detail screen headline and metrics when highlighted", () => {
    render(<TrafficWidget config={config} data={mixedData} isEmpty={false} isHighlighted status="success" />);

    expect(screen.getByText("現在の状況")).toBeInTheDocument();
    expect(screen.getByText("1路線で運転見合わせ")).toBeInTheDocument();
    expect(screen.getByText("経路変更を確認してください。")).toBeInTheDocument();
    expect(screen.getByText("見合わせを最優先")).toBeInTheDocument();
    expect(screen.getByText("登録路線")).toBeInTheDocument();
    expect(screen.getByText("8路線")).toBeInTheDocument();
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
