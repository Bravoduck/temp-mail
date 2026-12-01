import { nowIso } from "../utils/common.js";

export function statsFromRow(row) {
  return {
    total: Number(row?.total || 0),
    unread: Number(row?.unread || 0),
    html: Number(row?.html_count || 0),
    attachments: Number(row?.attachment_count || 0)
  };
}

export class Database {
  constructor() {
    this.dbReady = false;
  }

async ensureDatabase(env) {
  if (this.dbReady) return;
  if (!env.DB) throw new Error("D1 binding 'DB' is required.");

  const coreSql = [
    `
    CREATE TABLE IF NOT EXISTS mailboxes (
      username TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT DEFAULT '',
      last_seen_at TEXT,
      label TEXT DEFAULT '',
      message_count INTEGER DEFAULT 0
    )
  `,
    `
    CREATE TABLE IF NOT EXISTS emails (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      "from" TEXT,
      subject TEXT,
      body TEXT,
      html TEXT,
      date TEXT NOT NULL
    )
  `
  ];

  const alterSql = [
    `ALTER TABLE emails ADD COLUMN raw_html TEXT`,
    `ALTER TABLE emails ADD COLUMN to_address TEXT`,
    `ALTER TABLE emails ADD COLUMN reply_to TEXT`,
    `ALTER TABLE emails ADD COLUMN message_id TEXT`,
    `ALTER TABLE emails ADD COLUMN headers TEXT`,
    `ALTER TABLE emails ADD COLUMN received_at TEXT`,
    `ALTER TABLE emails ADD COLUMN is_read INTEGER DEFAULT 0`,
    `ALTER TABLE emails ADD COLUMN size INTEGER DEFAULT 0`,
    `ALTER TABLE emails ADD COLUMN has_html INTEGER DEFAULT 0`,
    `ALTER TABLE emails ADD COLUMN attachment_count INTEGER DEFAULT 0`,
    `ALTER TABLE emails ADD COLUMN remote_image_count INTEGER DEFAULT 0`,
    `ALTER TABLE mailboxes ADD COLUMN engine TEXT DEFAULT 'turso'`,
    `ALTER TABLE mailboxes ADD COLUMN owner_hash TEXT DEFAULT ''`,
    `ALTER TABLE emails ADD COLUMN deleted_at TEXT`,
    `CREATE TABLE IF NOT EXISTS audit_log (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, action TEXT, at TEXT, ip_hash TEXT, detail TEXT)`,
    `DELETE FROM emails WHERE deleted_at IS NOT NULL`
  ];

  const indexSql = [
    `CREATE INDEX IF NOT EXISTS idx_mailboxes_last_seen ON mailboxes(last_seen_at)`,
    `CREATE INDEX IF NOT EXISTS idx_emails_username_received ON emails(username, received_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_emails_username_read ON emails(username, is_read, received_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_emails_username_date ON emails(username, date DESC)`
  ];

  const allSql = coreSql.concat(alterSql, indexSql);
  const stmts = allSql.map((sql) => env.DB.prepare(sql));

  if (typeof env.DB.batchLenient === "function") {
    const results = await env.DB.batchLenient(stmts);
    let coreFailed = false;
    results.forEach((r, i) => {
      if (r.success) return;
      if (i < coreSql.length) {
        coreFailed = true;
        console.log("Schema note:", r.error);
      } else if (i < coreSql.length + alterSql.length) {
        if (!/duplicate column|already exists/i.test(r.error || "")) console.log("Schema note:", r.error);
      } else {
        console.log("Index note:", r.error);
      }
    });
    if (coreFailed) throw new Error("Schema init failed.");
  } else {
    for (let i = 0; i < stmts.length; i++) {
      try {
        await stmts[i].run();
      } catch (e) {
        if (i < coreSql.length) throw e;
        const message = String(e && e.message ? e.message : e);
        if (i < coreSql.length + alterSql.length) {
          if (!/duplicate column|already exists/i.test(message)) console.log("Schema note:", message);
        } else {
          console.log("Index note:", e);
        }
      }
    }
  }

  this.dbReady = true;
}

async getMailbox(env, username) {
  return await env.DB.prepare(`
    SELECT username, token_hash, created_at, expires_at, last_seen_at, label, message_count, engine, owner_hash
    FROM mailboxes
    WHERE username = ?
  `).bind(username).first();
}

async findMailboxRow(env, username) {
  return await this.getMailbox(env, username);
}

mailboxSelectStmt(env, username) {
  return env.DB.prepare(`
    SELECT username, token_hash, created_at, expires_at, last_seen_at, label, message_count, engine, owner_hash
    FROM mailboxes
    WHERE username = ?
  `).bind(username);
}

mailboxTouchStmt(env, username) {
  return env.DB.prepare(`
    UPDATE mailboxes
    SET last_seen_at = ?,
        message_count = (SELECT COUNT(*) FROM emails WHERE username = ?)
    WHERE username = ?
  `).bind(nowIso(), username, username);
}

mailboxSeenStmt(env, username) {
  return env.DB.prepare(`
    UPDATE mailboxes
    SET last_seen_at = ?
    WHERE username = ?
  `).bind(nowIso(), username);
}

mailboxRecountStmt(env, username) {
  return env.DB.prepare(`
    UPDATE mailboxes
    SET message_count = (SELECT COUNT(*) FROM emails WHERE username = ?)
    WHERE username = ?
  `).bind(username, username);
}

mailboxStatsStmt(env, username) {
  return env.DB.prepare(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END) AS unread,
      SUM(CASE WHEN has_html = 1 THEN 1 ELSE 0 END) AS html_count,
      SUM(CASE WHEN attachment_count > 0 THEN 1 ELSE 0 END) AS attachment_count
    FROM emails
    WHERE username = ? AND deleted_at IS NULL
  `).bind(username);
}

async getMailboxStats(env, username) {
  const row = await this.mailboxStatsStmt(env, username).first();
  return statsFromRow(row);
}
}
