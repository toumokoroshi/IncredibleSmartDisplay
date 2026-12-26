// Traffic operation-info mail parser (stage 3 of the mail-based traffic source, docs/ARCHITECTURE.md).
//
// PROVISIONAL: the Yahoo!路線情報 layout is based on one real mail (2026-10-09); the 東急線運行情報メール
// layout has not been observed yet, so its rules are a guess. Results are used only in shadow mode
// until they have been checked against ODPT with real mails.
//
// Deliberately minimal and dependency-free: only single-part text/plain mails in UTF-8, ISO-2022-JP, or
// Shift_JIS with 7bit/8bit/base64/quoted-printable are decoded. Anything else is reported as
// unsupported and produces no event, so an unexpected format can only lead to "no information".
import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const MAIL_TRAFFIC_SOURCES = [
  {
    // Official 東急線運行情報メール. Tokyu's site terms allow private use.
    dkimDomain: "traininformation.tokyu.co.jp",
    fromAddress: "train@traininformation.tokyu.co.jp",
    id: "tokyuMail",
    // Registration and settings mails also mention 目黒線 and words like 遅れ / 見合わせ.
    ignoreSubjectPattern: /会員登録|登録・変更|退会|配信停止/,
    lineIdsByName: [["目黒線", "tokyu-meguro"]],
    optIn: false,
  },
  {
    // Yahoo!路線情報 運行情報メール (data by レスキューナウ). Off unless TRAFFIC_MAIL_YAHOO_ENABLED=1,
    // pending the user's review of the Yahoo terms on storing/processing the data (docs/BACKLOG.md).
    dkimDomain: "mail.yahoo.co.jp",
    fromAddress: "alerts-transit@mail.yahoo.co.jp",
    id: "yahooMail",
    ignoreSubjectPattern: null,
    lineIdsByName: [
      ["山手線", "jr-east-yamanote"],
      ["東急目黒線", "tokyu-meguro"],
    ],
    optIn: true,
  },
];

const SUPPORTED_CHARSETS = new Map([
  ["utf-8", "utf-8"],
  ["us-ascii", "utf-8"],
  ["iso-2022-jp", "iso-2022-jp"],
  ["shift_jis", "shift_jis"],
  ["x-sjis", "shift_jis"],
]);

export function enabledMailTrafficSources(env = process.env) {
  return MAIL_TRAFFIC_SOURCES.filter((source) => !source.optIn || env.TRAFFIC_MAIL_YAHOO_ENABLED === "1");
}

// --- MIME (minimal) ---------------------------------------------------------------------------

export function parseRawMail(raw) {
  const source = Buffer.isBuffer(raw) ? raw.toString("latin1") : String(raw);
  const separator = source.search(/\r?\n\r?\n/);
  const headerBlock = separator === -1 ? source : source.slice(0, separator);
  const body = separator === -1 ? "" : source.slice(separator).replace(/^\r?\n\r?\n/, "");

  const headers = new Map();
  for (const line of headerBlock.replace(/\r?\n[ \t]+/g, " ").split(/\r?\n/)) {
    const colon = line.indexOf(":");
    if (colon <= 0) {
      continue;
    }
    const name = line.slice(0, colon).trim().toLowerCase();
    headers.set(name, [...(headers.get(name) ?? []), line.slice(colon + 1).trim()]);
  }

  const contentType = headers.get("content-type")?.[0] ?? "text/plain; charset=us-ascii";
  if (!/^text\/plain\b/i.test(contentType)) {
    return { headers, reason: "unsupportedFormat", text: null };
  }

  const charset = SUPPORTED_CHARSETS.get((/charset="?([^";\s]+)/i.exec(contentType)?.[1] ?? "us-ascii").toLowerCase());
  const transferEncoding = (headers.get("content-transfer-encoding")?.[0] ?? "7bit").toLowerCase();
  if (charset === undefined || !["7bit", "8bit", "base64", "quoted-printable"].includes(transferEncoding)) {
    return { headers, reason: "unsupportedFormat", text: null };
  }

  return { headers, reason: null, text: decodeBytes(decodeTransfer(body, transferEncoding), charset) };
}

