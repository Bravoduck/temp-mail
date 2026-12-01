import { nowIso, cleanEmailText, normalizeNewlines } from "../utils/common.js";
import { normalizeUsername, isValidUsername } from "../utils/validation.js";
import { dbBatch } from "../db/turso.js";
import { MimeParser } from "./mime.js";
import { EmailHtmlSanitizer } from "./sanitize.js";

export class IncomingMailProcessor {
  constructor(db, mailboxes, cache) {
    this.db = db;
    this.mailboxes = mailboxes;
    this.cache = cache;
    this.mime = new MimeParser();
    this.sanitizer = new EmailHtmlSanitizer();
  }

getMessageHeader(message, name) {
  try {
    return message.headers?.get(name) || message.headers?.get(name.toLowerCase()) || message.headers?.get(name.toUpperCase()) || "";
  } catch (_) {
    return "";
  }
}

extractEmailAddresses(value) {
  const text = String(value || "");
  const matches = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi);
  return matches ? matches.map(function (item) { return item.toLowerCase(); }) : [];
}

findRecipientUsername(message, cfg) {
  const candidates = [];

  if (message.to) candidates.push(String(message.to));
  candidates.push(this.getMessageHeader(message, "to"));
  candidates.push(this.getMessageHeader(message, "delivered-to"));
  candidates.push(this.getMessageHeader(message, "x-original-to"));

  const addresses = this.extractEmailAddresses(candidates.join(", "));
  const domain = cfg.domain.toLowerCase();

  for (const address of addresses) {
    const parts = address.split("@");
    if (parts.length === 2 && parts[1] === domain) {
      return normalizeUsername(parts[0]);
    }
  }

  if (addresses[0]) return normalizeUsername(addresses[0].split("@")[0]);
  return normalizeUsername(String(message.to || "").split("@")[0]);
}

async readRawEmail(message, cfg) {
  let raw = "";

  try {
    if (message.raw) raw = await new Response(message.raw).text();
  } catch (_) {}

  if (!raw) {
    try {
      if (typeof message.text === "function") raw = await message.text();
    } catch (_) {}
  }

  raw = normalizeNewlines(raw || "");
  if (raw.length > cfg.maxRawChars) raw = raw.slice(0, cfg.maxRawChars);
  return raw;
}

async readEmailContent(message, cfg) {
  const raw = await this.readRawEmail(message, cfg);

  if (!raw) {
    return {
      text: "(Empty message)",
      rawHtml: "",
      safeHtml: "",
      headers: {},
      size: 0,
      attachmentCount: 0,
      remoteImageCount: 0
    };
  }

  const top = this.mime.splitHeaderBody(raw);
  const topHeaders = this.mime.parseHeaders(top.headerText);
  const contentType =
    this.getMessageHeader(message, "content-type") ||
    topHeaders["content-type"] ||
    "";

  const transferEncoding =
    this.getMessageHeader(message, "content-transfer-encoding") ||
    topHeaders["content-transfer-encoding"] ||
    "";

  // Single-part mail has no boundary: its body is top.bodyText, and raw would fold the transport headers back into the stored body.
  const candidate = top.bodyText || raw;
  const extracted = this.mime.extractMimeContent(candidate, contentType, transferEncoding);

  let rawHtml = extracted.html.find(function (item) {
    return cleanEmailText(item);
  }) || "";

  if (rawHtml) rawHtml = this.sanitizer.replaceCidImages(rawHtml, extracted.cidImages);

  let text = extracted.plain.find(function (item) {
    return cleanEmailText(item);
  }) || (rawHtml ? this.mime.htmlToText(rawHtml) : "") || candidate;

  if (this.mime.looksLikeMime(text)) {
    const second = this.mime.extractMimeContent(text, "");
    text =
      second.plain.find(function (item) {
        return cleanEmailText(item);
      }) ||
      second.html.find(function (item) {
        return cleanEmailText(item);
      }) ||
      text;
  }

  text = cleanEmailText(text).slice(0, cfg.maxBodyChars) || "(Empty message)";
  rawHtml = String(rawHtml || "").slice(0, cfg.maxHtmlChars);

  return {
    text,
    rawHtml,
    safeHtml: rawHtml ? this.sanitizer.injectEmailPreviewHelpers(rawHtml, { allowRemoteImages: false }).slice(0, cfg.maxHtmlChars + 20000) : "",
    headers: topHeaders,
    size: raw.length,
    attachmentCount: extracted.attachmentCount || 0,
    remoteImageCount: this.sanitizer.countRemoteImages(rawHtml)
  };
}

