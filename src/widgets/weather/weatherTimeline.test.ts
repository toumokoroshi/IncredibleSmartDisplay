import { describe, expect, it } from "vitest";

import type { WeatherDailySummary, WeatherHourlyPoint } from "./types";
import { buildTimeline, getUpcomingHours } from "./weatherTimeline";

// Without an offset, as Open-Meteo sends them: local time.
function hour(time: string, overrides: Partial<WeatherHourlyPoint> = {}): WeatherHourlyPoint {
  return { tempC: 20, time, ...overrides };
}

describe("getUpcomingHours", () => {
  it("drops the hours already gone and keeps the hour that starts now", () => {
    const hourly = [hour("2026-05-20T06:00"), hour("2026-05-20T12:00"), hour("2026-05-21T06:00")];

    expect(getUpcomingHours(hourly, new Date("2026-05-20T07:25"))).toEqual(hourly.slice(1));
    expect(getUpcomingHours(hourly, new Date("2026-05-20T12:00"))).toEqual(hourly.slice(1));
    expect(getUpcomingHours(hourly, new Date("2026-05-22T00:00"))).toEqual([]);
  });
});

describe("buildTimeline", () => {
  it("puts sunrise and sunset between the hours, but not outside them", () => {
    const daily: WeatherDailySummary[] = [
      { label: "今日", sunrise: "2026-05-20T04:32", sunset: "2026-05-20T18:45" },
      { label: "明日", sunrise: "2026-05-21T04:31" },
    ];
    const columns = buildTimeline([hour("2026-05-20T18:00"), hour("2026-05-20T19:00"), hour("2026-05-21T00:00")], daily);

    expect(columns.map(({ kind, time }) => [kind, time])).toEqual([
      ["hour", "2026-05-20T18:00"],
      ["sun", "2026-05-20T18:45"],
      ["hour", "2026-05-20T19:00"],
      ["hour", "2026-05-21T00:00"],
    ]);
    expect(columns.map((column) => column.kind === "hour" && column.isNewDay)).toEqual([false, false, false, true]);
  });

  it("joins neighbouring rainy hours into one band, across sunset", () => {
    const daily: WeatherDailySummary[] = [{ label: "今日", sunset: "2026-05-20T18:45" }];
    const rain = [30, 60, 50, 40, 70];
    const columns = buildTimeline(rain.map((precipitationProbabilityPercent, index) => hour(`2026-05-20T${17 + index}:00`, { precipitationProbabilityPercent })), daily);

    expect(columns.map(({ rainMark }) => rainMark)).toEqual([
      undefined,
      { isFirst: true, isLast: false },
      { isFirst: false, isLast: false },
      { isFirst: false, isLast: true },
      undefined,
      { isFirst: true, isLast: true },
    ]);
  });

  it("marks the high and low of each day, but nothing on a flat day", () => {
    const columns = buildTimeline(
      [hour("2026-05-20T06:00", { tempC: 14 }), hour("2026-05-20T12:00", { tempC: 25 }), hour("2026-05-20T18:00", { tempC: 19 }), hour("2026-05-21T06:00", { tempC: 14.1 }), hour("2026-05-21T12:00", { tempC: 14.2 })],
      [],
    );

    expect(columns.map((column) => column.kind === "hour" && column.extreme)).toEqual(["low", "high", undefined, undefined, undefined]);
  });

  it("is empty without hours", () => {
    expect(buildTimeline([], [])).toEqual([]);
  });
});
