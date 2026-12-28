import { describe, expect, it } from "vitest";

import type { WeatherData, WeatherDisplayCondition } from "./types";
import { getRepresentativeKind, getUpcomingDays } from "./weatherDaily";

const data = { conditionLabel: "晴れ", currentTempC: 20, updatedAt: "2026-05-30T07:00:00+09:00" } as WeatherData;

describe("getUpcomingDays", () => {
  it("names today, tomorrow, and the days after them across the end of a month", () => {
    const dailyForecast = ["2026-05-29", "2026-05-30", "2026-05-31", "2026-06-01"].map((date) => ({ date, label: "古いラベル" }));
    const days = getUpcomingDays({ ...data, dailyForecast }, new Date("2026-05-30T23:30"));

    expect(days.map(({ isNear, name, weekday }) => [name, weekday, isNear])).toEqual([
      ["今日", "(土)", true],
      ["明日", "(日)", true],
      ["1日", "(月)", false],
    ]);
  });

  it("falls back to the single day of a forecast without days", () => {
    expect(getUpcomingDays({ ...data, highTempC: 25 }, new Date("2026-05-30T07:00"))).toMatchObject([{ date: "2026-05-30", highTempC: 25, name: "今日" }]);
  });
});

describe("getRepresentativeKind", () => {
  const base: WeatherDisplayCondition = { isDaytime: true, kind: "clear", label: "晴れ", modifiers: [], transition: "stable" };

  it("lets rain and snow win over the sky around them", () => {
    expect(getRepresentativeKind(base)).toBe("clear");
    expect(getRepresentativeKind({ ...base, secondaryKind: "rain", transition: "then" })).toBe("rain");
    expect(getRepresentativeKind({ ...base, kind: "snow", secondaryKind: "overcast", transition: "then" })).toBe("snow");
    expect(getRepresentativeKind({ ...base, secondaryKind: "overcast", transition: "then" })).toBe("clear");
  });
});
