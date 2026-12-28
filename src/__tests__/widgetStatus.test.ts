import { describe, expect, it, vi } from "vitest";

import type { WidgetCacheRecord } from "../utils/cache";
import { isOlderThan, resolveWidgetStatus } from "../utils/widgetStatus";

function cache(expiresAt: string): WidgetCacheRecord<unknown> {
  return {
    data: { items: ["cached"] },
    expiresAt,
    fetchedAt: "2026-05-20T00:00:00.000Z",
    schemaVersion: 1,
  };
}

describe("widget status resolution", () => {
  it("uses loading before first fetched data", () => {
    expect(resolveWidgetStatus({ isDataOutdated: false, isError: false, isFetched: false, isFetching: true, isOnline: true, isPending: true })).toBe("loading");
  });

  it("uses stale when a fetch fails but cached data is displayable", () => {
    expect(resolveWidgetStatus({ cache: cache("2026-05-21T00:00:00.000Z"), isDataOutdated: false, isError: true, isFetched: true, isFetching: false, isOnline: true, isPending: false })).toBe("stale");
  });

  it("uses offline only when fetch failed offline without cached data", () => {
    expect(resolveWidgetStatus({ isDataOutdated: false, isError: true, isFetched: true, isFetching: false, isOnline: false, isPending: false })).toBe("offline");
  });

  it("uses error for online failures without cached data", () => {
    expect(resolveWidgetStatus({ isDataOutdated: false, isError: true, isFetched: true, isFetching: false, isOnline: true, isPending: false })).toBe("error");
  });

  it("uses stale for expired cache when no fetch is running", () => {
    vi.setSystemTime(new Date("2026-05-22T00:00:00.000Z"));
    expect(resolveWidgetStatus({ cache: cache("2026-05-21T00:00:00.000Z"), isDataOutdated: false, isError: false, isFetched: true, isFetching: false, isOnline: true, isPending: false })).toBe("stale");
    vi.useRealTimers();
  });

  it("returns stale when a successful fetch returns outdated data", () => {
    expect(resolveWidgetStatus({ isDataOutdated: true, isError: false, isFetched: true, isFetching: false, isOnline: true, isPending: false })).toBe("stale");
  });
});

describe("isOlderThan", () => {
  const now = new Date("2026-05-20T12:00:00+09:00");

  it("turns true only after the limit has passed", () => {
    expect(isOlderThan("2026-05-20T11:40:00+09:00", 20, now)).toBe(false);
    expect(isOlderThan("2026-05-20T11:39:59+09:00", 20, now)).toBe(true);
  });

  it("does not judge data without a generation time", () => {
    expect(isOlderThan(undefined, 20, now)).toBe(false);
  });
});
