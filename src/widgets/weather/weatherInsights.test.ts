import { describe, expect, it } from "vitest";

import type { WeatherDailySummary, WeatherDisplayCondition, WeatherHourlyPoint } from "./types";
import { getDailyJudgementSummary } from "./weatherInsights";

const condition: WeatherDisplayCondition = {
  isDaytime: true,
  kind: "clear",
  label: "Clear",
  modifiers: [],
  transition: "stable",
};

describe("weatherInsights", () => {
  it.each([
    [{ condition: { ...condition, modifiers: ["thunder"] }, label: "Today" }, [], "雷雨に注意"],
    [{ label: "Today", precipitationProbabilityPercent: 60 }, [], "傘があると安心"],
    [{ label: "Today", maxWindSpeedKph: 30 }, [], "風が強め"],
    [{ apparentHighTempC: 32, label: "Today" }, [], "昼は暑さに注意"],
    [{ apparentHighTempC: 29, label: "Today" }, [], "昼は暖かく感じる"],
    [{ label: "Today", lowTempC: 8 }, [], "朝晩は冷える"],
    [{ highTempC: 25, label: "Today", lowTempC: 12 }, [], "寒暖差に注意"],
    [{ label: "Today", uvIndexMax: 6 }, [], "紫外線対策を忘れずに"],
    [{ label: "Today" }, [{ precipitationMm: 1.2, tempC: 20, time: "2026-05-20T10:00:00+09:00" }], "傘があると安心"],
    [{ label: "Today" }, [], "雨具なしでも心配なし"],
  ] satisfies Array<[WeatherDailySummary, WeatherHourlyPoint[], string]>)("returns daily judgement: %s", (summary, hourly, expected) => {
    expect(getDailyJudgementSummary(summary, hourly)).toBe(expected);
  });

  it("judges a day only by its own hours", () => {
    const hourly: WeatherHourlyPoint[] = [
      { precipitationMm: 0, tempC: 20, time: "2026-05-20T10:00" },
      { precipitationMm: 3, tempC: 20, time: "2026-05-21T10:00" },
    ];

    expect(getDailyJudgementSummary({ date: "2026-05-20", label: "Today" }, hourly)).toBe("雨具なしでも心配なし");
    expect(getDailyJudgementSummary({ date: "2026-05-21", label: "Tomorrow" }, hourly)).toBe("傘があると安心");
  });

  it("returns an empty judgement without a summary", () => {
    expect(getDailyJudgementSummary()).toBe("");
  });
});