function decodeTransfer(body, transferEncoding) {
  if (transferEncoding === "base64") {
    return Buffer.from(body.replace(/\s+/g, ""), "base64");
  }
  if (transferEncoding === "quoted-printable") {
    return Buffer.from(
      body.replace(/=\r?\n/g, "").replace(/=([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16))),
      "latin1",
    );
  }
  return Buffer.from(body, "latin1");
}

function decodeBytes(bytes, charset) {
  return new TextDecoder(charset).decode(bytes).replace(/\r\n/g, "\n");
}

// RFC 2047 encoded-words, e.g. =?UTF-8?B?...?= or =?ISO-2022-JP?Q?...?=
export function decodeHeaderValue(value) {
  return value
    .replace(/\?=\s+=\?/g, "?==?")
    .replace(/=\?([^?]+)\?([BbQq])\?([^?]*)\?=/g, (word, charsetName, encoding, encoded) => {
      const charset = SUPPORTED_CHARSETS.get(charsetName.toLowerCase());
      if (charset === undefined) {
        return word;
      }
      const bytes =
        encoding.toUpperCase() === "B"
          ? Buffer.from(encoded, "base64")
          : Buffer.from(
              encoded.replace(/_/g, " ").replace(/=([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16))),
              "latin1",
            );
      return decodeBytes(bytes, charset);
    });
}

// --- Sender authenticity ----------------------------------------------------------------------

// Trust only the topmost Authentication-Results header, which Gmail adds on receipt; lower ones
// could have been written by the sender.
export function isAuthenticSender(headers, source) {
  const fromHeader = headers.get("from")?.[0]?.toLowerCase() ?? "";
  const fromAddress = /<([^>]+)>/.exec(fromHeader)?.[1] ?? fromHeader.trim();
  if (fromAddress !== source.fromAddress) {
    return false;
  }

  const topmost = headers.get("authentication-results")?.[0]?.toLowerCase() ?? "";
  return topmost.startsWith("mx.google.com") && new RegExp(`dkim=pass header\\.i=@${escapeRegExp(source.dkimDomain)}\\b`).test(topmost);
}

// --- Classification (provisional) -------------------------------------------------------------

// Returns "recovered" | "suspended" | "partiallyDelayed" | "delayed" | null. Unrecognized text yields
// null (no event), never a guess. Order matters: "運転を再開しましたが、遅れ" is still a delay.
export function classifyMailStatusText(text) {
  if (/平常通り|平常運転|ほぼ平常/.test(text)) {
    return "recovered";
  }
  const hasDelay = /遅れ|遅延|ダイヤが乱れ/.test(text);
  if (/運転を?再開/.test(text) && !hasDelay) {
    return "recovered";
  }
  if (/見合わせ|運休|運転を中止/.test(text) && !/運転を?再開/.test(text)) {
    return "suspended";
  }
  if (hasDelay) {
    return /一部/.test(text) ? "partiallyDelayed" : "delayed";
  }
  return null;
}

// Yahoo: "路線名：X" then the status sentences, ending at "（…現在）".
function extractYahoo(text) {
  const lines = text.split("\n").map((line) => line.trim());
  const nameIndex = lines.findIndex((line) => /^路線名[：:]/.test(line));
  if (nameIndex === -1) {
    return null;
  }
  const statusLines = [];
  for (const line of lines.slice(nameIndex + 1)) {
    if (/^[（(].*現在[）)]$/.test(line) || /^-{5,}/.test(line)) {
      break;
    }
    if (line) {
      statusLines.push(line);
    }
  }
  return { lineNames: [lines[nameIndex].replace(/^路線名[：:]\s*/, "")], statusText: statusLines.join(" ") };
}

