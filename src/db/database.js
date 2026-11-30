/**
 * Database selection and schema management.
 *
 * When TURSO_DATABASE_URL and TURSO_AUTH_TOKEN are configured, the Turso
 * adapter replaces the D1 binding transparently. The schema is created and
 * migrated on first use, then cached for the lifetime of the isolate.
 */

import { createTursoDb } from "./turso.js";

let dbReady = false;

function applyTursoDb(env) {
  if (env && env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN) {
    return Object.assign({}, env, { DB: createTursoDb(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN) });
  }
  return env;
}


async function ensureDatabase(env) {
  if (dbReady) return;
  if (!env.DB) throw new Error("D1 binding 'DB' is required.");

  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS mailboxes (
      username TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT DEFAULT '',
      last_seen_at TEXT,
      label TEXT DEFAULT '',
      message_count INTEGER DEFAULT 0
    )
  `).run();

  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS emails (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      "from" TEXT,
      subject TEXT,
      body TEXT,
      html TEXT,
      date TEXT NOT NULL
    )
  `).run();

  const migrations = [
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
    `ALTER TABLE emails ADD COLUMN remote_image_count INTEGER DEFAULT 0`
  ];

  for (const sql of migrations) {
    try {
      await env.DB.prepare(sql).run();
    } catch (e) {
      const message = String(e && e.message ? e.message : e);
      if (!/duplicate column|already exists/i.test(message)) {
        console.log("Schema note:", message);
      }
    }
  }

  const indexes = [
    `CREATE INDEX IF NOT EXISTS idx_mailboxes_last_seen ON mailboxes(last_seen_at)`,
    `CREATE INDEX IF NOT EXISTS idx_emails_username_received ON emails(username, received_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_emails_username_read ON emails(username, is_read, received_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_emails_username_date ON emails(username, date DESC)`
  ];

  for (const sql of indexes) {
    try {
      await env.DB.prepare(sql).run();
    } catch (e) {
      console.log("Index note:", e);
    }
  }

  dbReady = true;
}

/**
 * Facade used by the application entry point.
 */
export class Database {
  static applyTo(env) {
    return applyTursoDb(env);
  }

  static async ensure(env) {
    return ensureDatabase(env);
  }
}
