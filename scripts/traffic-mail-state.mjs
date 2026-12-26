// Traffic operation-info mail state (stage 2 of the mail-based traffic source, docs/ARCHITECTURE.md).
//
// Turns mail-derived events into per-line states and defines how they combine with ODPT. Nothing here
// reads mail bodies: stage 3's parser will write events to server/generated/mail/events.json. Until the
// parser is verified against real mails, the result is only compared with ODPT in a shadow log and the
// served traffic.json stays ODPT-only.
//
// Safety rules (docs/ARCHITECTURE.md): mail never produces "normal" (mails only arrive on incidents, so silence
// is not evidence of normal operation), and an incident with no newer mail expires to "no information"
// after a TTL so a missed recovery mail cannot leave a stale delay on screen.
import { appendFile, mkdir, readFile } from "node:fs/promises";
import { dirname } from "node:path";

export const DEFAULT_MAIL_INCIDENT_TTL_MINUTES = 180;

export const MAIL_INCIDENT_KINDS = ["delayed", "partiallyDelayed", "suspended"];
const MAIL_EVENT_KINDS = new Set([...MAIL_INCIDENT_KINDS, "recovered"]);

// A mail event: { lineId, kind: "delayed" | "partiallyDelayed" | "suspended" | "recovered",
// receivedAt: ISO string, source: string, statusText?: string }. Malformed events are dropped.
export function isMailTrafficEvent(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    typeof value.lineId === "string" &&
    value.lineId.length > 0 &&
    MAIL_EVENT_KINDS.has(value.kind) &&
    typeof value.receivedAt === "string" &&
    !Number.isNaN(Date.parse(value.receivedAt)) &&
    typeof value.source === "string" &&
    (value.statusText === undefined || typeof value.statusText === "string")
  );
}

// Returns Map<lineId, { state: "incident" | "clear" | "expired", ...latest event }> using the newest
// event per line.
export function deriveMailLineStates(events, { now = new Date(), ttlMinutes = DEFAULT_MAIL_INCIDENT_TTL_MINUTES } = {}) {
  const latestByLine = new Map();
  for (const event of events.filter(isMailTrafficEvent)) {
    const current = latestByLine.get(event.lineId);
    if (current === undefined || Date.parse(event.receivedAt) >= Date.parse(current.receivedAt)) {
      latestByLine.set(event.lineId, event);
    }
  }

  const states = new Map();
  for (const [lineId, event] of latestByLine) {
    if (event.kind === "recovered") {
      states.set(lineId, { ...event, state: "clear" });
      continue;
    }

    const ageMinutes = (now.getTime() - Date.parse(event.receivedAt)) / 60_000;
    states.set(lineId, { ...event, state: ageMinutes > ttlMinutes ? "expired" : "incident" });
  }
  return states;
}

// ODPT wins whenever it knows the status. Mail only fills lines ODPT reports as unknown, and only with
// an active incident; "clear" and "expired" never turn into "normal".
export function mergeMailIntoTrafficLines(odptLines, mailStates) {
  return odptLines.map((line) => {
    const mail = mailStates.get(line.id);
    if (line.status !== "unknown" || mail?.state !== "incident") {
      return line;
    }

    const { detail: _odptFailureDetail, ...lineWithoutDetail } = line;
    return {
      ...lineWithoutDetail,
      status: mail.kind,
      ...(mail.statusText === undefined ? {} : { statusText: mail.statusText }),
      updatedAt: mail.receivedAt,
    };
  });
}

// Shadow-mode comparison: where would the two sources disagree, or where would mail fill a gap?
export function findSourceDisagreements(odptLines, mailStates) {
  const disagreements = [];
  for (const line of odptLines) {
    const mail = mailStates.get(line.id);
    const mailIncident = mail?.state === "incident" ? mail.kind : null;
    const odptIncident = MAIL_INCIDENT_KINDS.includes(line.status) ? line.status : null;

    let kind = null;
    if (line.status === "unknown" && mailIncident !== null) {
      kind = "mailFillsUnknown";
    } else if (line.status === "normal" && mailIncident !== null) {
      kind = "mailIncidentOdptNormal";
    } else if (odptIncident !== null && mailIncident === null) {
      kind = "odptIncidentNoMail";
    } else if (odptIncident !== null && mailIncident !== null && odptIncident !== mailIncident) {
      kind = "statusMismatch";
    }

    if (kind !== null) {
      disagreements.push({
        kind,
        lineId: line.id,
        mailReceivedAt: mail?.receivedAt ?? null,
        mailSource: mail?.source ?? null,
        mailStatus: mail === undefined ? null : mail.state === "incident" ? mail.kind : mail.state,
        odptStatus: line.status,
      });
    }
  }
  return disagreements;
}

export async function readMailTrafficEvents(eventsPath) {
  let parsed;
  try {
    parsed = JSON.parse(await readFile(eventsPath, "utf8"));
  } catch (error) {
    if (error?.code === "ENOENT") {
      return [];
    }
    throw new Error("Mail traffic events file is unreadable");
  }
  return Array.isArray(parsed?.events) ? parsed.events.filter(isMailTrafficEvent) : [];
}

// Called after each ODPT generation. Logs only line ids and statuses (no mail text) and never changes
// the served traffic.json.
export async function recordTrafficMailShadow({ eventsPath, logPath, now = new Date(), odptLines, ttlMinutes }) {
  const events = await readMailTrafficEvents(eventsPath);
  if (events.length === 0) {
    return { disagreements: [] };
  }

  const disagreements = findSourceDisagreements(odptLines, deriveMailLineStates(events, { now, ttlMinutes }));
  if (disagreements.length > 0) {
    await mkdir(dirname(logPath), { recursive: true });
    const at = now.toISOString();
    await appendFile(logPath, disagreements.map((entry) => `${JSON.stringify({ at, ...entry })}\n`).join(""), "utf8");
  }
  return { disagreements };
}
