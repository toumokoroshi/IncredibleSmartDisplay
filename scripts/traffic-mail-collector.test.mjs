import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { collectTrafficMail, readMailCollectorConfig } from "./traffic-mail-collector.mjs";

const FAKE_USER = "fake-user@example.test";
const FAKE_PASSWORD = "fake-app-password";

function message(uid, subject = `subject ${uid}`) {
  return {
    envelope: { from: [{ address: "train@traininformation.tokyu.co.jp", name: "東急電鉄" }], subject },
    internalDate: new Date("2026-10-08T08:00:00+09:00"),
    source: Buffer.from(`Subject: ${subject}\r\n\r\nbody ${uid}\r\n`),
    uid,
  };
}

// Mimics the subset of ImapFlow used by the collector, including IMAP "n:*" semantics:
// the highest UID is always returned even when it is below n.
function fakeClient({ uidValidity = 100n, messages = [], connectError } = {}) {
  const release = vi.fn();
  const client = {
    connect: vi.fn(async () => {
      if (connectError) {
        throw connectError;
      }
    }),
    fetch: vi.fn(async function* (range) {
      const from = Number.parseInt(range.split(":")[0], 10);
      const highest = messages.at(-1);
      const matched = messages.filter((item) => item.uid >= from);
      for (const item of matched.length > 0 ? matched : highest ? [highest] : []) {
        yield item;
      }
    }),
    getMailboxLock: vi.fn(async () => ({ release })),
    logout: vi.fn(async () => undefined),
    mailbox: { exists: messages.length, uidValidity },
    release,
  };
  return client;
}

describe("collectTrafficMail", () => {
  let storageDir;

  beforeEach(async () => {
    storageDir = await mkdtemp(join(tmpdir(), "traffic-mail-"));
  });

  afterEach(async () => {
    await rm(storageDir, { force: true, recursive: true });
  });

  it("saves each message as raw .eml with a metadata sidecar and records the last UID", async () => {
    const client = fakeClient({ messages: [message(1), message(2, "【東急線運行情報】")] });

    const fetchedAt = new Date("2026-10-10T01:02:03.000Z");
    await expect(collectTrafficMail({ createClient: () => client, now: () => fetchedAt, storageDir })).resolves.toEqual({ saved: 2 });

    const files = (await readdir(join(storageDir, "raw"))).sort();
    expect(files).toEqual(["100-00000001.eml", "100-00000001.json", "100-00000002.eml", "100-00000002.json"]);
    expect(await readFile(join(storageDir, "raw", "100-00000002.eml"), "utf8")).toContain("body 2");
    expect(JSON.parse(await readFile(join(storageDir, "raw", "100-00000002.json"), "utf8"))).toEqual({
      fetchedAt: "2026-10-10T01:02:03.000Z",
      from: ["train@traininformation.tokyu.co.jp"],
      receivedAt: "2026-10-07T23:00:00.000Z",
      subject: "【東急線運行情報】",
      uid: 2,
      uidValidity: "100",
    });
    expect(JSON.parse(await readFile(join(storageDir, "state.json"), "utf8"))).toEqual({ lastUid: 2, uidValidity: "100" });
    expect(client.release).toHaveBeenCalledOnce();
    expect(client.logout).toHaveBeenCalledOnce();
  });

  it("only saves messages newer than the recorded UID, even though n:* returns the highest UID", async () => {
    await collectTrafficMail({ createClient: () => fakeClient({ messages: [message(1), message(2)] }), storageDir });

    const unchanged = fakeClient({ messages: [message(1), message(2)] });
    await expect(collectTrafficMail({ createClient: () => unchanged, storageDir })).resolves.toEqual({ saved: 0 });
    expect(unchanged.fetch.mock.calls[0][0]).toBe("3:*");

    const withNew = fakeClient({ messages: [message(1), message(2), message(3)] });
    await expect(collectTrafficMail({ createClient: () => withNew, storageDir })).resolves.toEqual({ saved: 1 });
    expect(JSON.parse(await readFile(join(storageDir, "state.json"), "utf8"))).toEqual({ lastUid: 3, uidValidity: "100" });
  });

  it("starts over when the mailbox UIDVALIDITY changes", async () => {
    await collectTrafficMail({ createClient: () => fakeClient({ messages: [message(5)] }), storageDir });

    const renumbered = fakeClient({ messages: [message(1)], uidValidity: 200n });
    await expect(collectTrafficMail({ createClient: () => renumbered, storageDir })).resolves.toEqual({ saved: 1 });
    expect(renumbered.fetch.mock.calls[0][0]).toBe("1:*");
    expect(JSON.parse(await readFile(join(storageDir, "state.json"), "utf8"))).toEqual({ lastUid: 1, uidValidity: "200" });
  });

  it("does not fetch from an empty mailbox", async () => {
    const client = fakeClient({ messages: [] });

    await expect(collectTrafficMail({ createClient: () => client, storageDir })).resolves.toEqual({ saved: 0 });
    expect(client.fetch).not.toHaveBeenCalled();
    expect(JSON.parse(await readFile(join(storageDir, "state.json"), "utf8"))).toEqual({ lastUid: 0, uidValidity: "100" });
  });

  it("reports authentication failures without echoing server text or credentials", async () => {
    const authError = Object.assign(new Error(`[AUTHENTICATIONFAILED] Invalid credentials for ${FAKE_USER} ${FAKE_PASSWORD}`), {
      authenticationFailed: true,
    });
    const client = fakeClient({ connectError: authError });

    const failure = collectTrafficMail({ createClient: () => client, storageDir });

    await expect(failure).rejects.toThrow("IMAP authentication failed");
    await failure.catch((error) => {
      expect(error.message).not.toContain(FAKE_USER);
      expect(error.message).not.toContain(FAKE_PASSWORD);
    });
    expect(client.logout).toHaveBeenCalledOnce();
  });

  it("reduces other IMAP errors to their code", async () => {
    const client = fakeClient({ connectError: Object.assign(new Error(`timeout talking to ${FAKE_USER}`), { code: "ETIMEDOUT" }) });

    await expect(collectTrafficMail({ createClient: () => client, storageDir })).rejects.toThrow("IMAP collection failed (ETIMEDOUT)");
  });
});

describe("readMailCollectorConfig", () => {
  it("is disabled unless both the account and the app password are set", () => {
    expect(readMailCollectorConfig({})).toBeNull();
    expect(readMailCollectorConfig({ MAIL_IMAP_USER: FAKE_USER })).toBeNull();
    expect(readMailCollectorConfig({ MAIL_IMAP_PASSWORD: FAKE_PASSWORD, MAIL_IMAP_USER: " " })).toBeNull();
  });

  it("defaults to Gmail IMAP over TLS and the INBOX", () => {
    expect(readMailCollectorConfig({ MAIL_IMAP_PASSWORD: FAKE_PASSWORD, MAIL_IMAP_USER: FAKE_USER })).toEqual({
      host: "imap.gmail.com",
      mailbox: "INBOX",
      password: FAKE_PASSWORD,
      port: 993,
      user: FAKE_USER,
    });
  });

  it("accepts host, port, and mailbox overrides", () => {
    expect(
      readMailCollectorConfig({
        MAIL_IMAP_HOST: "imap.example.test",
        MAIL_IMAP_MAILBOX: "traffic",
        MAIL_IMAP_PASSWORD: FAKE_PASSWORD,
        MAIL_IMAP_PORT: "1993",
        MAIL_IMAP_USER: FAKE_USER,
      }),
    ).toMatchObject({ host: "imap.example.test", mailbox: "traffic", port: 1993 });
  });
});
