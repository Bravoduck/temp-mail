import { HttpError } from "../errors.js";
import { json, readJson } from "../http/responses.js";
import { nowIso } from "../utils/common.js";
import { parseMailboxInput, isValidUsername, validateUsername } from "../utils/validation.js";

export class MailboxService {
  constructor(db, access) {
    this.db = db;
    this.access = access;
  }

async requireMailbox(env, request, username, cfg) {
  const cleanUsername = parseMailboxInput(username, cfg);
  if (!cleanUsername || !isValidUsername(cleanUsername)) {
    throw new HttpError(400, "invalid_username", "Username is invalid or reserved.");
  }

  let mailbox = await this.db.getMailbox(env, cleanUsername);
  if (!mailbox) {
    const createdAt = nowIso();
    await env.DB.prepare(`
      INSERT INTO mailboxes (username, token_hash, created_at, expires_at, last_seen_at, label, message_count)
      VALUES (?, ?, ?, '', ?, '', (SELECT COUNT(*) FROM emails WHERE username = ?))
    `).bind(cleanUsername, "", createdAt, createdAt, cleanUsername).run();
    mailbox = await this.db.getMailbox(env, cleanUsername);
  }

  await env.DB.prepare(`
    UPDATE mailboxes
    SET last_seen_at = ?,
        message_count = (SELECT COUNT(*) FROM emails WHERE username = ?)
    WHERE username = ?
  `).bind(nowIso(), cleanUsername, cleanUsername).run();

  return { username: cleanUsername, mailbox };
}

async handleCreateMailbox(request, env, cfg) {
  const body = await readJson(request);
  let username = parseMailboxInput(body.username || body.email || "", cfg);

  if (!username) username = randomUsername();
  if (!isValidUsername(username)) {
    throw new HttpError(400, "invalid_username", "Username is invalid or reserved.");
  }

  let existing = await this.db.getMailbox(env, username);
  if (existing && (await this.mailboxExpiredEmpty(env, cfg, existing))) {
    await this.wipeMailbox(env, username);
    existing = null;
  }
  if (existing) {
    await env.DB.prepare(`
      UPDATE mailboxes
      SET last_seen_at = ?,
          message_count = (SELECT COUNT(*) FROM emails WHERE username = ?)
      WHERE username = ?
    `).bind(nowIso(), username, username).run();

    return json({
      ok: true,
      username,
      email: username + "@" + cfg.domain,
      token: "",
      createdAt: existing.created_at,
      expiresAt: null,
      noExpiry: true,
      publicAccess: true,
      existing: true,
      maxEmailsPerInbox: cfg.maxEmailsPerInbox
    });
  }

  await this.access.accessGate(env, request);

  const createdAt = nowIso();
  const engine = cfg.defaultEngine === "do" && env.MAILBOX ? "do" : "turso";

  await env.DB.prepare(`
    INSERT INTO mailboxes (username, token_hash, created_at, expires_at, last_seen_at, label, message_count, engine)
    VALUES (?, ?, ?, '', ?, '', (SELECT COUNT(*) FROM emails WHERE username = ?), ?)
  `).bind(username, "", createdAt, createdAt, username, engine).run();

  if (engine === "do") {
    await this.callDo(env, username, "init", { createdAt });
  }

  return json({
    ok: true,
    username,
    email: username + "@" + cfg.domain,
    token: "",
    createdAt,
    expiresAt: null,
    noExpiry: true,
    publicAccess: true,
    existing: false,
    maxEmailsPerInbox: cfg.maxEmailsPerInbox
  }, { status: 201 });
}

async handleMailboxStatus(request, env, cfg) {
  const url = new URL(request.url);
  const username = url.searchParams.get("username") || "";
  const cleanUsername = validateUsername(username, cfg);
  const mailbox = await this.db.getMailbox(env, cleanUsername);
  if (!mailbox) {
    throw new HttpError(404, "mailbox_not_found", "Mailbox was not found.");
  }
  if (await this.mailboxExpiredEmpty(env, cfg, mailbox)) {
    await this.wipeMailbox(env, cleanUsername);
    throw new HttpError(404, "mailbox_not_found", "Mailbox was not found.");
  }
  let stats = null;
  if (mailbox.engine === "do" && env.MAILBOX) {
    const data = await this.callDo(env, cleanUsername, "status", {});
    stats = data.stats;
  } else {
    await env.DB.prepare(`
      UPDATE mailboxes SET last_seen_at = ? WHERE username = ?
    `).bind(nowIso(), cleanUsername).run();
    stats = await this.db.getMailboxStats(env, cleanUsername);
  }

  return json({
    ok: true,
    username: cleanUsername,
    email: cleanUsername + "@" + cfg.domain,
    createdAt: mailbox.created_at,
    expiresAt: null,
    noExpiry: true,
    stats
  });
}

async resolveEngine(env, username) {
  if (!env.MAILBOX) return "turso";
  try {
    const row = await env.DB.prepare(`
    SELECT engine
    FROM mailboxes
    WHERE username = ?
  `).bind(username).first();
    return row && row.engine === "do" ? "do" : "turso";
  } catch (_) {
    return "turso";
  }
}

async callDo(env, username, op, payload) {
  const stub = env.MAILBOX.get(env.MAILBOX.idFromName(username));
  const res = await stub.fetch("https://do/" + op, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload || {})
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (data && data.code) throw new HttpError(res.status, data.code, data.error || "Mailbox object error.");
    throw new Error("Mailbox object error (" + res.status + ")");
  }
  if (data && data.ok === false && data.code) {
    throw new HttpError(data.status || 400, data.code, data.error || "Mailbox object error.");
  }
  return data;
}

async mailboxExpiredEmpty(env, cfg, mailbox) {
  if (!mailbox || mailbox.engine !== "do" || !env.MAILBOX) return false;
  const createdMs = Date.parse(mailbox.created_at || "");
  if (!createdMs || Date.now() - createdMs < cfg.emptyTtlHours * 60 * 60 * 1000) return false;
  const life = await this.callDo(env, mailbox.username, "lifecycle", {});
  if (!life || Number(life.active || 0) > 0 || Number(life.receivedTotal || 0) > 0) return false;
  const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM emails WHERE username = ?`).bind(mailbox.username).first();
  if (row && Number(row.n || 0) > 0) return false;
  return true;
}

async wipeMailbox(env, username) {
  try {
    await this.callDo(env, username, "wipe", {});
  } catch (_) {}
  await env.DB.prepare(`DELETE FROM mailboxes WHERE username = ?`).bind(username).run();
}
}
