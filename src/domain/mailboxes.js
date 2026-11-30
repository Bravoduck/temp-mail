/**
 * Mailbox lifecycle and access control: creation, token verification,
 * statistics and retention pruning.
 */

import { HttpError } from "../errors.js";
import { parseMailboxInput, isValidUsername } from "../utils/validation.js";
import { nowIso } from "../utils/text.js";
import { json, readJson } from "../http/responses.js";

const RANDOM_NAMES = [
  "liam", "noah", "oliver", "henry", "james", "elijah", "lucas", "levi", "ezra", "jack",
  "leo", "mason", "ethan", "logan", "owen", "luca", "asher", "gabriel", "arthur", "oscar",
  "emma", "amelia", "sophia", "mia", "isabella", "evelyn", "sofia", "ava", "luna", "ella",
  "avery", "scarlett", "grace", "chloe", "aria", "lily", "aubrey", "zoey", "nora", "hazel",
];

/**
 * Generate a readable random mailbox name, for example "leo4821".
 * Mirrors the generator the web client uses for its random-address button.
 */
export function randomUsername() {
  const name = RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)];
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return name + suffix;
}

export class MailboxService {
  constructor(env, cfg) {
    this.env = env;
    this.cfg = cfg;
  }

async get(username) {
  return await this.env.DB.prepare(`
    SELECT username, token_hash, created_at, expires_at, last_seen_at, label, message_count
    FROM mailboxes
    WHERE username = ?
  `).bind(username).first();
}

async require(request, username) {
  const cleanUsername = parseMailboxInput(username, this.cfg);
  if (!cleanUsername || !isValidUsername(cleanUsername)) {
    throw new HttpError(400, "invalid_username", "Username is invalid or reserved.");
  }

  let mailbox = await this.get(cleanUsername);
  if (!mailbox) {
    const createdAt = nowIso();
    await this.env.DB.prepare(`
      INSERT INTO mailboxes (username, token_hash, created_at, expires_at, last_seen_at, label, message_count)
      VALUES (?, ?, ?, '', ?, '', (SELECT COUNT(*) FROM emails WHERE username = ?))
    `).bind(cleanUsername, "", createdAt, createdAt, cleanUsername).run();
    mailbox = await this.get(cleanUsername);
  }

  await this.env.DB.prepare(`
    UPDATE mailboxes
    SET last_seen_at = ?,
        message_count = (SELECT COUNT(*) FROM emails WHERE username = ?)
    WHERE username = ?
  `).bind(nowIso(), cleanUsername, cleanUsername).run();

  return { username: cleanUsername, mailbox };
}

async stats(username) {
  const row = await this.env.DB.prepare(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END) AS unread,
      SUM(CASE WHEN has_html = 1 THEN 1 ELSE 0 END) AS html_count,
      SUM(CASE WHEN attachment_count > 0 THEN 1 ELSE 0 END) AS attachment_count
    FROM emails
    WHERE username = ?
  `).bind(username).first();

  return {
    total: Number(row?.total || 0),
    unread: Number(row?.unread || 0),
    html: Number(row?.html_count || 0),
    attachments: Number(row?.attachment_count || 0)
  };
}

async prune(username) {
  await this.env.DB.prepare(`
    DELETE FROM emails
    WHERE username = ?
      AND id NOT IN (
        SELECT id
        FROM emails
        WHERE username = ?
        ORDER BY COALESCE(received_at, date) DESC
        LIMIT ?
      )
  `).bind(username, username, this.cfg.maxEmailsPerInbox).run();

  await this.env.DB.prepare(`
    UPDATE mailboxes
    SET message_count = (SELECT COUNT(*) FROM emails WHERE username = ?)
    WHERE username = ?
  `).bind(username, username).run();
}

async create(request) {
  const body = await readJson(request);
  let username = parseMailboxInput(body.username || body.email || "", this.cfg);

  if (!username) username = randomUsername();
  if (!isValidUsername(username)) {
    throw new HttpError(400, "invalid_username", "Username is invalid or reserved.");
  }

  const existing = await this.get(username);
  if (existing) {
    await this.env.DB.prepare(`
      UPDATE mailboxes
      SET last_seen_at = ?,
          message_count = (SELECT COUNT(*) FROM emails WHERE username = ?)
      WHERE username = ?
    `).bind(nowIso(), username, username).run();

    return json({
      ok: true,
      username,
      email: username + "@" + this.cfg.domain,
      token: "",
      createdAt: existing.created_at,
      expiresAt: null,
      noExpiry: true,
      publicAccess: true,
      existing: true,
      maxEmailsPerInbox: this.cfg.maxEmailsPerInbox
    });
  }

  const createdAt = nowIso();

  await this.env.DB.prepare(`
    INSERT INTO mailboxes (username, token_hash, created_at, expires_at, last_seen_at, label, message_count)
    VALUES (?, ?, ?, '', ?, '', (SELECT COUNT(*) FROM emails WHERE username = ?))
  `).bind(username, "", createdAt, createdAt, username).run();

  return json({
    ok: true,
    username,
    email: username + "@" + this.cfg.domain,
    token: "",
    createdAt,
    expiresAt: null,
    noExpiry: true,
    publicAccess: true,
    maxEmailsPerInbox: this.cfg.maxEmailsPerInbox
  }, { status: 201 });
}

async status(request) {
  const url = new URL(request.url);
  const username = url.searchParams.get("username") || "";
  const auth = await this.require(request, username);
  const stats = await this.stats(auth.username);

  return json({
    ok: true,
    username: auth.username,
    email: auth.username + "@" + this.cfg.domain,
    createdAt: auth.mailbox.created_at,
    expiresAt: null,
    noExpiry: true,
    stats
  });
}

}
