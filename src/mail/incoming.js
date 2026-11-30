/**
 * Inbound mail pipeline for the Email Routing handler: read the raw
 * message, parse and sanitize its content, resolve the recipient mailbox,
 * store it, and forward a copy when forwarding is configured.
 */

import { Database } from "../db/database.js";
import { MimeParser } from "./mime.js";
import { EmailHtmlSanitizer } from "./sanitize.js";
import { cleanEmailText, normalizeNewlines, nowIso } from "../utils/text.js";
import { normalizeUsername, isValidUsername } from "../utils/validation.js";

export class IncomingMailProcessor {
  constructor(env, cfg, mailboxes) {
    this.env = env;
    this.cfg = cfg;
    this.mailboxes = mailboxes;
  }

async readRaw(message) {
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
  if (raw.length > this.cfg.maxRawChars) raw = raw.slice(0, this.cfg.maxRawChars);
  return raw;
}

async readContent(message) {
  const raw = await this.readRaw(message);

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

  const top = MimeParser.splitHeaderBody(raw);
  const topHeaders = MimeParser.parseHeaders(top.headerText);
  const contentType =
    this.header(message, "content-type") ||
    topHeaders["content-type"] ||
    "";

  const transferEncoding =
    this.header(message, "content-transfer-encoding") ||
    topHeaders["content-transfer-encoding"] ||
    "";

  // Single-part mail has no boundary: its body is top.bodyText, and raw would fold the transport headers back into the stored body.
  const candidate = top.bodyText || raw;
  const extracted = MimeParser.extractMimeContent(candidate, contentType, transferEncoding);

  let rawHtml = extracted.html.find(function (item) {
    return cleanEmailText(item);
  }) || "";

  if (rawHtml) rawHtml = EmailHtmlSanitizer.replaceCidImages(rawHtml, extracted.cidImages);

  let text = extracted.plain.find(function (item) {
    return cleanEmailText(item);
  }) || (rawHtml ? MimeParser.htmlToText(rawHtml) : "") || candidate;

  if (MimeParser.looksLikeMime(text)) {
    const second = MimeParser.extractMimeContent(text, "");
    text =
      second.plain.find(function (item) {
        return cleanEmailText(item);
      }) ||
      second.html.find(function (item) {
        return cleanEmailText(item);
      }) ||
      text;
  }

  text = cleanEmailText(text).slice(0, this.cfg.maxBodyChars) || "(Empty message)";
  rawHtml = String(rawHtml || "").slice(0, this.cfg.maxHtmlChars);

  return {
    text,
    rawHtml,
    safeHtml: rawHtml ? EmailHtmlSanitizer.injectEmailPreviewHelpers(rawHtml, { allowRemoteImages: false }).slice(0, this.cfg.maxHtmlChars + 20000) : "",
    headers: topHeaders,
    size: raw.length,
    attachmentCount: extracted.attachmentCount || 0,
    remoteImageCount: EmailHtmlSanitizer.countRemoteImages(rawHtml)
  };
}

header(message, name) {
  try {
    return message.headers?.get(name) || message.headers?.get(name.toLowerCase()) || message.headers?.get(name.toUpperCase()) || "";
  } catch (_) {
    return "";
  }
}

addresses(value) {
  const text = String(value || "");
  const matches = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi);
  return matches ? matches.map(function (item) { return item.toLowerCase(); }) : [];
}

findRecipient(message) {
  const candidates = [];

  if (message.to) candidates.push(String(message.to));
  candidates.push(this.header(message, "to"));
  candidates.push(this.header(message, "delivered-to"));
  candidates.push(this.header(message, "x-original-to"));

  const addresses = this.addresses(candidates.join(", "));
  const domain = this.cfg.domain.toLowerCase();

  for (const address of addresses) {
    const parts = address.split("@");
    if (parts.length === 2 && parts[1] === domain) {
      return normalizeUsername(parts[0]);
    }
  }

  if (addresses[0]) return normalizeUsername(addresses[0].split("@")[0]);
  return normalizeUsername(String(message.to || "").split("@")[0]);
}

async process(message) {
  await Database.ensure(this.env);

  const username = this.findRecipient(message);

  if (!username || !isValidUsername(username)) {
    console.error("Invalid recipient username:", username);
    return;
  }

  let mailbox = await this.mailboxes.get(username);

  if (!mailbox) {
    const createdAt = nowIso();
    await this.env.DB.prepare(`
      INSERT OR REPLACE INTO mailboxes (username, token_hash, created_at, expires_at, last_seen_at, label, message_count)
      VALUES (?, ?, ?, ?, ?, '', 0)
    `).bind(username, "", createdAt, "", createdAt).run();
    mailbox = await this.mailboxes.get(username);
  }

  const from = MimeParser.decodeMimeWords(this.header(message, "from") || message.from || "(Unknown Sender)");
  const to = MimeParser.decodeMimeWords(this.header(message, "to") || message.to || username + "@" + this.cfg.domain);
  const replyTo = MimeParser.decodeMimeWords(this.header(message, "reply-to") || "");
  const messageId = this.header(message, "message-id") || "";
  const subject = MimeParser.decodeMimeWords(this.header(message, "subject") || message.subject || "(No Subject)");
  const content = await this.readContent(message);
  const receivedAt = nowIso();

  await this.env.DB.prepare(`
    INSERT INTO emails (
      id, username, "from", to_address, reply_to, message_id, subject, body, html, raw_html,
      headers, date, received_at, is_read, size, has_html, attachment_count, remote_image_count
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
  `).bind(
    crypto.randomUUID(),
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
  ).run();

  await this.mailboxes.prune(username);

  if (this.cfg.forwardEnabled && this.cfg.forwardTo) {
    try {
      await message.forward(this.cfg.forwardTo);
    } catch (e) {
      console.error("Forward error:", e);
    }
  }
}

}
