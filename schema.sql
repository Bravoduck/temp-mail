-- Temp Mail database schema (SQLite: Cloudflare D1 or Turso/libSQL).
--
-- The Worker creates and migrates this schema automatically on first use
-- (see src/db/database.js). This file is the human-readable reference and
-- can be applied manually when provisioning a database by hand.

CREATE TABLE IF NOT EXISTS mailboxes (
  username TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT DEFAULT '',
  last_seen_at TEXT,
  label TEXT DEFAULT '',
  message_count INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS emails (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  "from" TEXT,
  subject TEXT,
  body TEXT,
  html TEXT,
  date TEXT NOT NULL,
  raw_html TEXT,
  to_address TEXT,
  reply_to TEXT,
  message_id TEXT,
  headers TEXT,
  received_at TEXT,
  is_read INTEGER DEFAULT 0,
  size INTEGER DEFAULT 0,
  has_html INTEGER DEFAULT 0,
  attachment_count INTEGER DEFAULT 0,
  remote_image_count INTEGER DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_mailboxes_last_seen ON mailboxes(last_seen_at);
CREATE INDEX IF NOT EXISTS idx_emails_username_received ON emails(username, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_emails_username_read ON emails(username, is_read, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_emails_username_date ON emails(username, date DESC);