// Tokyu (format not observed yet): use the first paragraph that names a configured line.
function extractTokyu(text, source) {
  const paragraphs = text.split(/\n\s*\n/).map((paragraph) => paragraph.replace(/\s*\n\s*/g, " ").trim());
  for (const paragraph of paragraphs) {
    const lineNames = source.lineIdsByName.map(([name]) => name).filter((name) => paragraph.includes(name));
    if (lineNames.length > 0 && classifyMailStatusText(paragraph) !== null) {
      return { lineNames, statusText: paragraph };
    }
  }
  return null;
}

// --- Building events --------------------------------------------------------------------------

export function parseTrafficMail({ raw, receivedAt, sources }) {
  const { headers, reason, text } = parseRawMail(raw);
  const fromHeader = headers.get("from")?.[0]?.toLowerCase() ?? "";
  const source = sources.find((candidate) => fromHeader.includes(candidate.fromAddress));
  if (source === undefined) {
    return { outcome: "otherSender" };
  }
  if (!isAuthenticSender(headers, source)) {
    return { outcome: "notAuthenticated", sourceId: source.id };
  }
  const subject = decodeHeaderValue(headers.get("subject")?.[0] ?? "");
  if (source.ignoreSubjectPattern?.test(subject)) {
    return { outcome: "notOperationInfo", sourceId: source.id };
  }
  if (reason !== null || text === null) {
    return { outcome: reason ?? "unsupportedFormat", sourceId: source.id };
  }

  const extracted = source.id === "yahooMail" ? extractYahoo(text) : extractTokyu(text, source);
  if (extracted === null) {
    return { outcome: "unclassified", sourceId: source.id };
  }
  const kind = classifyMailStatusText(extracted.statusText);
  if (kind === null) {
    return { outcome: "unclassified", sourceId: source.id };
  }

  const lineIds = extracted.lineNames
    .map((name) => source.lineIdsByName.find(([configuredName]) => configuredName === name)?.[1])
    .filter((lineId) => lineId !== undefined);
  if (lineIds.length === 0) {
    return { outcome: "unmappedLine", sourceId: source.id };
  }

  return {
    events: lineIds.map((lineId) => ({ kind, lineId, receivedAt, source: source.id, statusText: extracted.statusText.slice(0, 200) })),
    outcome: "event",
    sourceId: source.id,
  };
}

// Rebuilds events from every stored mail, so parser fixes apply to past mails too.
export async function buildMailTrafficEvents({ rawDir, sources }) {
  let names;
  try {
    names = await readdir(rawDir);
  } catch (error) {
    if (error?.code === "ENOENT") {
      return { events: [], report: {} };
    }
    throw error;
  }

  const events = [];
  const report = {};
  for (const name of names.filter((fileName) => fileName.endsWith(".eml")).sort()) {
    const meta = await readFile(join(rawDir, name.replace(/\.eml$/, ".json")), "utf8")
      .then((text) => JSON.parse(text))
      .catch(() => null);
    if (typeof meta?.receivedAt !== "string") {
      report.missingMetadata = [...(report.missingMetadata ?? []), name];
      continue;
    }

    const result = parseTrafficMail({ raw: await readFile(join(rawDir, name)), receivedAt: meta.receivedAt, sources });
    if (result.outcome === "otherSender") {
      report.otherSender = (report.otherSender ?? 0) + 1;
      continue;
    }
    // File names only (no content), so the report can be shared to diagnose the parser.
    const key = `${result.sourceId}.${result.outcome}`;
    report[key] = [...(report[key] ?? []), name];
    events.push(...(result.events ?? []));
  }
  return { events, report };
}

export async function writeMailTrafficEvents({ events, eventsPath, report, reportPath, now = new Date() }) {
  await mkdir(join(eventsPath, ".."), { recursive: true });
  const generatedAt = now.toISOString();
  await writeAtomically(eventsPath, { events, generatedAt });
  await writeAtomically(reportPath, { generatedAt, report });
}

async function writeAtomically(path, value) {
  await writeFile(`${path}.tmp`, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(`${path}.tmp`, path);
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
