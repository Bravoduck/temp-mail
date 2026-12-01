import { HttpError } from "../errors.js";
import { json, readJson } from "../http/responses.js";
import { clamp, toInt } from "../config.js";
import { nowIso, likePattern, safeJsonParse } from "../utils/common.js";
import { validateUsername } from "../utils/validation.js";
import { dbBatch } from "../db/turso.js";
import { EmailHtmlSanitizer } from "../mail/sanitize.js";
import { statsFromRow } from "../db/database.js";

export class MessageService {
  constructor(db, mailboxes, access, audit) {
    this.db = db;
    this.mailboxes = mailboxes;
    this.access = access;
    this.audit = audit;
    this.sanitizer = new EmailHtmlSanitizer();
  }

async handleListEmails(request, env, cfg) {
  const url = new URL(request.url);
  const username = url.searchParams.get("username") || "";
  const cleanUsername = validateUsername(username, cfg);
  const mailboxRow = await this.db.getMailbox(env, cleanUsername);
  if (!mailboxRow || (await this.mailboxes.mailboxExpiredEmpty(env, cfg, mailboxRow))) {
    if (mailboxRow) await this.mailboxes.wipeMailbox(env, cleanUsername);
    return json({
      ok: true,
      username: cleanUsername,
      email: cleanUsername + "@" + cfg.domain,
      expiresAt: null,
      noExpiry: true,
      count: 0,
      stats: { total: 0, unread: 0, html: 0, attachments: 0 },
      emails: []
    });
  }
  const limit = clamp(toInt(url.searchParams.get("limit"), 80), 1, Math.min(100, cfg.maxEmailsPerInbox));
  const offset = clamp(toInt(url.searchParams.get("offset"), 0), 0, 5000);
  const filter = String(url.searchParams.get("filter") || "all").toLowerCase();
  const sort = String(url.searchParams.get("sort") || "desc").toLowerCase() === "asc" ? "ASC" : "DESC";
  const search = String(url.searchParams.get("q") || "").trim().slice(0, 120);

  const where = ["username = ?", "deleted_at IS NULL"];
  const params = [cleanUsername];

  if (filter === "unread") where.push("is_read = 0");
  if (filter === "read") where.push("is_read = 1");
  if (filter === "html") where.push("has_html = 1");
  if (filter === "text") where.push("has_html = 0");

  if (search) {
    const pattern = likePattern(search);
    where.push(`(
      LOWER(COALESCE(subject, '')) LIKE ? ESCAPE '\\'
      OR LOWER(COALESCE("from", '')) LIKE ? ESCAPE '\\'
      OR LOWER(COALESCE(body, '')) LIKE ? ESCAPE '\\'
    )`);
    params.push(pattern, pattern, pattern);
  }

  const sql = `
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
  `;

  let results = [];
  let stats = null;
  if ((await this.mailboxes.resolveEngine(env, cleanUsername)) === "do") {
    const data = await this.mailboxes.callDo(env, cleanUsername, "list", { limit, offset, filter, sort, q: search });
    results = data.emails || [];
    stats = data.stats || { total: 0, unread: 0, html: 0, attachments: 0 };
  } else {
    const batch = await dbBatch(env, [
      { stmt: this.db.mailboxSelectStmt(env, cleanUsername), kind: "rows" },
      { stmt: this.db.mailboxTouchStmt(env, cleanUsername), kind: "run" },
      { stmt: env.DB.prepare(sql).bind(...params, limit, offset), kind: "rows" },
      { stmt: this.db.mailboxStatsStmt(env, cleanUsername), kind: "rows" },
      { stmt: env.DB.prepare(`
    DELETE FROM emails
    WHERE username = ? AND deleted_at IS NOT NULL AND deleted_at < ?
  `).bind(cleanUsername, nowIso()), kind: "run" }
    ]);
    results = batch[2].results;
    stats = statsFromRow(batch[3].results[0]);
  }

  return json({
    ok: true,
    username: cleanUsername,
    email: cleanUsername + "@" + cfg.domain,
    expiresAt: null,
    noExpiry: true,
    count: results.length,
    stats,
    emails: results.map(function (row) {
      return {
        id: row.id,
        username: row.username,
        from: row.sender || "(Unknown sender)",
        to: row.to_address || "",
        subject: row.subject || "(No subject)",
        snippet: row.snippet || "",
        date: row.received_at,
        isRead: Number(row.is_read || 0) === 1,
        hasHtml: Number(row.has_html || 0) === 1,
        size: Number(row.size || 0),
        attachmentCount: Number(row.attachment_count || 0),
        remoteImageCount: Number(row.remote_image_count || 0)
      };
    })
  });
}

async handleGetEmail(request, env, cfg) {
  const url = new URL(request.url);
  const username = url.searchParams.get("username") || "";
  const id = String(url.searchParams.get("id") || "").trim();
  const allowRemoteImages = url.searchParams.get("remote") === "1";

  if (!id) throw new HttpError(400, "missing_id", "Email ID is required.");

  const cleanUsername = validateUsername(username, cfg);
  let row = null;
  if ((await this.mailboxes.resolveEngine(env, cleanUsername)) === "do") {
    const data = await this.mailboxes.callDo(env, cleanUsername, "get", { id });
    row = data.row || null;
  } else {
  const emailStmt = env.DB.prepare(`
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
    WHERE username = ? AND id = ? AND deleted_at IS NULL
  `).bind(cleanUsername, id);

  const batch = await dbBatch(env, [
    { stmt: this.db.mailboxSelectStmt(env, cleanUsername), kind: "rows" },
    { stmt: this.db.mailboxTouchStmt(env, cleanUsername), kind: "run" },
    { stmt: emailStmt, kind: "rows" },
    { stmt: env.DB.prepare(`
    UPDATE emails
    SET is_read = 1
    WHERE username = ? AND id = ? AND deleted_at IS NULL
  `).bind(cleanUsername, id), kind: "run" }
  ]);
  if (!batch[0].results[0]) await this.db.findMailboxRow(env, cleanUsername);
  row = batch[2].results[0] || null;
  }

  if (!row) throw new HttpError(404, "email_not_found", "Email was not found.");

  const rawHtml = row.raw_html || row.html || "";
  const html = rawHtml ? this.sanitizer.rewriteRemoteImagesViaProxy(this.sanitizer.injectEmailPreviewHelpers(rawHtml, { allowRemoteImages })) : "";

  return json({
    ok: true,
    email: {
      id: row.id,
      username: row.username,
      from: row.sender || "(Unknown sender)",
      to: row.to_address || "",
      replyTo: row.reply_to || "",
      messageId: row.message_id || "",
      subject: row.subject || "(No subject)",
      body: row.body || "(Empty message)",
      html,
      date: row.received_at,
      isRead: true,
      hasHtml: Number(row.has_html || 0) === 1,
      size: Number(row.size || 0),
      attachmentCount: Number(row.attachment_count || 0),
      remoteImageCount: Number(row.remote_image_count || 0),
      remoteImagesAllowed: allowRemoteImages,
      headers: safeJsonParse(row.headers, {})
    }
  });
}

async handlePatchEmail(request, env, cfg) {
  const body = await readJson(request);
  const username = body.username || new URL(request.url).searchParams.get("username") || "";
  const id = String(body.id || new URL(request.url).searchParams.get("id") || "").trim();
  const cleanUsername = validateUsername(username, cfg);

  if (!id) throw new HttpError(400, "missing_id", "Email ID is required.");

  const isRead = body.isRead === false ? 0 : 1;
  if ((await this.mailboxes.resolveEngine(env, cleanUsername)) === "do") {
    const data = await this.mailboxes.callDo(env, cleanUsername, "markOne", { id, isRead: isRead === 1 });
    return json({ ok: true, updated: data.updated || 0 });
  }
  const patchStmt = env.DB.prepare(`
    UPDATE emails
    SET is_read = ?
    WHERE username = ? AND id = ? AND deleted_at IS NULL
  `).bind(isRead, cleanUsername, id);

  const batch = await dbBatch(env, [
    { stmt: this.db.mailboxSelectStmt(env, cleanUsername), kind: "rows" },
    { stmt: this.db.mailboxSeenStmt(env, cleanUsername), kind: "run" },
    { stmt: patchStmt, kind: "run" }
  ]);
  if (!batch[0].results[0]) await this.db.findMailboxRow(env, cleanUsername);
  const result = { meta: batch[2].meta };

  return json({ ok: true, updated: result.meta?.changes || 0 });
}

async handleDeleteEmail(request, env, cfg) {
  const url = new URL(request.url);
  const username = url.searchParams.get("username") || "";
  const id = String(url.searchParams.get("id") || "").trim();
  const cleanUsername = validateUsername(username, cfg);

  if (!id) throw new HttpError(400, "missing_id", "Email ID is required.");

  await this.access.accessGate(env, request);

  if ((await this.mailboxes.resolveEngine(env, cleanUsername)) === "do") {
    const data = await this.mailboxes.callDo(env, cleanUsername, "deleteOne", { id, gateOk: true, ipHash: await this.audit.ipHashOf(request) });
    return json({ ok: true, deleted: data.deleted || 0 });
  }

  const deleteStmt = env.DB.prepare(`
    DELETE FROM emails
    WHERE username = ? AND id = ?
  `).bind(cleanUsername, id);

  const batch = await dbBatch(env, [
    { stmt: this.db.mailboxSelectStmt(env, cleanUsername), kind: "rows" },
    { stmt: this.db.mailboxSeenStmt(env, cleanUsername), kind: "run" },
    { stmt: deleteStmt, kind: "run" },
    { stmt: this.db.mailboxRecountStmt(env, cleanUsername), kind: "run" }
  ]);
  if (!batch[0].results[0]) await this.db.findMailboxRow(env, cleanUsername);
  const deleted = batch[2].meta?.changes || 0;
  if (deleted) await this.audit.auditTurso(env, cleanUsername, "delete_one", request, id);

  return json({ ok: true, deleted });
}

async handleDeleteAllEmails(request, env, cfg) {
  const url = new URL(request.url);
  let username = url.searchParams.get("username") || "";

  if (!username && request.method !== "GET") {
    try {
      const body = await readJson(request);
      username = body.username || body.email || "";
    } catch (_) {}
  }

  const cleanUsername = validateUsername(username, cfg);

  await this.access.accessGate(env, request);

  if ((await this.mailboxes.resolveEngine(env, cleanUsername)) === "do") {
    const data = await this.mailboxes.callDo(env, cleanUsername, "deleteAll", { gateOk: true, ipHash: await this.audit.ipHashOf(request) });
    return json({
      ok: true,
      username: cleanUsername,
      deleted: data.deleted || 0,
      before: data.before || 0,
      remaining: data.remaining || 0
    });
  }

  const batch = await dbBatch(env, [
    { stmt: this.db.mailboxSelectStmt(env, cleanUsername), kind: "rows" },
    { stmt: this.db.mailboxSeenStmt(env, cleanUsername), kind: "run" },
    { stmt: env.DB.prepare(`
    SELECT COUNT(*) AS total
    FROM emails
    WHERE username = ? AND deleted_at IS NULL
  `).bind(cleanUsername), kind: "rows" },
    { stmt: env.DB.prepare(`
    DELETE FROM emails
    WHERE username = ?
  `).bind(cleanUsername), kind: "run" },
    { stmt: env.DB.prepare(`
    SELECT COUNT(*) AS total
    FROM emails
    WHERE username = ? AND deleted_at IS NULL
  `).bind(cleanUsername), kind: "rows" },
    { stmt: this.db.mailboxRecountStmt(env, cleanUsername), kind: "run" }
  ]);
  if (!batch[0].results[0]) await this.db.findMailboxRow(env, cleanUsername);
  const before = Number(batch[2].results[0]?.total || 0);
  const remaining = Number(batch[4].results[0]?.total || 0);
  const deleted = Math.max(0, before - remaining);
  if (deleted) await this.audit.auditTurso(env, cleanUsername, "delete_all", request, "before=" + before);

  return json({
    ok: true,
    username: cleanUsername,
    deleted,
    before,
    remaining
  });
}

async handleMarkAllRead(request, env, cfg) {
  const body = await readJson(request);
  const username = body.username || new URL(request.url).searchParams.get("username") || "";
  const cleanUsername = validateUsername(username, cfg);

  if ((await this.mailboxes.resolveEngine(env, cleanUsername)) === "do") {
    const data = await this.mailboxes.callDo(env, cleanUsername, "markAll", { isRead: true });
    return json({ ok: true, updated: data.updated || 0 });
  }

  const markStmt = env.DB.prepare(`
    UPDATE emails
    SET is_read = 1
    WHERE username = ? AND deleted_at IS NULL
  `).bind(cleanUsername);

  const batch = await dbBatch(env, [
    { stmt: this.db.mailboxSelectStmt(env, cleanUsername), kind: "rows" },
    { stmt: this.db.mailboxTouchStmt(env, cleanUsername), kind: "run" },
    { stmt: markStmt, kind: "run" }
  ]);
  if (!batch[0].results[0]) await this.db.findMailboxRow(env, cleanUsername);
  const result = { meta: batch[2].meta };

  return json({ ok: true, updated: result.meta?.changes || 0 });
}

async handleBulkMark(request, env, cfg) {
  const body = await readJson(request);
  const username = body.username || new URL(request.url).searchParams.get("username") || "";
  const ids = Array.isArray(body.ids) ? body.ids.map((x) => String(x)).filter(Boolean).slice(0, 100) : [];
  const cleanUsername = validateUsername(username, cfg);

  if (!ids.length) throw new HttpError(400, "missing_ids", "Email IDs are required.");

  if ((await this.mailboxes.resolveEngine(env, cleanUsername)) === "do") {
    const data = await this.mailboxes.callDo(env, cleanUsername, "markMany", { ids, isRead: isRead === 1 });
    return json({ ok: true, updated: data.updated || 0 });
  }

  const isRead = body.isRead === false ? 0 : 1;
  const placeholders = ids.map(() => "?").join(",");
  const markStmt = env.DB.prepare(
    `UPDATE emails
     SET is_read = ?
     WHERE username = ? AND id IN (${placeholders}) AND deleted_at IS NULL`
  ).bind(isRead, cleanUsername, ...ids);

  const batch = await dbBatch(env, [
    { stmt: this.db.mailboxSelectStmt(env, cleanUsername), kind: "rows" },
    { stmt: this.db.mailboxTouchStmt(env, cleanUsername), kind: "run" },
    { stmt: markStmt, kind: "run" }
  ]);
  if (!batch[0].results[0]) await this.db.findMailboxRow(env, cleanUsername);
  const result = { meta: batch[2].meta };

  return json({ ok: true, updated: result.meta?.changes || 0 });
}

async handleBulkDelete(request, env, cfg) {
  const body = await readJson(request);
  const username = body.username || new URL(request.url).searchParams.get("username") || "";
  const ids = Array.isArray(body.ids) ? body.ids.map((x) => String(x)).filter(Boolean).slice(0, 100) : [];
  const cleanUsername = validateUsername(username, cfg);

  if (!ids.length) throw new HttpError(400, "missing_ids", "Email IDs are required.");

  await this.access.accessGate(env, request);

  if ((await this.mailboxes.resolveEngine(env, cleanUsername)) === "do") {
    const data = await this.mailboxes.callDo(env, cleanUsername, "deleteMany", { ids, gateOk: true, ipHash: await this.audit.ipHashOf(request) });
    return json({ ok: true, deleted: data.deleted || 0 });
  }

  const placeholders = ids.map(() => "?").join(",");
  const deleteStmt = env.DB.prepare(
    `DELETE FROM emails
     WHERE username = ? AND id IN (${placeholders})`
  ).bind(cleanUsername, ...ids);

  const batch = await dbBatch(env, [
    { stmt: this.db.mailboxSelectStmt(env, cleanUsername), kind: "rows" },
    { stmt: this.db.mailboxSeenStmt(env, cleanUsername), kind: "run" },
    { stmt: deleteStmt, kind: "run" },
    { stmt: this.db.mailboxRecountStmt(env, cleanUsername), kind: "run" }
  ]);
  if (!batch[0].results[0]) await this.db.findMailboxRow(env, cleanUsername);
  const deleted = batch[2].meta?.changes || 0;
  if (deleted) await this.audit.auditTurso(env, cleanUsername, "delete_many", request, ids.join(","));

  return json({ ok: true, deleted });
}
}
