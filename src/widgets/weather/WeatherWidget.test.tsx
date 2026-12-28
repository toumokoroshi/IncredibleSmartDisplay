import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mockWeatherData } from "../../test/mocks/weather";
import type { WidgetConfig } from "../../types/widget";
import type { WeatherSettings } from "./types";
import { WeatherWidget } from "./WeatherWidget";

const config: WidgetConfig<WeatherSettings> = {
  enabled: true,
  id: "weather-main",
  order: 1,
  refreshIntervalSec: 1800,
  title: "Weather",
  type: "weather",
};

describe("WeatherWidget on the home screen", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-12T07:25:00+09:00"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the current weather and the next 24 hours without a heading", () => {
    render(<WeatherWidget config={config} data={mockWeatherData} isEmpty={false} status="success" />);

    expect(screen.getByText("23°")).toBeInTheDocument();
    expect(screen.getByText("晴れ時々くもり")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "これから24時間の予報。最高27°、最低15°、降水確率は最大35%" })).toBeInTheDocument();
    expect(screen.queryByText("Weather")).not.toBeInTheDocument();
    expect(screen.queryByText("更新遅延")).not.toBeInTheDocument();
  });

  it("marks old data once, and says when no upcoming hours are left", () => {
    vi.setSystemTime(new Date("2026-05-15T07:25:00+09:00"));
    render(<WeatherWidget config={config} data={mockWeatherData} isEmpty={false} status="stale" />);

    expect(screen.getAllByText("更新遅延")).toHaveLength(1);
    expect(screen.getByText("これからの時間別予報がありません")).toBeInTheDocument();
  });

  it("shows the error without inventing a temperature", () => {
    render(<WeatherWidget config={config} error={{ code: "NETWORK_ERROR", message: "Network unavailable" }} isEmpty={false} status="error" />);

    expect(screen.getByText("データを取得できません")).toBeInTheDocument();
    expect(screen.queryByText(/°/)).not.toBeInTheDocument();
  });
});
