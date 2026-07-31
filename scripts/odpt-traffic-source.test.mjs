import { describe, expect, it, vi } from "vitest";

import { buildTrafficData } from "./generate-traffic-json.mjs";
import { fetchOdptTrafficSource } from "./odpt-traffic-source.mjs";

const FAKE_CENTER_KEY = "fake-center-key";
const FAKE_CHALLENGE_KEY = "fake-challenge-key";

function jsonResponse(body, { ok = true, status = 200 } = {}) {
  return { json: () => Promise.resolve(body), ok, status };
}

function trainInformation(text) {
  return [{ "dc:date": "2026-07-31T20:00:00+09:00", "odpt:trainInformationText": text }];
}

function makeEnv() {
  return {
    ODPT_CENTER_CONSUMER_KEY: FAKE_CENTER_KEY,
    ODPT_CHALLENGE_CONSUMER_KEY: FAKE_CHALLENGE_KEY,
  };
}

describe("fetchOdptTrafficSource", () => {
  it("maps each line's normal-operation text to status normal", async () => {
    const fetchImpl = vi.fn((url) => {
      const requestUrl = url.toString();
      if (requestUrl.includes("Toei.Mita")) {
        return Promise.resolve(jsonResponse(trainInformation({ ja: "現在、１５分以上の遅延はありません。" })));
      }
      if (requestUrl.includes("Tokyu.Meguro")) {
        return Promise.resolve(jsonResponse(trainInformation({ ja: "目黒線は、平常通り運転しています。" })));
      }
      if (requestUrl.includes("JR-East.Yamanote")) {
        return Promise.resolve(jsonResponse(trainInformation({ en: "Service on schedule", ja: "平常運転" })));
      }
      throw new Error(`unexpected url ${requestUrl}`);
    });

    const source = await fetchOdptTrafficSource(makeEnv(), { fetchImpl });

    expect(source.lines.map((line) => [line.id, line.status])).toEqual([
      ["toei-mita", "normal"],
      ["tokyu-meguro", "normal"],
      ["jr-east-yamanote", "normal"],
    ]);

    // buildTrafficData is the shared write-path validator; the fetcher's output must satisfy it.
    expect(() => buildTrafficData(source, new Date("2026-07-31T20:05:00+09:00"))).not.toThrow();
  });

  it("classifies delayed and suspended free text by keyword", async () => {
    const fetchImpl = vi.fn((url) => {
      const requestUrl = url.toString();
      if (requestUrl.includes("Toei.Mita")) {
        return Promise.resolve(jsonResponse(trainInformation({ ja: "大雨の影響で、遅延が発生しています。" })));
      }
      if (requestUrl.includes("Tokyu.Meguro")) {
        return Promise.resolve(jsonResponse(trainInformation({ ja: "人身事故の影響で、運転を見合わせています。" })));
      }
      return Promise.resolve(jsonResponse(trainInformation({ ja: "平常運転" })));
    });

    const source = await fetchOdptTrafficSource(makeEnv(), { fetchImpl });

    expect(source.lines[0]).toMatchObject({ id: "toei-mita", status: "delayed" });
    expect(source.lines[1]).toMatchObject({ id: "tokyu-meguro", status: "suspended" });
  });

  it("falls back to an unknown line without throwing when a consumerKey is missing", async () => {
    const fetchImpl = vi.fn(() => Promise.resolve(jsonResponse(trainInformation({ ja: "現在、１５分以上の遅延はありません。" }))));

    const source = await fetchOdptTrafficSource({ ODPT_CENTER_CONSUMER_KEY: FAKE_CENTER_KEY }, { fetchImpl });

    // Only toei-mita has its consumerKey (ODPT_CENTER_CONSUMER_KEY); the two Challenge2026 lines are
    // missing ODPT_CHALLENGE_CONSUMER_KEY and must fall back without ever calling fetch.
    expect(source.lines.find((line) => line.id === "toei-mita")).toMatchObject({ status: "normal" });
    expect(source.lines.find((line) => line.id === "tokyu-meguro")).toMatchObject({ status: "unknown" });
    expect(source.lines.find((line) => line.id === "jr-east-yamanote")).toMatchObject({ status: "unknown" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("falls back to an unknown line, and does not fail the whole batch, on HTTP error", async () => {
    const fetchImpl = vi.fn((url) => {
      if (url.toString().includes("Toei.Mita")) {
        return Promise.resolve(jsonResponse(undefined, { ok: false, status: 500 }));
      }
      return Promise.resolve(jsonResponse(trainInformation({ ja: "平常運転" })));
    });

    const source = await fetchOdptTrafficSource(makeEnv(), { fetchImpl });

    expect(source.lines.find((line) => line.id === "toei-mita")).toMatchObject({ status: "unknown" });
    expect(source.lines.find((line) => line.id === "jr-east-yamanote")).toMatchObject({ status: "normal" });
  });

  it("falls back to an unknown line on an empty ODPT response array", async () => {
    const fetchImpl = vi.fn(() => Promise.resolve(jsonResponse([])));

    const source = await fetchOdptTrafficSource(makeEnv(), { fetchImpl });

    expect(source.lines.every((line) => line.status === "unknown")).toBe(true);
  });

  it("never includes the consumerKey in a thrown error message or output field", async () => {
    const fetchImpl = vi.fn(() => Promise.reject(new Error(`network error for https://api.odpt.org/x?acl:consumerKey=${FAKE_CENTER_KEY}`)));

    const source = await fetchOdptTrafficSource(makeEnv(), { fetchImpl });

    expect(JSON.stringify(source)).not.toContain(FAKE_CENTER_KEY);
    expect(JSON.stringify(source)).not.toContain(FAKE_CHALLENGE_KEY);
  });

  it("requests each line with its consumerKey as a query parameter, not a header", async () => {
    const fetchImpl = vi.fn((url) => {
      expect(url).toBeInstanceOf(URL);
      expect(url.searchParams.get("acl:consumerKey")).toMatch(/fake-(center|challenge)-key/);
      return Promise.resolve(jsonResponse(trainInformation({ ja: "平常運転" })));
    });

    await fetchOdptTrafficSource(makeEnv(), { fetchImpl });

    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });
});
