import { clamp, toInt } from "../config.js";
import { createTursoDb } from "../db/turso.js";
import { json } from "../http/responses.js";
import { likePattern, nowIso } from "../utils/common.js";
import { statsFromRow } from "../db/database.js";

export class MailboxDO {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.sql = state.storage.sql;
    state.blockConcurrencyWhile(async () => {
      this.sql.exec(`
        CREATE TABLE IF NOT EXISTS meta (
          key TEXT PRIMARY KEY,
          value TEXT
        )
      `);
      this.sql.exec(`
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
        )
      `);
      this.sql.exec(`CREATE INDEX IF NOT EXISTS idx_do_emails_received ON emails(received_at DESC)`);
      this.sql.exec(`
        CREATE TABLE IF NOT EXISTS audit_log (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          action TEXT,
          at TEXT,
          ip_hash TEXT,
          detail TEXT
        )
      `);
      this.sql.exec(`
        CREATE TABLE IF NOT EXISTS outbox (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          op TEXT,
          payload TEXT,
          at TEXT
        )
      `);
      try {
        const flag = this.sql.exec(`SELECT value FROM meta WHERE key = 'trash_purged'`).toArray();
        if (!flag.length) {
          this.sql.exec(`DELETE FROM emails WHERE deleted_at IS NOT NULL`);
          this.sql.exec(`INSERT OR REPLACE INTO meta (key, value) VALUES ('trash_purged', '1')`);
        }
      } catch (_) {}
    });
  }

  username() {
    if (this.state.id && this.state.id.name) return this.state.id.name;
    const rows = this.sql.exec(`SELECT value FROM meta WHERE key = 'username'`).toArray();
    return rows.length ? rows[0].value : "";
  }

  metaGet(key) {
    const rows = this.sql.exec(`SELECT value FROM meta WHERE key = ?`, key).toArray();
    return rows.length ? rows[0].value : null;
  }

  metaSet(key, value) {
    this.sql.exec(`INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)`, key, value);
  }

  audit(action, detail, ipHash) {
    try {
      this.sql.exec(`INSERT INTO audit_log (action, at, ip_hash, detail) VALUES (?, ?, ?, ?)`, action, nowIso(), String(ipHash || ""), String(detail || "").slice(0, 500));
    } catch (_) {}
  }

  outbox(op, payload) {
    this.sql.exec(`INSERT INTO outbox (op, payload, at) VALUES (?, ?, ?)`, op, JSON.stringify(payload || {}), nowIso());
  }

  async ensureAlarm() {
    try {
      const current = await this.state.storage.getAlarm();
      if (current === null || current === undefined) {
        await this.state.storage.setAlarm(Date.now() + 5 * 60 * 1000);
      }
    } catch (_) {}
  }

  notifyChanged() {
    let sockets = [];
    try {
      sockets = this.state.getWebSockets();
    } catch (_) {}
    for (const ws of sockets) {
      try {
        ws.send(JSON.stringify({ type: "changed" }));
      } catch (_) {}
    }
  }

  stats() {
    const rows = this.sql.exec(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END) AS unread,
        SUM(CASE WHEN has_html = 1 THEN 1 ELSE 0 END) AS html_count,
        SUM(CASE WHEN attachment_count > 0 THEN 1 ELSE 0 END) AS attachment_count
      FROM emails
      WHERE deleted_at IS NULL
    `).toArray();
    return statsFromRow(rows.length ? rows[0] : null);
  }

  async keyGate(p) {
    if (p && p.gateOk === true) return null;
    return { ok: false, status: 403, code: "access_key_required", error: "Deleting needs a valid access key session." };
  }

  async fetch(request) {
    if (request.headers.get("Upgrade") === "websocket") {
      const pair = new WebSocketPair();
      this.state.acceptWebSocket(pair[1]);
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    const url = new URL(request.url);
    const op = url.pathname.replace(/^\/+/, "");
    let payload = {};
    try {
      payload = await request.json();
    } catch (_) {}
    try {
      const result = await this.dispatch(op, payload || {});
      const status = result && result.ok === false && result.status ? result.status : 200;
      return json(result, { status });
    } catch (e) {
      console.error("MailboxDO error:", op, e);
      return json({ ok: false, error: "Mailbox object failed." }, { status: 500 });
    }
  }

  async dispatch(op, p) {
    const username = this.username();
    if (username && !this.metaGet("username")) this.metaSet("username", username);

    if (op === "init") {
      if (p.createdAt && !this.metaGet("created_at")) this.metaSet("created_at", String(p.createdAt));
      if (p.ownerHash && !this.metaGet("owner_hash")) this.metaSet("owner_hash", String(p.ownerHash));
      this.outbox("mailbox_meta", { createdAt: this.metaGet("created_at") || nowIso() });
      await this.ensureAlarm();
      return { ok: true };
    }

    if (op === "status") {
      return {
        ok: true,
        createdAt: this.metaGet("created_at") || "",
        stats: this.stats()
      };
    }

    if (op === "lifecycle") {
      const rt = this.metaGet("received_total");
      return {
        ok: true,
        createdAt: this.metaGet("created_at") || "",
        receivedTotal: rt ? Number(rt) : 0,
        active: this.stats().total
      };
    }

    if (op === "wipe") {
      this.sql.exec(`DELETE FROM emails`);
      this.sql.exec(`DELETE FROM outbox`);
      this.sql.exec(`DELETE FROM audit_log`);
      this.sql.exec(`DELETE FROM meta`);
      return { ok: true };
    }

    if (op === "diag") {
      let alarmAt = null;
      try {
        alarmAt = await this.state.storage.getAlarm();
      } catch (_) {}
      const pending = this.sql.exec(`SELECT op FROM outbox ORDER BY id ASC LIMIT 20`).toArray();
      return {
        ok: true,
        alarmAt,
        outboxPending: pending.length,
        outboxOps: pending.map((r) => r.op),
        lastFlushAt: this.metaGet("last_flush_at") || "",
        lastFlushError: this.metaGet("last_flush_error") || "",
        lastAlarmAt: this.metaGet("last_alarm_at") || "",
        hasTursoUrl: !!this.env.TURSO_DATABASE_URL,
        hasTursoToken: !!this.env.TURSO_AUTH_TOKEN,
        claimed: !!this.metaGet("owner_hash")
      };
    }

    if (op === "list") {
      const limit = clamp(toInt(p.limit, 80), 1, 100);
      const offset = clamp(toInt(p.offset, 0), 0, 5000);
      const filter = String(p.filter || "all").toLowerCase();
      const sort = String(p.sort || "desc").toLowerCase() === "asc" ? "ASC" : "DESC";
      const search = String(p.q || "").trim().slice(0, 120);
      const where = ["deleted_at IS NULL"];
      const params = [];
      if (filter === "unread") where.push("is_read = 0");
      if (filter === "read") where.push("is_read = 1");
      if (filter === "html") where.push("has_html = 1");
      if (filter === "text") where.push("has_html = 0");
      if (search) {
        const pattern = likePattern(search);
        where.push("(LOWER(COALESCE(subject, '')) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(\"from\", '')) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(body, '')) LIKE ? ESCAPE '\\')");
        params.push(pattern, pattern, pattern);
      }
      const rows = this.sql.exec(`
        SELECT
          id,
          username,
          "from" AS sender,
          to_address,
          subject,
          substr(COALESCE(body, ''), 1, 320) AS snippet,
          COALESCE(received_at, date) AS received_at,
          is_read,
          has_html,
          size,
          attachment_count,
          remote_image_count
        FROM emails
        WHERE ${where.join(" AND ")}
        ORDER BY COALESCE(received_at, date) ${sort}
        LIMIT ? OFFSET ?
      `, ...params, limit, offset).toArray();
      return { ok: true, emails: rows, stats: this.stats() };
    }

    if (op === "get") {
      const rows = this.sql.exec(`
        SELECT
          id,
          username,
          "from" AS sender,
          to_address,
          reply_to,
          message_id,
          subject,
          body,
          html,
          raw_html,
          headers,
          COALESCE(received_at, date) AS received_at,
          is_read,
          has_html,
          size,
          attachment_count,
          remote_image_count
        FROM emails
        WHERE id = ? AND deleted_at IS NULL
      `, String(p.id || "")).toArray();
      const row = rows.length ? rows[0] : null;
      if (row) {
        this.sql.exec(`UPDATE emails SET is_read = 1 WHERE id = ?`, row.id);
        this.outbox("mark_email", { id: row.id, isRead: 1 });
        await this.ensureAlarm();
      }
      return { ok: true, row };
    }

    if (op === "insert") {
      const e = p.email || {};
      const id = String(e.id || crypto.randomUUID());
      this.sql.exec(`
        INSERT OR REPLACE INTO emails (
          id, username, "from", to_address, reply_to, message_id, subject, body, html, raw_html,
          headers, date, received_at, is_read, size, has_html, attachment_count, remote_image_count, deleted_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, NULL)
      `,
        id,
        username,
        String(e.from || "").slice(0, 1000),
        String(e.to || "").slice(0, 1000),
        String(e.replyTo || "").slice(0, 1000),
        String(e.messageId || "").slice(0, 500),
        String(e.subject || "").slice(0, 1000),
        String(e.body || ""),
        String(e.html || ""),
        String(e.rawHtml || ""),
        String(e.headers || "{}").slice(0, 60000),
        String(e.date || nowIso()),
        String(e.receivedAt || e.date || nowIso()),
        Number(e.size || 0),
        e.hasHtml ? 1 : 0,
        Number(e.attachmentCount || 0),
        Number(e.remoteImageCount || 0)
      );
      const rtPrev = this.metaGet("received_total");
      this.metaSet("received_total", String((rtPrev ? Number(rtPrev) : 0) + 1));
      const maxKeep = clamp(toInt(p.maxEmails, 100), 10, 500);
      const pruned = this.sql.exec(`
        SELECT id FROM emails
        WHERE deleted_at IS NULL
        ORDER BY COALESCE(received_at, date) DESC
        LIMIT -1 OFFSET ?
      `, maxKeep).toArray();
      for (const extra of pruned) {
        this.sql.exec(`DELETE FROM emails WHERE id = ?`, extra.id);
        this.outbox("delete_email", { id: extra.id });
      }
      this.outbox("upsert_email", { email: this.fullRow(id) });
      this.notifyChanged();
      await this.ensureAlarm();
      return { ok: true, id };
    }

    if (op === "markOne") {
      const cur = this.sql.exec(`UPDATE emails SET is_read = ? WHERE id = ? AND deleted_at IS NULL`, p.isRead ? 1 : 0, String(p.id || ""));
      this.outbox("mark_email", { id: String(p.id || ""), isRead: p.isRead ? 1 : 0 });
      await this.ensureAlarm();
      return { ok: true, updated: cur.rowsWritten || 0 };
    }

    if (op === "markAll") {
      const cur = this.sql.exec(`UPDATE emails SET is_read = ? WHERE deleted_at IS NULL`, p.isRead ? 1 : 0);
      this.outbox("mark_all", { isRead: p.isRead ? 1 : 0 });
      await this.ensureAlarm();
      return { ok: true, updated: cur.rowsWritten || 0 };
    }

    if (op === "markMany") {
      const ids = Array.isArray(p.ids) ? p.ids.map((x) => String(x)).filter(Boolean).slice(0, 100) : [];
      let updated = 0;
      for (const id of ids) {
        const cur = this.sql.exec(`UPDATE emails SET is_read = ? WHERE id = ? AND deleted_at IS NULL`, p.isRead ? 1 : 0, id);
        updated += cur.rowsWritten || 0;
        this.outbox("mark_email", { id, isRead: p.isRead ? 1 : 0 });
      }
      await this.ensureAlarm();
      return { ok: true, updated };
    }

    if (op === "deleteOne") {
      const denied = await this.keyGate(p);
      if (denied) return denied;
      const cur = this.sql.exec(`DELETE FROM emails WHERE id = ?`, String(p.id || ""));
      if (cur.rowsWritten) {
        this.outbox("delete_email", { id: String(p.id || "") });
        this.audit("delete_one", String(p.id || ""), p.ipHash);
        this.notifyChanged();
        await this.ensureAlarm();
      }
      return { ok: true, deleted: cur.rowsWritten || 0 };
    }

    if (op === "deleteMany") {
      const denied = await this.keyGate(p);
      if (denied) return denied;
      const ids = Array.isArray(p.ids) ? p.ids.map((x) => String(x)).filter(Boolean).slice(0, 100) : [];
      let deleted = 0;
      for (const id of ids) {
        const cur = this.sql.exec(`DELETE FROM emails WHERE id = ?`, id);
        if (cur.rowsWritten) {
          deleted += cur.rowsWritten;
          this.outbox("delete_email", { id });
        }
      }
      if (deleted) {
        this.audit("delete_many", ids.join(","), p.ipHash);
        this.notifyChanged();
        await this.ensureAlarm();
      }
      return { ok: true, deleted };
    }

    if (op === "deleteAll") {
      const denied = await this.keyGate(p);
      if (denied) return denied;
      const before = this.stats().total;
      const ids = this.sql.exec(`SELECT id FROM emails`).toArray();
      const cur = this.sql.exec(`DELETE FROM emails`);
      for (const row of ids) this.outbox("delete_email", { id: row.id });
      this.audit("delete_all", "before=" + before, p.ipHash);
      this.notifyChanged();
      await this.ensureAlarm();
      return { ok: true, before, deleted: cur.rowsWritten || 0, remaining: 0 };
    }

    if (op === "count") {
      return { ok: true, total: this.stats().total };
    }

    if (op === "flush") {
      await this.flushOutbox();
      const pending = this.sql.exec(`SELECT COUNT(*) AS n FROM outbox`).toArray();
      return { ok: true, pending: pending.length ? Number(pending[0].n) : 0 };
    }

    if (op === "exportAll") {
      const rows = this.sql.exec(`SELECT * FROM emails ORDER BY COALESCE(received_at, date) ASC`).toArray();
      return { ok: true, createdAt: this.metaGet("created_at") || "", emails: rows };
    }

    if (op === "importAll") {
      if (p.createdAt && !this.metaGet("created_at")) this.metaSet("created_at", String(p.createdAt));
      if (p.ownerHash && !this.metaGet("owner_hash")) this.metaSet("owner_hash", String(p.ownerHash));
      const rows = Array.isArray(p.emails) ? p.emails : [];
      let imported = 0;
      for (const e of rows) {
        this.sql.exec(`
          INSERT OR REPLACE INTO emails (
            id, username, "from", to_address, reply_to, message_id, subject, body, html, raw_html,
            headers, date, received_at, is_read, size, has_html, attachment_count, remote_image_count, deleted_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
          String(e.id), username, e["from"] ?? e.sender ?? "", e.to_address ?? "", e.reply_to ?? "", e.message_id ?? "",
          e.subject ?? "", e.body ?? "", e.html ?? "", e.raw_html ?? "", e.headers ?? "{}", e.date ?? nowIso(),
          e.received_at ?? e.date ?? nowIso(), Number(e.is_read || 0), Number(e.size || 0), Number(e.has_html || 0),
          Number(e.attachment_count || 0), Number(e.remote_image_count || 0), e.deleted_at ?? null
        );
        imported++;
      }
      return { ok: true, imported };
    }

    return { ok: false, error: "Unknown op." };
  }

  fullRow(id) {
    const rows = this.sql.exec(`SELECT * FROM emails WHERE id = ?`, id).toArray();
    return rows.length ? rows[0] : null;
  }

  purgeTrash() {
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    this.sql.exec(`DELETE FROM emails WHERE deleted_at IS NOT NULL AND deleted_at < ?`, cutoff);
  }

  async alarm() {
    this.metaSet("last_alarm_at", nowIso());
    try {
      this.purgeTrash();
    } catch (e) {
      console.error("Trash purge error:", e);
    }
    await this.flushOutbox();
    const pending = this.sql.exec(`SELECT COUNT(*) AS n FROM outbox`).toArray();
    const hasPending = pending.length && Number(pending[0].n) > 0;
    if (hasPending || this.trashCount() > 0) {
      await this.state.storage.setAlarm(Date.now() + 5 * 60 * 1000);
    }
  }

  async flushOutbox() {
    this.metaSet("last_flush_at", nowIso());
    if (!this.env.TURSO_DATABASE_URL || !this.env.TURSO_AUTH_TOKEN) {
      this.metaSet("last_flush_error", "missing turso env");
      return;
    }
    const rows = this.sql.exec(`SELECT id, op, payload FROM outbox ORDER BY id ASC LIMIT 200`).toArray();
    if (!rows.length) return;
    const db = createTursoDb(this.env.TURSO_DATABASE_URL, this.env.TURSO_AUTH_TOKEN);
    const username = this.username();
    for (const r of rows) {
      try {
        const p = JSON.parse(r.payload || "{}");
        if (r.op === "upsert_email" && p.email) {
          const e = p.email;
          await db.prepare(`
            INSERT OR REPLACE INTO emails (
              id, username, "from", to_address, reply_to, message_id, subject, body, html, raw_html,
              headers, date, received_at, is_read, size, has_html, attachment_count, remote_image_count
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).bind(
            String(e.id), username, e["from"] ?? e.sender ?? "", e.to_address ?? "", e.reply_to ?? "", e.message_id ?? "",
            e.subject ?? "", e.body ?? "", e.html ?? "", e.raw_html ?? "", e.headers ?? "{}", e.date ?? nowIso(),
            e.received_at ?? e.date ?? nowIso(), Number(e.is_read || 0), Number(e.size || 0), Number(e.has_html || 0),
            Number(e.attachment_count || 0), Number(e.remote_image_count || 0)
          ).run();
        } else if (r.op === "delete_email") {
          await db.prepare(`DELETE FROM emails WHERE username = ? AND id = ?`).bind(username, String(p.id || "")).run();
        } else if (r.op === "delete_all_emails") {
          await db.prepare(`DELETE FROM emails WHERE username = ?`).bind(username).run();
        } else if (r.op === "mark_email") {
          await db.prepare(`UPDATE emails SET is_read = ? WHERE username = ? AND id = ?`).bind(p.isRead ? 1 : 0, username, String(p.id || "")).run();
        } else if (r.op === "mark_all") {
          await db.prepare(`UPDATE emails SET is_read = ? WHERE username = ?`).bind(p.isRead ? 1 : 0, username).run();
        } else if (r.op === "mailbox_meta") {
          await db.prepare(`
            UPDATE mailboxes
            SET last_seen_at = ?,
                message_count = (SELECT COUNT(*) FROM emails WHERE username = ?)
            WHERE username = ?
          `).bind(nowIso(), username, username).run();
        }
        this.sql.exec(`DELETE FROM outbox WHERE id = ?`, r.id);
        this.metaSet("last_flush_error", "");
      } catch (e) {
        this.metaSet("last_flush_error", String(e && e.message ? e.message : e).slice(0, 300));
        console.error("Outbox flush error:", e);
        break;
      }
    }
  }

  webSocketMessage(ws, message) {
    if (message === "ping") {
      try {
        ws.send("pong");
      } catch (_) {}
    }
  }

  webSocketClose(ws, code, reason, wasClean) {}

  webSocketError(ws, error) {}
}
