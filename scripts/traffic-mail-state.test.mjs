import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  deriveMailLineStates,
  findSourceDisagreements,
  mergeMailIntoTrafficLines,
  readMailTrafficEvents,
  recordTrafficMailShadow,
} from "./traffic-mail-state.mjs";

const NOW = new Date("2026-10-08T09:00:00.000Z");

function event(overrides) {
  return {
    kind: "delayed",
    lineId: "tokyu-meguro",
    receivedAt: "2026-10-08T08:30:00.000Z",
    source: "tokyuMail",
    statusText: "目黒線は遅れが出ています",
    ...overrides,
  };
}

function odptLine(id, status, extra = {}) {
  return { id, name: id, operator: "op", status, updatedAt: "2026-10-08T08:55:00.000Z", ...extra };
}

describe("deriveMailLineStates", () => {
  it("uses the newest event per line regardless of input order", () => {
    const states = deriveMailLineStates(
      [
        event({ kind: "suspended", receivedAt: "2026-10-08T08:45:00.000Z" }),
        event({ kind: "delayed", receivedAt: "2026-10-08T08:10:00.000Z" }),
        event({ kind: "delayed", lineId: "jr-east-yamanote", receivedAt: "2026-10-08T08:50:00.000Z", source: "yahooMail" }),
      ],
      { now: NOW },
    );

    expect(states.get("tokyu-meguro")).toMatchObject({ kind: "suspended", state: "incident" });
    expect(states.get("jr-east-yamanote")).toMatchObject({ kind: "delayed", source: "yahooMail", state: "incident" });
  });

  it("treats a newer recovery mail as clear, not as normal", () => {
    const states = deriveMailLineStates(
      [event({ receivedAt: "2026-10-08T08:00:00.000Z" }), event({ kind: "recovered", receivedAt: "2026-10-08T08:40:00.000Z" })],
      { now: NOW },
    );

    expect(states.get("tokyu-meguro")).toMatchObject({ kind: "recovered", state: "clear" });
  });

  it("expires an incident with no newer mail after the TTL", () => {
    const events = [event({ receivedAt: "2026-10-08T06:00:00.000Z" })];

    expect(deriveMailLineStates(events, { now: NOW, ttlMinutes: 180 }).get("tokyu-meguro")?.state).toBe("incident");
    expect(deriveMailLineStates(events, { now: NOW, ttlMinutes: 179 }).get("tokyu-meguro")?.state).toBe("expired");
  });

  it("drops malformed events instead of guessing", () => {
    const states = deriveMailLineStates(
      [
        event({ kind: "normal" }),
        event({ receivedAt: "not a date" }),
        event({ lineId: "" }),
        { kind: "delayed", lineId: "jr-east-yamanote", receivedAt: "2026-10-08T08:00:00.000Z" },
      ],
      { now: NOW },
    );

    expect(states.size).toBe(0);
  });
});

describe("mergeMailIntoTrafficLines", () => {
  const states = deriveMailLineStates(
    [
      event({ kind: "suspended", statusText: "目黒線は運転を見合わせています" }),
      event({ kind: "recovered", lineId: "jr-east-yamanote", source: "yahooMail" }),
    ],
    { now: NOW },
  );

  it("keeps every line ODPT knows, even when mail disagrees", () => {
    const lines = [odptLine("tokyu-meguro", "normal"), odptLine("toei-mita", "delayed")];

    expect(mergeMailIntoTrafficLines(lines, states)).toEqual(lines);
  });

  it("fills an ODPT-unknown line only from an active mail incident", () => {
    const merged = mergeMailIntoTrafficLines(
      [
        odptLine("tokyu-meguro", "unknown", { detail: "ODPT fetch failed", statusText: "取得失敗" }),
        odptLine("jr-east-yamanote", "unknown", { detail: "ODPT fetch failed", statusText: "取得失敗" }),
      ],
      states,
    );

    expect(merged[0]).toEqual({
      id: "tokyu-meguro",
      name: "tokyu-meguro",
      operator: "op",
      status: "suspended",
      statusText: "目黒線は運転を見合わせています",
      updatedAt: "2026-10-08T08:30:00.000Z",
    });
    expect(merged[1]).toMatchObject({ status: "unknown", statusText: "取得失敗" });
  });

  it("never fills an unknown line from an expired incident", () => {
    const expired = deriveMailLineStates([event({ receivedAt: "2026-10-08T01:00:00.000Z" })], { now: NOW });

    expect(mergeMailIntoTrafficLines([odptLine("tokyu-meguro", "unknown")], expired)[0]?.status).toBe("unknown");
  });
});

describe("findSourceDisagreements", () => {
  it("classifies each kind of disagreement and ignores agreement", () => {
    const states = deriveMailLineStates(
      [
        event({ kind: "delayed", lineId: "a" }),
        event({ kind: "suspended", lineId: "b" }),
        event({ kind: "recovered", lineId: "c" }),
        event({ kind: "delayed", lineId: "d" }),
        event({ kind: "suspended", lineId: "e" }),
      ],
      { now: NOW },
    );

    const disagreements = findSourceDisagreements(
      [
        odptLine("a", "unknown"),
        odptLine("b", "normal"),
        odptLine("c", "delayed"),
        odptLine("d", "delayed"),
        odptLine("e", "delayed"),
        odptLine("f", "normal"),
      ],
      states,
    );

    expect(disagreements.map(({ kind, lineId }) => [lineId, kind])).toEqual([
      ["a", "mailFillsUnknown"],
      ["b", "mailIncidentOdptNormal"],
      ["c", "odptIncidentNoMail"],
      ["e", "statusMismatch"],
    ]);
    expect(disagreements[2]).toMatchObject({ mailStatus: "clear", odptStatus: "delayed" });
  });
});

describe("recordTrafficMailShadow", () => {
  let dir;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "traffic-mail-state-"));
  });

  afterEach(async () => {
    await rm(dir, { force: true, recursive: true });
  });

  it("does nothing until the parser has written events", async () => {
    await expect(
      recordTrafficMailShadow({ eventsPath: join(dir, "events.json"), logPath: join(dir, "shadow.jsonl"), now: NOW, odptLines: [odptLine("tokyu-meguro", "normal")] }),
    ).resolves.toEqual({ disagreements: [] });
    await expect(readFile(join(dir, "shadow.jsonl"), "utf8")).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("appends disagreements with statuses only, without mail text", async () => {
    const eventsPath = join(dir, "events.json");
    await writeFile(eventsPath, JSON.stringify({ events: [event({ kind: "suspended", statusText: "本文由来の文言" })] }));

    const logPath = join(dir, "log", "shadow.jsonl");
    await recordTrafficMailShadow({ eventsPath, logPath, now: NOW, odptLines: [odptLine("tokyu-meguro", "normal")] });

    const lines = (await readFile(logPath, "utf8")).trim().split("\n").map((line) => JSON.parse(line));
    expect(lines).toEqual([
      {
        at: "2026-10-08T09:00:00.000Z",
        kind: "mailIncidentOdptNormal",
        lineId: "tokyu-meguro",
        mailReceivedAt: "2026-10-08T08:30:00.000Z",
        mailSource: "tokyuMail",
        mailStatus: "suspended",
        odptStatus: "normal",
      },
    ]);
  });

  it("rejects an unreadable events file without echoing its contents", async () => {
    const eventsPath = join(dir, "events.json");
    await writeFile(eventsPath, "{ broken json with 個人的な内容");

    await expect(readMailTrafficEvents(eventsPath)).rejects.toThrow("Mail traffic events file is unreadable");
  });
});
