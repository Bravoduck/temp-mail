/**
 * Message operations behind the JSON API: listing with search and filters,
 * reading, state changes and deletion, single and bulk.
 */

import { HttpError } from "../errors.js";
import { clamp, toInt } from "../config.js";
import { likePattern, safeJsonParse } from "../utils/text.js";
import { json, readJson } from "../http/responses.js";
import { EmailHtmlSanitizer } from "../mail/sanitize.js";

export class MessageService {
  constructor(env, cfg, mailboxes) {
    this.env = env;
    this.cfg = cfg;
    this.mailboxes = mailboxes;
  }

async list(request) {
  const url = new URL(request.url);
  const username = url.searchParams.get("username") || "";
  const auth = await this.mailboxes.require(request, username);

  const limit = clamp(toInt(url.searchParams.get("limit"), 80), 1, Math.min(100, this.cfg.maxEmailsPerInbox));
  const offset = clamp(toInt(url.searchParams.get("offset"), 0), 0, 5000);
  const filter = String(url.searchParams.get("filter") || "all").toLowerCase();
  const sort = String(url.searchParams.get("sort") || "desc").toLowerCase() === "asc" ? "ASC" : "DESC";
  const search = String(url.searchParams.get("q") || "").trim().slice(0, 120);

  const where = ["username = ?"];
  const params = [auth.username];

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

  const { results } = await this.env.DB.prepare(sql).bind(...params, limit, offset).all();
  const stats = await this.mailboxes.stats(auth.username);

  return json({
    ok: true,
    username: auth.username,
    email: auth.username + "@" + this.cfg.domain,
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

async get(request) {
  const url = new URL(request.url);
  const username = url.searchParams.get("username") || "";
  const id = String(url.searchParams.get("id") || "").trim();
  const allowRemoteImages = url.searchParams.get("remote") === "1";

  if (!id) throw new HttpError(400, "missing_id", "Email ID is required.");

  const auth = await this.mailboxes.require(request, username);
  const row = await this.env.DB.prepare(`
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
    WHERE username = ? AND id = ?
  `).bind(auth.username, id).first();

  if (!row) throw new HttpError(404, "email_not_found", "Email was not found.");

  await this.env.DB.prepare(`
    UPDATE emails
    SET is_read = 1
    WHERE username = ? AND id = ?
  `).bind(auth.username, id).run();

  const rawHtml = row.raw_html || row.html || "";
  const html = rawHtml ? EmailHtmlSanitizer.injectEmailPreviewHelpers(rawHtml, { allowRemoteImages }) : "";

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

async patch(request) {
  const body = await readJson(request);
  const username = body.username || new URL(request.url).searchParams.get("username") || "";
  const id = String(body.id || new URL(request.url).searchParams.get("id") || "").trim();
  const auth = await this.mailboxes.require(request, username);

  if (!id) throw new HttpError(400, "missing_id", "Email ID is required.");

  const isRead = body.isRead === false ? 0 : 1;
  const result = await this.env.DB.prepare(`
    UPDATE emails
    SET is_read = ?
    WHERE username = ? AND id = ?
  `).bind(isRead, auth.username, id).run();

  return json({ ok: true, updated: result.meta?.changes || 0 });
}

async remove(request) {
  const url = new URL(request.url);
  const username = url.searchParams.get("username") || "";
  const id = String(url.searchParams.get("id") || "").trim();
  const auth = await this.mailboxes.require(request, username);

  if (!id) throw new HttpError(400, "missing_id", "Email ID is required.");

  const result = await this.env.DB.prepare(`
    DELETE FROM emails
    WHERE username = ? AND id = ?
  `).bind(auth.username, id).run();

  await this.env.DB.prepare(`
    UPDATE mailboxes
    SET message_count = (SELECT COUNT(*) FROM emails WHERE username = ?)
    WHERE username = ?
  `).bind(auth.username, auth.username).run();

  return json({ ok: true, deleted: result.meta?.changes || 0 });
}

async removeAll(request) {
  const url = new URL(request.url);
  let username = url.searchParams.get("username") || "";

  if (!username && request.method !== "GET") {
    try {
      const body = await readJson(request);
      username = body.username || body.email || "";
    } catch (_) {}
  }

  const auth = await this.mailboxes.require(request, username);

  const beforeRow = await this.env.DB.prepare(`
    SELECT COUNT(*) AS total
    FROM emails
    WHERE username = ?
  `).bind(auth.username).first();

  const before = Number(beforeRow?.total || 0);

  await this.env.DB.prepare(`
    DELETE FROM emails
    WHERE username = ?
  `).bind(auth.username).run();

  const afterRow = await this.env.DB.prepare(`
    SELECT COUNT(*) AS total
    FROM emails
    WHERE username = ?
  `).bind(auth.username).first();

  const remaining = Number(afterRow?.total || 0);

  await this.env.DB.prepare(`
    UPDATE mailboxes
    SET message_count = ?
    WHERE username = ?
  `).bind(remaining, auth.username).run();

  return json({
    ok: true,
    username: auth.username,
    deleted: Math.max(0, before - remaining),
    before,
    remaining
  });
}

async markAllRead(request) {
  const body = await readJson(request);
  const username = body.username || new URL(request.url).searchParams.get("username") || "";
  const auth = await this.mailboxes.require(request, username);

  const result = await this.env.DB.prepare(`
    UPDATE emails
    SET is_read = 1
    WHERE username = ?
  `).bind(auth.username).run();

  return json({ ok: true, updated: result.meta?.changes || 0 });
}

async bulkMark(request) {
  const body = await readJson(request);
  const username = body.username || new URL(request.url).searchParams.get("username") || "";
  const ids = Array.isArray(body.ids) ? body.ids.map((x) => String(x)).filter(Boolean).slice(0, 100) : [];
  const auth = await this.mailboxes.require(request, username);

  if (!ids.length) throw new HttpError(400, "missing_ids", "Email IDs are required.");

  const isRead = body.isRead === false ? 0 : 1;
  const placeholders = ids.map(() => "?").join(",");
  const result = await this.env.DB.prepare(
    `UPDATE emails
     SET is_read = ?
     WHERE username = ? AND id IN (${placeholders})`
  ).bind(isRead, auth.username, ...ids).run();

  return json({ ok: true, updated: result.meta?.changes || 0 });
}

async bulkDelete(request) {
  const body = await readJson(request);
  const username = body.username || new URL(request.url).searchParams.get("username") || "";
  const ids = Array.isArray(body.ids) ? body.ids.map((x) => String(x)).filter(Boolean).slice(0, 100) : [];
  const auth = await this.mailboxes.require(request, username);

  if (!ids.length) throw new HttpError(400, "missing_ids", "Email IDs are required.");

  const placeholders = ids.map(() => "?").join(",");
  const result = await this.env.DB.prepare(
    `DELETE FROM emails
     WHERE username = ? AND id IN (${placeholders})`
  ).bind(auth.username, ...ids).run();

  await this.env.DB.prepare(
    `UPDATE mailboxes
     SET message_count = (SELECT COUNT(*) FROM emails WHERE username = ?)
     WHERE username = ?`
  ).bind(auth.username, auth.username).run();

  return json({ ok: true, deleted: result.meta?.changes || 0 });
}

}
