import { afterEach, describe, expect, it } from "vitest";

import { applyColorScheme, getSunTimes, resolveColorScheme } from "./colorScheme";

const tokyo = { latitude: 35.6812, longitude: 139.7671 };
const sunTimesSetting = { mode: "sunTimes" as const, ...tokyo };

function expectWithinMinutes(actual: Date, expectedIso: string, minutes: number) {
  expect(Math.abs(actual.getTime() - new Date(expectedIso).getTime())).toBeLessThanOrEqual(minutes * 60_000);
}

function expectSunTimes(date: string, sunrise: string, sunset: string) {
  const sunTimes = getSunTimes(new Date(`${date}T12:00:00+09:00`), tokyo.latitude, tokyo.longitude);
  if ("polar" in sunTimes) {
    throw new Error("Tokyo always has a sunrise and sunset");
  }
  expectWithinMinutes(sunTimes.sunrise, `${date}T${sunrise}:00+09:00`, 2);
  expectWithinMinutes(sunTimes.sunset, `${date}T${sunset}:00+09:00`, 2);
}

describe("getSunTimes", () => {
  // Reference times from the National Astronomical Observatory of Japan (Tokyo), and Open-Meteo for 2026-10-10.
  it("matches published Tokyo sunrise and sunset times", () => {
    expectSunTimes("2026-10-10", "05:42", "17:12");
    expectSunTimes("2026-06-21", "04:25", "19:00");
    expectSunTimes("2026-12-22", "06:47", "16:32");
  });

  it("uses the local calendar day regardless of the time of day", () => {
    const early = getSunTimes(new Date("2026-10-10T00:30:00+09:00"), tokyo.latitude, tokyo.longitude);
    const late = getSunTimes(new Date("2026-10-10T23:30:00+09:00"), tokyo.latitude, tokyo.longitude);
    expect(early).toEqual(late);
  });

  it("reports polar day and polar night", () => {
    expect(getSunTimes(new Date("2026-06-21T12:00:00+09:00"), 80, 15)).toEqual({ polar: "day" });
    expect(getSunTimes(new Date("2026-12-21T12:00:00+09:00"), 80, 15)).toEqual({ polar: "night" });
  });
});

describe("resolveColorScheme", () => {
  it("is light between sunrise and sunset and dark otherwise", () => {
    expect(resolveColorScheme(sunTimesSetting, new Date("2026-10-10T05:30:00+09:00"))).toBe("dark");
    expect(resolveColorScheme(sunTimesSetting, new Date("2026-10-10T06:00:00+09:00"))).toBe("light");
    expect(resolveColorScheme(sunTimesSetting, new Date("2026-10-10T17:00:00+09:00"))).toBe("light");
    expect(resolveColorScheme(sunTimesSetting, new Date("2026-10-10T17:30:00+09:00"))).toBe("dark");
    expect(resolveColorScheme(sunTimesSetting, new Date("2026-10-10T23:59:00+09:00"))).toBe("dark");
  });

  it("returns a fixed scheme when configured", () => {
    expect(resolveColorScheme({ mode: "dark" }, new Date("2026-10-10T12:00:00+09:00"))).toBe("dark");
    expect(resolveColorScheme({ mode: "light" }, new Date("2026-10-10T23:00:00+09:00"))).toBe("light");
  });
});

describe("applyColorScheme", () => {
  afterEach(() => {
    delete document.documentElement.dataset.theme;
  });

  it("sets the theme attribute on the root element", () => {
    expect(applyColorScheme(sunTimesSetting, new Date("2026-10-10T21:00:00+09:00"))).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");

    applyColorScheme(sunTimesSetting, new Date("2026-10-11T09:00:00+09:00"));
    expect(document.documentElement.dataset.theme).toBe("light");
  });
});
