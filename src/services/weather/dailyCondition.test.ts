import { describe, expect, it } from "vitest";

import type { WeatherConditionKind, WeatherDisplayCondition, WeatherHourlyPoint } from "../../widgets/weather";
import { formatConditionLabel } from "../../widgets/weather/weatherConditionDisplay";
import { summarizeDayCondition } from "./dailyCondition";

const date = "2026-05-30";
const fallback: WeatherDisplayCondition = { isDaytime: true, kind: "heavyRain", label: "大雨", modifiers: [], transition: "stable" };

// One letter an hour from midnight: clear, partly cloudy, overcast, rain, heavy rain, snow.
const kinds: Record<string, WeatherConditionKind> = { c: "clear", h: "heavyRain", o: "overcast", p: "partlyCloudy", r: "rain", s: "snow" };

function toHourly(letters: string): WeatherHourlyPoint[] {
  return [...letters.replaceAll(" ", "")].map((letter, hour) => ({
    condition: { isDaytime: true, kind: kinds[letter] as WeatherConditionKind, label: "", modifiers: [], transition: "stable" },
    tempC: 20,
    time: `${date}T${String(hour).padStart(2, "0")}:00`,
  }));
}

describe("summarizeDayCondition", () => {
  // Night until 6, morning until 15, then the rest of the day.
  it.each([
    ["the same all day", "cccccc ccccccccc ccccccccc", "晴れ"],
    ["rain only while people sleep", "rrrrrr ccccccccc ccccccccc", "晴れ"],
    ["a change in the afternoon", "cccccc ccccccccc rrrrrrrrr", "晴れ のち 雨"],
    ["a few wet hours", "cccccc ccccccccc rrccccccc", "晴れ 一時 雨"],
    ["wet hours on and off", "oooooo rroooorro orroooooo", "くもり 時々 雨"],
    ["a single wet hour", "cccccc ccccccccc rcccccccc", "晴れ"],
    ["some cloud", "cccccc oocccccoo occcccccc", "晴れ 時々 くもり"],
    ["rain that a change of the sky would hide", "cccccc ccccccccc oooooorrr", "晴れ 一時 雨"],
    ["snow", "oooooo ooooooooo sssssssss", "くもり のち 雪"],
  ])("sums up %s", (_, letters, expected) => {
    expect(formatConditionLabel(summarizeDayCondition(date, toHourly(letters), fallback))).toBe(expected);
  });

  it("does not call an hour of heavy rain a day of heavy rain", () => {
    expect(summarizeDayCondition(date, toHourly("oooooo rrrrrhrrr rrrrrrrrr"), fallback).kind).toBe("rain");
  });

  it("keeps the summary of the source when too few hours are known", () => {
    expect(summarizeDayCondition(date, toHourly("cccccc cccc"), fallback)).toBe(fallback);
    expect(summarizeDayCondition("2026-06-01", toHourly("cccccc ccccccccc ccccccccc"), fallback)).toBe(fallback);
  });
});
