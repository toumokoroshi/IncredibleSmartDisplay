// Retention for stored operation-info mails and the shadow log (docs/ARCHITECTURE.md).
//
// Only local files are deleted; the Gmail mailbox and state.json are never touched, so nothing is
// re-downloaded. Retention is counted from when the server fetched the mail (fetchedAt), falling
// back to the sidecar's file time for mails stored before fetchedAt was recorded.
//
// Operation-info mails are kept longer (TRAFFIC_MAIL_SAMPLE_RETENTION_DAYS) while the parser is still
// provisional, because they are the real samples used to confirm it. Lower that to the default once
// the parser has been confirmed.
import { readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const DEFAULT_MAIL_RETENTION_HOURS = 24;
export const DEFAULT_MAIL_SAMPLE_RETENTION_DAYS = 30;
export const DEFAULT_SHADOW_LOG_RETENTION_DAYS = 90;

// Parser outcomes for mails that really are operation-info mails from a known sender, readable or not.
const SAMPLE_OUTCOMES = new Set(["event", "unclassified", "unsupportedFormat", "unmappedLine"]);

// File names (".eml") whose parse outcome makes them samples, from buildMailTrafficEvents' report.
export function sampleFilesFromReport(report) {
  const files = new Set();
  for (const [key, value] of Object.entries(report ?? {})) {
    const outcome = key.split(".").at(-1);
    if (SAMPLE_OUTCOMES.has(outcome) && Array.isArray(value)) {
      value.forEach((name) => files.add(name));
    }
  }
  return files;
}

// Retention must outlive the mail incident TTL, or an active incident could vanish from events early.
export function resolveMailRetention({ retentionHours, sampleRetentionDays, incidentTtlMinutes }) {
  const minimumHours = Math.ceil(incidentTtlMinutes / 60);
  return {
    retentionHours: Math.max(retentionHours, minimumHours),
    sampleRetentionHours: Math.max(sampleRetentionDays * 24, retentionHours, minimumHours),
  };
}

export async function pruneStoredMails({ now = new Date(), rawDir, retentionHours, sampleFiles, sampleRetentionHours }) {
  let names;
  try {
    names = await readdir(rawDir);
  } catch (error) {
    if (error?.code === "ENOENT") {
      return { deleted: 0, kept: 0 };
    }
    throw error;
  }

  let deleted = 0;
  let kept = 0;
  for (const name of names.filter((fileName) => fileName.endsWith(".eml"))) {
    const sidecar = join(rawDir, name.replace(/\.eml$/, ".json"));
    const fetchedAt = await readFetchedAt(sidecar, join(rawDir, name));
    const limitHours = sampleFiles.has(name) ? sampleRetentionHours : retentionHours;
    if (fetchedAt !== null && now.getTime() - fetchedAt.getTime() <= limitHours * 3_600_000) {
      kept += 1;
      continue;
    }

    await rm(join(rawDir, name), { force: true });
    await rm(sidecar, { force: true });
    deleted += 1;
  }
  return { deleted, kept };
}

async function readFetchedAt(sidecarPath, emlPath) {
  try {
    const fetchedAt = JSON.parse(await readFile(sidecarPath, "utf8")).fetchedAt;
    if (typeof fetchedAt === "string" && !Number.isNaN(Date.parse(fetchedAt))) {
      return new Date(fetchedAt);
    }
  } catch {
    // Missing or broken sidecar: fall back to file times below.
  }
  const fileStat = await stat(sidecarPath).catch(() => stat(emlPath).catch(() => null));
  return fileStat === null ? null : fileStat.mtime;
}

// Keeps shadow-log entries newer than the retention window; unparsable lines are dropped.
export async function pruneShadowLog({ logPath, now = new Date(), retentionDays }) {
  let content;
  try {
    content = await readFile(logPath, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") {
      return { removed: 0 };
    }
    throw error;
  }

  const cutoff = now.getTime() - retentionDays * 86_400_000;
  const lines = content.split("\n").filter((line) => line.trim().length > 0);
  const keptLines = lines.filter((line) => {
    try {
      const at = Date.parse(JSON.parse(line).at);
      return !Number.isNaN(at) && at >= cutoff;
    } catch {
      return false;
    }
  });

  if (keptLines.length !== lines.length) {
    await writeFile(`${logPath}.tmp`, keptLines.map((line) => `${line}\n`).join(""), "utf8");
    await rename(`${logPath}.tmp`, logPath);
  }
  return { removed: lines.length - keptLines.length };
}
