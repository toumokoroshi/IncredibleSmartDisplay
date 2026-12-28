import { describe, expect, it } from "vitest";

import { getDisplayLines } from "./trafficStatusDisplay";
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

describe("getDisplayLines", () => {
  const updatedAt = "2026-05-19T07:40:00+09:00";

  it("keeps the configured order whatever the impact order of the data", () => {
    const lines = getDisplayLines(lineSettings, { lines: [line({ delayMinutes: 15, id: "b", status: "delayed" }), line({ id: "a", status: "normal" })], updatedAt });

    expect(lines.map(({ id, status, tone }) => [id, status, tone])).toEqual([
      ["a", "平常", "normal"],
      ["b", "15分遅れ", "delayed"],
    ]);
  });

  it("shows a configured line the data does not mention as unconfirmed, never as normal", () => {
    expect(getDisplayLines(lineSettings, { lines: [line({ id: "b", status: "suspended" })], updatedAt }).map(({ status }) => status)).toEqual(["未確認", "見合わせ"]);
    expect(getDisplayLines(lineSettings, undefined).map(({ tone }) => tone)).toEqual(["unknown", "unknown"]);
  });

  it("passes on what the operator says, and never the technical reason of a failed fetch", () => {
    const [failed, delayed] = getDisplayLines(lineSettings, {
      lines: [
        line({ detail: "ODPT fetch failed", id: "a", status: "unknown", statusText: "取得失敗" }),
        line({ detail: "笹塚〜調布間", id: "b", reason: "車両点検", status: "delayed" }),
      ],
      updatedAt,
    });

    expect(failed?.text).toBe("運行情報を取得できません。");
    expect(delayed).toMatchObject({ text: "笹塚〜調布間、車両点検", updatedAt });
  });
});
