import { describe, expect, it } from "vitest";

import {
  formatHourNumber,
  formatMeters,
  formatMinuteTime,
  formatPercent,
  formatPrecipitation,
  formatTemp,
  formatWindDirection,
  getSunEventLabel,
} from "./weatherFormatters";

describe("weatherFormatters", () => {
  it("formats weather measurements with fallbacks", () => {
    expect(formatTemp(21.6)).toBe("22℃");
    expect(formatTemp()).toBe("--℃");
    expect(formatPercent(54.4)).toBe("54%");
    expect(formatPercent()).toBe("--%");
    expect(formatMeters(18)).toBe("5m");
    expect(formatMeters()).toBe("--");
    expect(formatPrecipitation(2)).toBe("2mm");
    expect(formatPrecipitation(2.25)).toBe("2.3mm");
    expect(formatPrecipitation(0)).toBe("");
    expect(formatPrecipitation()).toBe("");
  });

  it("formats wind direction and sun event labels", () => {
    expect(formatWindDirection()).toBe("--");
    expect(formatWindDirection(0)).toBe("北");
    expect(formatWindDirection(45)).toBe("北東");
    expect(formatWindDirection(225)).toBe("南西");
    expect(getSunEventLabel("sunrise")).toBe("日の出");
    expect(getSunEventLabel("sunset")).toBe("日の入");
  });

  it("formats valid and invalid times", () => {
    expect(formatHourNumber("not-a-date")).toBe("--");
    expect(formatMinuteTime("not-a-date")).toBe("--");
    expect(formatHourNumber("2026-05-20T08:30:00+09:00")).not.toBe("--");
    expect(formatMinuteTime("2026-05-20T08:30:00+09:00")).not.toBe("--");
  });
});
