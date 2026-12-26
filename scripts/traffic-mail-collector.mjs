// Traffic operation-info email collector (stage 1 of the mail-based traffic source, docs/ARCHITECTURE.md).
//
// Stores every message in the dedicated mailbox as raw .eml plus a small metadata sidecar, so that
// real 東急線運行情報メール / Yahoo!路線情報 mails accumulate as samples before the parser exists.
// This stage does not interpret any message and does not affect what the dashboard shows.
//
// Privacy: raw mails contain the recipient address and tokenized unsubscribe URLs. They are written
// only under server/generated/mail/ (gitignored, and outside the /data directory the local server
// serves), and nothing here logs message bodies, subjects, the account name, or the password.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const DEFAULT_IMAP_HOST = "imap.gmail.com";
export const DEFAULT_IMAP_PORT = 993;
export const DEFAULT_IMAP_MAILBOX = "INBOX";

export function readMailCollectorConfig(env = process.env) {
  const user = env.MAIL_IMAP_USER?.trim();
  const password = env.MAIL_IMAP_PASSWORD?.trim();
  if (!user || !password) {
    return null;
  }

  return {
    host: env.MAIL_IMAP_HOST?.trim() || DEFAULT_IMAP_HOST,
    mailbox: env.MAIL_IMAP_MAILBOX?.trim() || DEFAULT_IMAP_MAILBOX,
    password,
    port: parsePort(env.MAIL_IMAP_PORT),
    user,
  };
}

// createClient returns a fresh ImapFlow-compatible client per run, because an ImapFlow instance
// cannot be reused after logout. Tests pass a fake client.
export async function collectTrafficMail({ createClient, mailbox = DEFAULT_IMAP_MAILBOX, now = () => new Date(), storageDir }) {
  const statePath = join(storageDir, "state.json");
  const rawDir = join(storageDir, "raw");
  const previousState = await readState(statePath);
  const client = createClient();

  try {
    await client.connect();
    const lock = await client.getMailboxLock(mailbox);
    try {
      const uidValidity = String(client.mailbox.uidValidity);
      // A changed UIDVALIDITY means the server renumbered the mailbox, so previous UIDs are meaningless.
      const lastUid = previousState?.uidValidity === uidValidity ? previousState.lastUid : 0;
      let nextLastUid = lastUid;
      let saved = 0;

      await mkdir(rawDir, { recursive: true });
      if (client.mailbox.exists > 0) {
        const query = { envelope: true, internalDate: true, source: true, uid: true };
        for await (const message of client.fetch(`${lastUid + 1}:*`, query, { uid: true })) {
          // "n:*" always includes the highest UID even when it is below n, so filter explicitly.
          if (message.uid <= lastUid || message.source === undefined) {
            continue;
          }

          await saveMessage(rawDir, uidValidity, message, now());
          nextLastUid = Math.max(nextLastUid, message.uid);
          saved += 1;
        }
      }

      await writeJsonAtomically(statePath, { lastUid: nextLastUid, uidValidity });
      return { saved };
    } finally {
      lock.release();
    }
  } catch (error) {
    throw toPublicSafeError(error);
  } finally {
    await client.logout().catch(() => undefined);
  }
}

async function saveMessage(rawDir, uidValidity, message, fetchedAt) {
  const baseName = `${uidValidity}-${String(message.uid).padStart(8, "0")}`;
  await writeFile(join(rawDir, `${baseName}.eml`), message.source);
  await writeFile(
    join(rawDir, `${baseName}.json`),
    `${JSON.stringify(
      {
        // Retention is counted from fetchedAt (docs/ARCHITECTURE.md), so a backlog fetched after downtime
        // still gets its full retention window.
        fetchedAt: fetchedAt.toISOString(),
        from: message.envelope?.from?.map((sender) => sender.address).filter(Boolean) ?? [],
        receivedAt: toIsoString(message.internalDate),
        subject: message.envelope?.subject ?? null,
        uid: message.uid,
        uidValidity,
      },
      null,
      2,
    )}\n`,
    "utf8",
  );
}

async function readState(statePath) {
  try {
    const state = JSON.parse(await readFile(statePath, "utf8"));
    if (typeof state?.uidValidity === "string" && Number.isInteger(state?.lastUid) && state.lastUid >= 0) {
      return state;
    }
  } catch {
    // Missing or unreadable state: start from the beginning of the mailbox.
  }
  return null;
}

async function writeJsonAtomically(path, value) {
  const temporaryPath = `${path}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(temporaryPath, path);
}

// IMAP errors can echo server responses; keep only what is safe for logs and /healthz.
function toPublicSafeError(error) {
  if (error?.authenticationFailed === true) {
    return new Error("IMAP authentication failed");
  }
  const code = typeof error?.code === "string" ? error.code : error?.name ?? "UNKNOWN";
  return new Error(`IMAP collection failed (${code})`);
}

function toIsoString(value) {
  const date = value instanceof Date ? value : typeof value === "string" ? new Date(value) : undefined;
  return date !== undefined && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
}

function parsePort(value) {
  const port = Number.parseInt(value ?? "", 10);
  return Number.isInteger(port) && port > 0 ? port : DEFAULT_IMAP_PORT;
}
