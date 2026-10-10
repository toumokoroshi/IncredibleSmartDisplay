import { mkdtemp, readdir, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { pruneShadowLog, pruneStoredMails, resolveMailRetention, sampleFilesFromReport } from "./traffic-mail-retention.mjs";

const NOW = new Date("2026-10-10T12:00:00.000Z");
const hoursAgo = (hours) => new Date(NOW.getTime() - hours * 3_600_000).toISOString();

describe("sampleFilesFromReport", () => {
  it("keeps real operation-info mails, readable or not, and nothing else", () => {
    const files = sampleFilesFromReport({
      missingMetadata: ["x.eml"],
      otherSender: 20,
      "tokyuMail.event": ["a.eml"],
      "tokyuMail.notAuthenticated": ["b.eml"],
      "tokyuMail.notOperationInfo": ["c.eml"],
      "tokyuMail.unclassified": ["d.eml"],
      "yahooMail.unmappedLine": ["e.eml"],
      "yahooMail.unsupportedFormat": ["f.eml"],
    });

    expect([...files].sort()).toEqual(["a.eml", "d.eml", "e.eml", "f.eml"]);
  });
});

describe("resolveMailRetention", () => {
  it("never lets retention drop below the mail incident TTL", () => {
    expect(resolveMailRetention({ incidentTtlMinutes: 180, retentionHours: 24, sampleRetentionDays: 30 })).toEqual({
      retentionHours: 24,
      sampleRetentionHours: 720,
    });
    expect(resolveMailRetention({ incidentTtlMinutes: 180, retentionHours: 1, sampleRetentionDays: 0 })).toEqual({
      retentionHours: 3,
      sampleRetentionHours: 3,
    });
  });
});

describe("pruneStoredMails", () => {
  let dir;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "traffic-mail-retention-"));
  });

  afterEach(async () => {
    await rm(dir, { force: true, recursive: true });
  });

  async function store(name, sidecar) {
    await writeFile(join(dir, `${name}.eml`), "raw");
    await writeFile(join(dir, `${name}.json`), JSON.stringify(sidecar));
  }

  it("deletes ordinary mails after a day and samples after their longer window, counted from fetchedAt", async () => {
    await store("old-other", { fetchedAt: hoursAgo(25), receivedAt: hoursAgo(25) });
    await store("new-other", { fetchedAt: hoursAgo(23), receivedAt: hoursAgo(23) });
    // Received long ago but fetched recently (server was down): still kept.
    await store("backlog", { fetchedAt: hoursAgo(1), receivedAt: hoursAgo(72) });
    await store("young-sample", { fetchedAt: hoursAgo(29 * 24), receivedAt: hoursAgo(29 * 24) });
    await store("old-sample", { fetchedAt: hoursAgo(31 * 24), receivedAt: hoursAgo(31 * 24) });

    const result = await pruneStoredMails({
      now: NOW,
      rawDir: dir,
      retentionHours: 24,
      sampleFiles: new Set(["young-sample.eml", "old-sample.eml"]),
      sampleRetentionHours: 30 * 24,
    });

    expect(result).toEqual({ deleted: 2, kept: 3 });
    expect((await readdir(dir)).sort()).toEqual([
      "backlog.eml",
      "backlog.json",
      "new-other.eml",
      "new-other.json",
      "young-sample.eml",
      "young-sample.json",
    ]);
  });

  it("falls back to the sidecar file time for mails stored before fetchedAt existed", async () => {
    await store("legacy-old", { receivedAt: hoursAgo(1) });
    await store("legacy-new", { receivedAt: hoursAgo(100) });
    const twoDaysAgo = new Date(NOW.getTime() - 48 * 3_600_000);
    await utimes(join(dir, "legacy-old.json"), twoDaysAgo, twoDaysAgo);
    await utimes(join(dir, "legacy-new.json"), NOW, NOW);

    await pruneStoredMails({ now: NOW, rawDir: dir, retentionHours: 24, sampleFiles: new Set(), sampleRetentionHours: 720 });

    expect((await readdir(dir)).sort()).toEqual(["legacy-new.eml", "legacy-new.json"]);
  });

  it("does nothing when no mail has been stored", async () => {
    await expect(
      pruneStoredMails({ now: NOW, rawDir: join(dir, "missing"), retentionHours: 24, sampleFiles: new Set(), sampleRetentionHours: 720 }),
    ).resolves.toEqual({ deleted: 0, kept: 0 });
  });
});

describe("pruneShadowLog", () => {
  let dir;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "traffic-shadow-retention-"));
  });

  afterEach(async () => {
    await rm(dir, { force: true, recursive: true });
  });

  it("keeps only entries inside the retention window", async () => {
    const logPath = join(dir, "shadow-log.jsonl");
    const recent = JSON.stringify({ at: hoursAgo(24), kind: "mailFillsUnknown", lineId: "tokyu-meguro" });
    await writeFile(logPath, [JSON.stringify({ at: hoursAgo(91 * 24), lineId: "old" }), recent, "not json", ""].join("\n"));

    await expect(pruneShadowLog({ logPath, now: NOW, retentionDays: 90 })).resolves.toEqual({ removed: 2 });
    expect(await readFile(logPath, "utf8")).toBe(`${recent}\n`);
  });

  it("leaves a missing or already-trimmed log alone", async () => {
    const logPath = join(dir, "shadow-log.jsonl");
    await expect(pruneShadowLog({ logPath, now: NOW, retentionDays: 90 })).resolves.toEqual({ removed: 0 });
  });
});
