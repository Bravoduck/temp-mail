-- Temp Mail registry and archive schema.
--
-- This is the SQL database reached through the DB binding (D1, or Turso
-- when the TURSO secrets are set). It holds the mailbox registry, the
-- archive copy of every email, and the audit log. Each mailbox's live
-- data also lives in its own Durable Object with a matching emails
-- table plus meta and outbox tables; the Worker creates all of it
-- automatically, so this file is documentation and a manual bootstrap,
-- not a required migration.

CREATE TABLE IF NOT EXISTS mailboxes (
  username TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT DEFAULT '',
  last_seen_at TEXT,
  label TEXT DEFAULT '',
  message_count INTEGER DEFAULT 0,
  engine TEXT DEFAULT 'turso',
  owner_hash TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS emails (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  "from" TEXT,
  to_address TEXT,
  reply_to TEXT,
  message_id TEXT,
  subject TEXT,
  body TEXT,
  html TEXT,
  raw_html TEXT,
  headers TEXT,
  date TEXT NOT NULL,
  received_at TEXT,
  is_read INTEGER DEFAULT 0,
  size INTEGER DEFAULT 0,
  has_html INTEGER DEFAULT 0,
  attachment_count INTEGER DEFAULT 0,
  remote_image_count INTEGER DEFAULT 0,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT,
  action TEXT,
  at TEXT,
  ip_hash TEXT,
  detail TEXT
);

CREATE INDEX IF NOT EXISTS idx_mailboxes_last_seen ON mailboxes(last_seen_at);
CREATE INDEX IF NOT EXISTS idx_emails_username_received ON emails(username, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_emails_username_read ON emails(username, is_read, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_emails_username_date ON emails(username, date DESC);