async handleIncomingEmail(message, env, cfg) {
  await this.db.ensureDatabase(env);

  const username = this.findRecipientUsername(message, cfg);

  if (!username || !isValidUsername(username)) {
    console.error("Invalid recipient username:", username);
    return;
  }

  const mailbox = await this.db.getMailbox(env, username);

  if (!mailbox) {
    const createdAt = nowIso();
    await env.DB.prepare(`
      INSERT OR REPLACE INTO mailboxes (username, token_hash, created_at, expires_at, last_seen_at, label, message_count)
      VALUES (?, ?, ?, ?, ?, '', 0)
    `).bind(username, "", createdAt, "", createdAt).run();
  }

  const from = this.mime.decodeMimeWords(this.getMessageHeader(message, "from") || message.from || "(Unknown Sender)");
  const to = this.mime.decodeMimeWords(this.getMessageHeader(message, "to") || message.to || username + "@" + cfg.domain);
  const replyTo = this.mime.decodeMimeWords(this.getMessageHeader(message, "reply-to") || "");
  const messageId = this.getMessageHeader(message, "message-id") || "";
  const subject = this.mime.decodeMimeWords(this.getMessageHeader(message, "subject") || message.subject || "(No Subject)");
  const content = await this.readEmailContent(message, cfg);
  const receivedAt = nowIso();

  const emailId = crypto.randomUUID();
  const insertStmt = env.DB.prepare(`
    INSERT INTO emails (
      id, username, "from", to_address, reply_to, message_id, subject, body, html, raw_html,
      headers, date, received_at, is_read, size, has_html, attachment_count, remote_image_count
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
  `).bind(
    emailId,
    username,
    String(from).slice(0, 1000),
    String(to).slice(0, 1000),
    String(replyTo).slice(0, 1000),
    String(messageId).slice(0, 500),
    String(subject).slice(0, 1000),
    content.text,
    content.safeHtml,
    content.rawHtml,
    JSON.stringify(content.headers).slice(0, 60000),
    receivedAt,
    receivedAt,
    content.size,
    content.rawHtml ? 1 : 0,
    content.attachmentCount,
    content.remoteImageCount
  );

  if (mailbox && mailbox.engine === "do" && env.MAILBOX) {
    await this.mailboxes.callDo(env, username, "insert", {
      email: {
        id: emailId,
        from: String(from).slice(0, 1000),
        to: String(to).slice(0, 1000),
        replyTo: String(replyTo).slice(0, 1000),
        messageId: String(messageId).slice(0, 500),
        subject: String(subject).slice(0, 1000),
        body: content.text,
        html: content.safeHtml,
        rawHtml: content.rawHtml,
        headers: JSON.stringify(content.headers).slice(0, 60000),
        date: receivedAt,
        receivedAt,
        size: content.size,
        hasHtml: content.rawHtml ? 1 : 0,
        attachmentCount: content.attachmentCount,
        remoteImageCount: content.remoteImageCount
      },
      maxEmails: cfg.maxEmailsPerInbox
    });
  } else {
    await dbBatch(env, [
      { stmt: insertStmt, kind: "run" },
      { stmt: env.DB.prepare(`
      DELETE FROM emails
      WHERE username = ?
        AND id NOT IN (
          SELECT id
          FROM emails
          WHERE username = ?
          ORDER BY COALESCE(received_at, date) DESC
          LIMIT ?
        )
    `).bind(username, username, cfg.maxEmailsPerInbox), kind: "run" },
      { stmt: this.db.mailboxRecountStmt(env, username), kind: "run" }
    ]);
  }

  await this.cache.bumpListCache(username);

  if (cfg.forwardEnabled && cfg.forwardTo) {
    try {
      await message.forward(cfg.forwardTo);
    } catch (e) {
      console.error("Forward error:", e);
    }
  }
}
}
