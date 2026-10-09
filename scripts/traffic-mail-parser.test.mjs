import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  MAIL_TRAFFIC_SOURCES,
  buildMailTrafficEvents,
  classifyMailStatusText,
  decodeHeaderValue,
  enabledMailTrafficSources,
  parseRawMail,
  parseTrafficMail,
  writeMailTrafficEvents,
} from "./traffic-mail-parser.mjs";

const RECEIVED_AT = "2026-10-08T23:11:19.000Z";
const ALL_SOURCES = MAIL_TRAFFIC_SOURCES;

const GMAIL_DKIM = (domain) => `mx.google.com; dkim=pass header.i=@${domain} header.s=sel header.b=abc; spf=pass`;

function rawMail({ authResults, body, contentType, extraHeaders = [], from, subject, transferEncoding }) {
  return Buffer.from(
    [
      ...(authResults === null ? [] : [`Authentication-Results: ${authResults}`]),
      ...extraHeaders,
      `From: ${from}`,
      `Subject: ${subject}`,
      "MIME-Version: 1.0",
      `Content-Type: ${contentType}`,
      `Content-Transfer-Encoding: ${transferEncoding}`,
      "",
      body,
    ].join("\r\n"),
    "latin1",
  );
}

// Layout taken from a real Yahoo!路線情報 mail (2026-10-09); the name and URLs are replaced.
function yahooMail({ lineName = "山手線", status = "一部列車に遅れが出ています。", authResults = GMAIL_DKIM("mail.yahoo.co.jp") } = {}) {
  const text = [
    "テスト さん",
    `路線名：${lineName}`,
    "",
    status,
    "（10月9日8時11分現在）",
    "",
    "-------------------------",
    "▼遅延・運休の情報がすぐ届く",
    "https://example.test/app",
    "-------------------------",
  ].join("\r\n");
  return rawMail({
    authResults,
    body: Buffer.from(text, "utf8").toString("base64"),
    contentType: "text/plain; charset=UTF-8",
    from: "Yahoo! Alerts - Transit <alerts-transit@mail.yahoo.co.jp>",
    subject: `=?UTF-8?B?${Buffer.from(`${lineName}運行情報 Yahoo!路線情報`, "utf8").toString("base64")}?=`,
    transferEncoding: "base64",
  });
}

// PROVISIONAL Tokyu samples: the real operation-info layout has not been observed yet. Encoding matches
// the real registration mails (ISO-2022-JP, quoted-printable). Bytes were generated with .NET codepage 50220.
const TOKYU_QP = {
  recovered: "=1B$BL\\9u@~$O!\"J?>oDL$j1?E>$7$F$$$^$9!#=1B(B",
  resumedWithDelay: "=1B$BL\\9u@~$O!\"1?E>$r:F3+$7$^$7$?$,!\"0lItNs<V$KCY$l$,=3DP$F$$$^$9!#=1B(B",
  suspended: "=1B$BL\\9u@~$O!\"?M?H;v8N$N1F6A$G1?E>$r8+9g$o$;$F$$$^$9!#=1B(B",
};
const TOKYU_SUBJECT_ALERT = "=?ISO-2022-JP?B?GyRCIVpFbDVeQH4xPzlUPnBKcyFbTFw5dUB+GyhC?="; // 【東急線運行情報】目黒線
const TOKYU_SUBJECT_REGISTERED = "=?ISO-2022-JP?B?GyRCRWw1XkB+MT85VD5wSnMlYSE8JWshITJxMHdFUE8/ISZKUTk5NDBOOxsoQg==?="; // …会員登録・変更完了

function tokyuMail({ qpBody, subject = TOKYU_SUBJECT_ALERT, authResults = GMAIL_DKIM("traininformation.tokyu.co.jp") }) {
  return rawMail({
    authResults,
    body: qpBody,
    contentType: "text/plain; charset=ISO-2022-JP",
    from: "train@traininformation.tokyu.co.jp",
    subject,
    transferEncoding: "quoted-printable",
  });
}

