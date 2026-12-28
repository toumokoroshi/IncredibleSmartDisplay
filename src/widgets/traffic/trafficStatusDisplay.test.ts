import { describe, expect, it } from "vitest";

import {
  getActionSummary,
  getCounts,
  getHomeLines,
  getDetailHeadline,
  getDetailStatusLabel,
  getLineTextClass,
  getSeverityClasses,
  getStatusClass,
  getStatusLabel,
  getTrafficSeverity,
} from "./trafficStatusDisplay";
import type { TrafficLineData, TrafficSettings } from "./types";

function line(overrides: Partial<TrafficLineData>): TrafficLineData {
  return {
    id: "line",
    name: "路線",
    status: "normal",
    updatedAt: "2026-05-19T07:40:00+09:00",
    ...overrides,
  };
}

describe("getCounts", () => {
  it("counts delayed and partiallyDelayed lines together as delayed", () => {
    const counts = getCounts([line({ id: "a", status: "delayed" }), line({ id: "b", status: "partiallyDelayed" }), line({ id: "c", status: "normal" })]);
    expect(counts).toEqual({ affected: 2, delayed: 2, normal: 1, suspended: 0, total: 3, unknown: 0 });
  });

  it("does not fold unknown lines into normal or delayed", () => {
    const counts = getCounts([line({ id: "a", status: "unknown" }), line({ id: "b", status: "normal" })]);
    expect(counts.unknown).toBe(1);
    expect(counts.delayed).toBe(0);
    expect(counts.affected).toBe(1);
    expect(counts.normal).toBe(1);
  });
});

describe("getTrafficSeverity", () => {
  it("prioritizes suspended over delayed and unknown", () => {
    const counts = getCounts([line({ id: "a", status: "suspended" }), line({ id: "b", status: "delayed" }), line({ id: "c", status: "unknown" })]);
    expect(getTrafficSeverity(counts)).toBe("suspended");
  });

  it("prioritizes delayed over unknown when nothing is suspended", () => {
    const counts = getCounts([line({ id: "a", status: "delayed" }), line({ id: "b", status: "unknown" })]);
    expect(getTrafficSeverity(counts)).toBe("delayed");
  });

  it("reports unknown only when nothing is suspended or delayed", () => {
    const counts = getCounts([line({ id: "a", status: "unknown" }), line({ id: "b", status: "normal" })]);
    expect(getTrafficSeverity(counts)).toBe("unknown");
  });

  it("reports normal when every line is normal", () => {
    const counts = getCounts([line({ id: "a", status: "normal" })]);
    expect(getTrafficSeverity(counts)).toBe("normal");
  });
});

const lineSettings: TrafficSettings = {
  allowLocalOverride: true,
  lines: [
    { id: "b", name: "B線", priority: 2 },
    { id: "a", name: "A線", priority: 1 },
  ],
  maxItems: 3,
  provider: "staticJson",
  showLineUpdatedAt: true,
  url: "/data/traffic.json",
};

describe("getHomeLines", () => {
  const updatedAt = "2026-05-19T07:40:00+09:00";

  it("keeps the configured order whatever the impact order of the data", () => {
    const lines = getHomeLines(lineSettings, { lines: [line({ delayMinutes: 15, id: "b", status: "delayed" }), line({ id: "a", status: "normal" })], updatedAt });

    expect(lines.map(({ id, status, tone }) => [id, status, tone])).toEqual([
      ["a", "平常", "normal"],
      ["b", "15分遅れ", "delayed"],
    ]);
  });

  it("shows a configured line the data does not mention as unconfirmed, never as normal", () => {
    expect(getHomeLines(lineSettings, { lines: [line({ id: "b", status: "suspended" })], updatedAt }).map(({ status }) => status)).toEqual(["未確認", "見合わせ"]);
    expect(getHomeLines(lineSettings, undefined).map(({ tone }) => tone)).toEqual(["unknown", "unknown"]);
  });
});

describe("getDetailHeadline", () => {
  it("reports the suspended line count when any line is suspended", () => {
    const counts = getCounts([line({ id: "a", status: "suspended" }), line({ id: "b", status: "suspended" }), line({ id: "c", status: "delayed" })]);
    expect(getDetailHeadline(counts)).toBe("2路線で運転見合わせ");
  });

  it("reports total affected count when only delayed", () => {
    const counts = getCounts([line({ id: "a", status: "delayed" }), line({ id: "b", status: "partiallyDelayed" })]);
    expect(getDetailHeadline(counts)).toBe("2路線に影響。見合わせなし");
  });

  it("reports unknown count distinctly from normal operation", () => {
    const counts = getCounts([line({ id: "a", status: "unknown" })]);
    expect(getDetailHeadline(counts)).toBe("1路線が未確認。前回情報を表示");
  });
});

describe("getActionSummary", () => {
  it("gives distinct guidance per severity", () => {
    expect(getActionSummary(getCounts([line({ id: "a", status: "suspended" })]))).toBe("経路変更を確認してください。");
    expect(getActionSummary(getCounts([line({ id: "a", status: "delayed" })]))).toBe("出発時刻に余裕を持ってください。");
    expect(getActionSummary(getCounts([line({ id: "a", status: "unknown" })]))).toBe("データ鮮度に注意してください。");
    expect(getActionSummary(getCounts([line({ id: "a", status: "normal" })]))).toBe("通常どおり移動できます。");
  });
});

describe("getStatusLabel / getDetailStatusLabel", () => {
  it("shows the delay minutes for a delayed line", () => {
    expect(getStatusLabel(line({ status: "delayed", delayMinutes: 12 }))).toBe("+12");
    expect(getDetailStatusLabel(line({ status: "delayed", delayMinutes: 12 }))).toBe("遅延 +12分");
  });

  it("falls back to a confirm label for unknown status", () => {
    expect(getStatusLabel(line({ status: "unknown" }))).toBe("確認");
    expect(getDetailStatusLabel(line({ status: "unknown" }))).toBe("要確認");
  });
});

describe("getStatusClass / getLineTextClass", () => {
  it("styles suspended lines distinctly from unknown lines", () => {
    expect(getStatusClass(line({ status: "suspended" }))).toContain("alert");
    expect(getStatusClass(line({ status: "unknown" }))).toContain("neutral");
    expect(getLineTextClass(line({ status: "suspended" }))).toContain("alert");
    expect(getLineTextClass(line({ status: "unknown" }))).toContain("neutral");
  });
});

describe("getSeverityClasses", () => {
  it("returns a distinct class set per severity", () => {
    expect(getSeverityClasses("suspended").headline).toContain("alert");
    expect(getSeverityClasses("delayed").headline).toContain("warn");
    expect(getSeverityClasses("unknown").headline).toContain("neutral");
    expect(getSeverityClasses("normal").headline).toContain("ok");
  });
});
