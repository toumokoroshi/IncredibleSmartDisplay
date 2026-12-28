import { describe, expect, it } from "vitest";

import type { WeatherHourlyPoint } from "./types";
import { buildHomeChart, chartWidth, type HomeChart } from "./weatherHomeChart";

const now = new Date("2026-12-28T07:25:00+09:00");

function hourly({ rain = () => 0, temp = () => 10 }: { rain?: (hour: number) => number | undefined; temp?: (hour: number) => number } = {}): WeatherHourlyPoint[] {
  return Array.from({ length: 48 }, (_, index) => ({
    precipitationProbabilityPercent: rain(index),
    tempC: temp(index),
    time: `2026-12-${28 + Math.floor(index / 24)}T${String(index % 24).padStart(2, "0")}:00`,
  }));
}

function build(input: Parameters<typeof hourly>[0], at = now) {
  const chart = buildHomeChart(hourly(input), at);
  expect(chart).not.toBeNull();
  return chart as HomeChart;
}

const rainTexts = (chart: HomeChart) => chart.columns.map(({ rain }) => rain?.percent);

describe("buildHomeChart", () => {
  it("shows eight columns three hours apart from now on, naming the new day", () => {
    expect(build({}).columns.map(({ hourLabel }) => hourLabel)).toEqual(["9時", "12時", "15時", "18時", "21時", "29日", "3時", "6時"]);
  });

  it("keeps every column and the curve inside the card at any time of day", () => {
    for (let hour = 0; hour < 24; hour += 1) {
      const chart = build({}, new Date(`2026-12-28T${String(hour).padStart(2, "0")}:10:00+09:00`));
      expect(chart.columns).toHaveLength(8);
      expect(chart.columns[0]?.x).toBeGreaterThanOrEqual(50);
      expect(chart.columns[7]?.x).toBeLessThanOrEqual(chartWidth - 40);
    }
  });

  it("returns null when no upcoming hours are left", () => {
    expect(buildHomeChart(hourly(), new Date("2026-12-30T08:00:00+09:00"))).toBeNull();
    expect(buildHomeChart([], now)).toBeNull();
  });

  it("marks the real high even when it falls between two columns", () => {
    const chart = build({ temp: (hour) => (hour === 13 ? 14 : hour === 30 ? 1 : 8) });
    const high = chart.columns.find(({ spot }) => spot.extreme === "high");

    expect(high?.hourLabel).toBe("12時");
    expect(high?.spot.tempC).toBe(14);
    expect(high?.spot.x).toBeGreaterThan(high?.x ?? 0);
    expect(chart.columns.find(({ spot }) => spot.extreme === "low")?.hourLabel).toBe("6時");
  });

  it("singles out no temperature when the day is flat, and ignores hours already gone", () => {
    const chart = build({ temp: (hour) => (hour < 7 ? -5 : 10) });
    expect(chart.columns.every(({ spot }) => spot.extreme === undefined)).toBe(true);
    expect(chart.lowTempC).toBe(10);
  });

  it("draws a band only from 50%", () => {
    expect(build({ rain: (hour) => (hour === 18 ? 49 : 0) }).bands).toHaveLength(0);
    expect(build({ rain: (hour) => (hour === 18 ? 50 : 0) }).bands).toMatchObject([{ percent: 50 }]);
  });

  it("covers every rainy hour with one band and hides the numbers beneath it", () => {
    const chart = build({ rain: (hour) => (hour >= 17 && hour <= 22 ? hour * 4 : 10) });
    const [band] = chart.bands;
    const [column18, column21] = [chart.columns[3], chart.columns[4]];

    expect(chart.bands).toHaveLength(1);
    expect(band?.percent).toBe(88);
    expect((band?.center ?? 0) - (band?.width ?? 0) / 2).toBeLessThan(column18?.x ?? 0);
    expect((band?.center ?? 0) + (band?.width ?? 0) / 2).toBeGreaterThan(column21?.x ?? 0);
    expect(rainTexts(chart)).toEqual([10, 10, 10, undefined, undefined, 10, 10, 10]);
  });

  it("never lets a band overlap a number or leave the card, wherever a short shower falls", () => {
    for (let start = 8; start <= 30; start += 1) {
      for (let length = 1; length <= 5; length += 1) {
        const chart = build({ rain: (hour) => (hour >= start && hour < start + length ? 70 : 20) });
        const [band] = chart.bands;
        expect(chart.bands).toHaveLength(1);
        if (!band) {
          continue;
        }
        const left = band.center - band.width / 2;
        const right = band.center + band.width / 2;
        expect(left).toBeGreaterThanOrEqual(0);
        expect(right).toBeLessThanOrEqual(chartWidth);
        for (const { rain, x } of chart.columns) {
          if (rain) {
            expect(x + 28 <= left || x - 28 >= right).toBe(true);
          }
        }
      }
    }
  });

  it("joins showers too close to be drawn apart", () => {
    const chart = build({ rain: (hour) => (hour === 14 ? 60 : hour === 16 ? 80 : 0) });
    expect(chart.bands).toMatchObject([{ endTime: "2026-12-28T16:00", percent: 80, startTime: "2026-12-28T14:00" }]);
  });

  it("marks the peak without a band, including one between two columns", () => {
    const chart = build({ rain: (hour) => (hour === 17 ? 40 : 10) });
    expect(rainTexts(chart)).toEqual([10, 10, 10, 40, 10, 10, 10, 10]);
    expect(chart.columns.findIndex(({ rain }) => rain?.isPeak)).toBe(3);
  });

  it("tells a dry forecast from a missing one", () => {
    expect(build({}).maxRainPercent).toBe(0);
    expect(build({ rain: () => undefined }).maxRainPercent).toBeUndefined();
  });
});