// Registration-complete mail: lists 目黒線 and mentions 遅れ / 見合わせ, but is not an alert.
const TOKYU_REGISTRATION_BODY = [
  Buffer.from("GyRCTylAfkBfRGohJxsoQg==", "base64"), // 路線設定：
  Buffer.from("\r\n"),
  Buffer.from("GyRCTFw5dUB+GyhC", "base64"), // 目黒線
  Buffer.from("\r\n\r\n"),
  Buffer.from(
    "MTUbJEJKLDBKPmUkTkNZJGwhJjE/RT44KzlnJG8kOyQsSC9AOCReJD8kTzgrOX4kXiRsJGs+bDlnJEskKkNOJGkkOyQ3JF4kOSEjGyhC",
    "base64",
  ), // 15分以上の遅れ・運転見合わせが発生または見込まれる場合にお知らせします。
]
  .map((part) => part.toString("latin1"))
  .join("");

function parse(raw, sources = ALL_SOURCES) {
  return parseTrafficMail({ raw, receivedAt: RECEIVED_AT, sources });
}

describe("classifyMailStatusText", () => {
  it.each([
    ["一部列車に遅れが出ています。", "partiallyDelayed"],
    ["人身事故の影響で運転を見合わせています。", "suspended"],
    ["運転を再開しましたが、一部列車に遅れが出ています。", "partiallyDelayed"],
    ["運転を再開しましたが、遅れが出ています。", "delayed"],
    ["運転を再開しました。", "recovered"],
    ["平常通り運転しています。", "recovered"],
    ["ダイヤが乱れています。", "delayed"],
    ["お知らせ", null],
  ])("%s -> %s", (text, expected) => {
    expect(classifyMailStatusText(text)).toBe(expected);
  });
});

describe("MIME decoding", () => {
  it("decodes UTF-8 base64 and ISO-2022-JP quoted-printable bodies and subjects", () => {
    expect(parseRawMail(yahooMail()).text).toContain("路線名：山手線");
    expect(parseRawMail(tokyuMail({ qpBody: TOKYU_QP.suspended })).text).toBe("目黒線は、人身事故の影響で運転を見合わせています。");
    expect(decodeHeaderValue(TOKYU_SUBJECT_ALERT)).toBe("【東急線運行情報】目黒線");
  });

  it("refuses formats it does not handle instead of guessing", () => {
    const html = rawMail({
      authResults: GMAIL_DKIM("mail.yahoo.co.jp"),
      body: "<p>山手線 遅れ</p>",
      contentType: "text/html; charset=UTF-8",
      from: "alerts-transit@mail.yahoo.co.jp",
      subject: "x",
      transferEncoding: "7bit",
    });
    expect(parseRawMail(html)).toMatchObject({ reason: "unsupportedFormat", text: null });
    expect(parse(html)).toEqual({ outcome: "unsupportedFormat", sourceId: "yahooMail" });
  });
});

describe("parseTrafficMail", () => {
  it("turns the real Yahoo layout into an event for a configured line", () => {
    expect(parse(yahooMail())).toEqual({
      events: [{ kind: "partiallyDelayed", lineId: "jr-east-yamanote", receivedAt: RECEIVED_AT, source: "yahooMail", statusText: "一部列車に遅れが出ています。" }],
      outcome: "event",
      sourceId: "yahooMail",
    });
  });

  it("ignores lines that are not on the dashboard", () => {
    expect(parse(yahooMail({ lineName: "愛知環状鉄道線" }))).toEqual({ outcome: "unmappedLine", sourceId: "yahooMail" });
  });

  it("reads provisional Tokyu alerts, including resumed-but-delayed", () => {
    expect(parse(tokyuMail({ qpBody: TOKYU_QP.suspended })).events?.[0]).toMatchObject({ kind: "suspended", lineId: "tokyu-meguro", source: "tokyuMail" });
    expect(parse(tokyuMail({ qpBody: TOKYU_QP.resumedWithDelay })).events?.[0]?.kind).toBe("partiallyDelayed");
    expect(parse(tokyuMail({ qpBody: TOKYU_QP.recovered })).events?.[0]?.kind).toBe("recovered");
  });

  it("does not mistake the registration mail for an alert", () => {
    expect(parse(tokyuMail({ qpBody: TOKYU_REGISTRATION_BODY, subject: TOKYU_SUBJECT_REGISTERED }))).toEqual({
      outcome: "notOperationInfo",
      sourceId: "tokyuMail",
    });
  });

  it("rejects mail whose DKIM pass is missing, for another domain, or not added by Gmail", () => {
    expect(parse(yahooMail({ authResults: null })).outcome).toBe("notAuthenticated");
    expect(parse(yahooMail({ authResults: GMAIL_DKIM("evil.example") })).outcome).toBe("notAuthenticated");
    expect(parse(yahooMail({ authResults: "attacker.example; dkim=pass header.i=@mail.yahoo.co.jp" })).outcome).toBe("notAuthenticated");
    expect(parse(tokyuMail({ authResults: "mx.google.com; dkim=fail header.i=@traininformation.tokyu.co.jp", qpBody: TOKYU_QP.suspended })).outcome).toBe(
      "notAuthenticated",
    );
  });

  it("only trusts the topmost Authentication-Results header", () => {
    const forged = rawMail({
      authResults: "mx.google.com; dkim=none",
      body: Buffer.from("路線名：山手線\r\n\r\n運転を見合わせています。", "utf8").toString("base64"),
      contentType: "text/plain; charset=UTF-8",
      extraHeaders: [`Authentication-Results: ${GMAIL_DKIM("mail.yahoo.co.jp")}`],
      from: "alerts-transit@mail.yahoo.co.jp",
      subject: "x",
      transferEncoding: "base64",
    });
    expect(parse(forged).outcome).toBe("notAuthenticated");
  });

  it("treats unknown senders as unrelated and Yahoo as off unless opted in", () => {
    expect(parse(yahooMail(), enabledMailTrafficSources({}))).toEqual({ outcome: "otherSender" });
    expect(parse(yahooMail(), enabledMailTrafficSources({ TRAFFIC_MAIL_YAHOO_ENABLED: "1" })).outcome).toBe("event");
    expect(enabledMailTrafficSources({}).map((source) => source.id)).toEqual(["tokyuMail"]);
  });
});

describe("buildMailTrafficEvents", () => {
  let dir;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "traffic-mail-parser-"));
  });

  afterEach(async () => {
    await rm(dir, { force: true, recursive: true });
  });

  async function store(name, raw, receivedAt = RECEIVED_AT) {
    await writeFile(join(dir, `${name}.eml`), raw);
    await writeFile(join(dir, `${name}.json`), JSON.stringify({ receivedAt }));
  }

  it("rebuilds events from every stored mail and reports outcomes by file name only", async () => {
    await store("1-00000001", tokyuMail({ qpBody: TOKYU_REGISTRATION_BODY, subject: TOKYU_SUBJECT_REGISTERED }));
    await store("1-00000002", tokyuMail({ qpBody: TOKYU_QP.suspended }));
    await store("1-00000003", yahooMail({ lineName: "愛知環状鉄道線" }));
    await store("1-00000004", rawMail({ authResults: null, body: "hi", contentType: "text/plain", from: "someone@example.test", subject: "x", transferEncoding: "7bit" }));

    const { events, report } = await buildMailTrafficEvents({ rawDir: dir, sources: ALL_SOURCES });

    expect(events).toEqual([
      { kind: "suspended", lineId: "tokyu-meguro", receivedAt: RECEIVED_AT, source: "tokyuMail", statusText: "目黒線は、人身事故の影響で運転を見合わせています。" },
    ]);
    expect(report).toEqual({
      otherSender: 1,
      "tokyuMail.event": ["1-00000002.eml"],
      "tokyuMail.notOperationInfo": ["1-00000001.eml"],
      "yahooMail.unmappedLine": ["1-00000003.eml"],
    });
  });

  it("returns nothing when no mail has been stored yet", async () => {
    await expect(buildMailTrafficEvents({ rawDir: join(dir, "missing"), sources: ALL_SOURCES })).resolves.toEqual({ events: [], report: {} });
  });

  it("writes events and the report as JSON", async () => {
    const eventsPath = join(dir, "out", "events.json");
    const reportPath = join(dir, "out", "parse-report.json");
    await writeMailTrafficEvents({ events: [], eventsPath, now: new Date(RECEIVED_AT), report: { otherSender: 2 }, reportPath });

    expect(JSON.parse(await readFile(eventsPath, "utf8"))).toEqual({ events: [], generatedAt: RECEIVED_AT });
    expect(JSON.parse(await readFile(reportPath, "utf8"))).toEqual({ generatedAt: RECEIVED_AT, report: { otherSender: 2 } });
  });
});
