/**
 * MIME message parsing: headers, charsets, transfer encodings, multipart
 * boundaries and plain-text extraction. Pure functions grouped as static
 * methods; nothing here touches storage or the network.
 */

import { normalizeNewlines, decodeHtmlEntities } from "../utils/text.js";

export class MimeParser {
static splitHeaderBody(raw) {
  raw = normalizeNewlines(raw);
  const index = raw.indexOf("\n\n");

  if (index === -1) {
    return { headerText: "", bodyText: raw };
  }

  return {
    headerText: raw.slice(0, index),
    bodyText: raw.slice(index + 2)
  };
}

static parseHeaders(headerText) {
  const headers = {};
  const lines = normalizeNewlines(headerText).split("\n");
  let current = "";

  function save(line) {
    const i = line.indexOf(":");
    if (i > -1) {
      const key = line.slice(0, i).toLowerCase().trim();
      const value = MimeParser.decodeMimeWords(line.slice(i + 1).trim());
      headers[key] = value;
    }
  }

  for (const line of lines) {
    if (/^\s/.test(line) && current) {
      current += " " + line.trim();
    } else {
      if (current) save(current);
      current = line;
    }
  }

  if (current) save(current);
  return headers;
}

static normalizeCharset(charset) {
  const value = String(charset || "utf-8").toLowerCase().trim();
  if (value === "utf8") return "utf-8";
  if (value === "latin1") return "iso-8859-1";
  return value || "utf-8";
}

static decodeBytes(bytes, charset) {
  try {
    return new TextDecoder(MimeParser.normalizeCharset(charset), { fatal: false }).decode(bytes);
  } catch (_) {
    return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  }
}

static bytesFromBinary(binary) {
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

static decodeMimeWords(value) {
  return String(value || "").replace(/=\?([^?]+)\?([bqBQ])\?([^?]*)\?=/g, function (_, charset, encoding, text) {
    try {
      if (encoding.toUpperCase() === "B") {
        return MimeParser.decodeBytes(MimeParser.bytesFromBinary(atob(text.replace(/\s/g, ""))), charset);
      }

      const qp = text.replace(/_/g, " ").replace(/=([A-Fa-f0-9]{2})/g, function (__, hex) {
        return String.fromCharCode(parseInt(hex, 16));
      });

      return MimeParser.decodeBytes(MimeParser.bytesFromBinary(qp), charset);
    } catch (_) {
      return _;
    }
  });
}

static getBoundary(contentType) {
  const match = String(contentType || "").match(/boundary=(?:"([^"]+)"|([^;]+))/i);
  return match ? String(match[1] || match[2]).trim() : "";
}

static detectBoundary(raw) {
  const match = normalizeNewlines(raw).match(/^--([^\n\r-][^\n\r]*)/m);
  return match ? String(match[1]).replace(/--$/, "").trim() : "";
}

static normalizeContentId(value) {
  return String(value || "").trim().replace(/^</, "").replace(/>$/, "").trim();
}

static getCharset(contentType) {
  const match = String(contentType || "").match(/charset\s*=\s*"?([^";\s]+)"?/i);
  return match ? match[1] : "utf-8";
}

static decodeBase64Text(value, charset) {
  try {
    const clean = String(value || "").replace(/\s/g, "");
    if (!clean) return "";
    return MimeParser.decodeBytes(MimeParser.bytesFromBinary(atob(clean)), charset || "utf-8");
  } catch (_) {
    return value;
  }
}

static decodeQuotedPrintable(value, charset) {
  try {
    const fixed = String(value || "").replace(/=\n/g, "");
    const binary = fixed.replace(/=([A-Fa-f0-9]{2})/g, function (_, hex) {
      return String.fromCharCode(parseInt(hex, 16));
    });
    return MimeParser.decodeBytes(MimeParser.bytesFromBinary(binary), charset || "utf-8");
  } catch (_) {
    return value;
  }
}

static decodeTransferEncoding(body, encoding, charset) {
  const enc = String(encoding || "").toLowerCase().trim();
  if (enc === "base64") return MimeParser.decodeBase64Text(body, charset);
  if (enc === "quoted-printable") return MimeParser.decodeQuotedPrintable(body, charset);
  return body;
}

static htmlToText(html) {
  return decodeHtmlEntities(
    String(html || "")
      .replace(/<head[\s\S]*?<\/head>/gi, "")
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n\n")
      .replace(/<\/div>/gi, "\n")
      .replace(/<\/li>/gi, "\n")
      .replace(/<li[^>]*>/g, "• ")
      .replace(/<[^>]+>/g, "")
  );
}

static looksLikeMime(text) {
  text = normalizeNewlines(text);
  return /^--[^\n]+/m.test(text) || /Content-Type:\s*(text\/|multipart\/|image\/)/i.test(text);
}

static extractMimeContent(raw, parentContentType = "", parentEncoding = "") {
  raw = normalizeNewlines(raw);
  // Boundary guessing is only safe for multipart content: in single-part mail a body line starting with "--" (MSO comments, signature dashes) would be mistaken for a delimiter and shred the message.
  const boundary = MimeParser.getBoundary(parentContentType) || (parentContentType === "" || /multipart\//i.test(parentContentType) ? MimeParser.detectBoundary(raw) : "");

  const result = {
    plain: [],
    html: [],
    cidImages: {},
    attachmentCount: 0
  };

  if (!boundary) {
    if (/text\/html/i.test(parentContentType)) {
      result.html.push(MimeParser.decodeTransferEncoding(raw, parentEncoding, MimeParser.getCharset(parentContentType)));
    } else if (/text\/plain/i.test(parentContentType)) {
      result.plain.push(MimeParser.decodeTransferEncoding(raw, parentEncoding, MimeParser.getCharset(parentContentType)));
    } else {
      result.plain.push(MimeParser.htmlToText(MimeParser.decodeTransferEncoding(raw, parentEncoding, MimeParser.getCharset(parentContentType))));
    }
    return result;
  }

  const chunks = raw.split("--" + boundary);

  for (let chunk of chunks) {
    let part = chunk.trim();
    if (!part || part === "--") continue;
    if (part.endsWith("--")) part = part.slice(0, -2).trim();

    const separated = MimeParser.splitHeaderBody(part);
    const headers = MimeParser.parseHeaders(separated.headerText);
    const contentType = headers["content-type"] || "text/plain";
    const encoding = headers["content-transfer-encoding"] || "";
    const disposition = headers["content-disposition"] || "";
    const contentId = MimeParser.normalizeContentId(headers["content-id"] || "");

    if (/multipart\//i.test(contentType)) {
      const nested = MimeParser.extractMimeContent(separated.bodyText, contentType);
      result.plain.push.apply(result.plain, nested.plain);
      result.html.push.apply(result.html, nested.html);
      Object.assign(result.cidImages, nested.cidImages);
      result.attachmentCount += nested.attachmentCount || 0;
      continue;
    }

    if (/attachment/i.test(disposition) && !/inline/i.test(disposition)) {
      result.attachmentCount += 1;
      continue;
    }

    if (contentId && /image\//i.test(contentType)) {
      const mime = String(contentType).split(";")[0].trim();
      const cleanBase64 = String(separated.bodyText || "").replace(/\s/g, "");
      if (cleanBase64 && /base64/i.test(encoding)) {
        result.cidImages[contentId] = "data:" + mime + ";base64," + cleanBase64;
      }
      continue;
    }

    const decoded = MimeParser.decodeTransferEncoding(separated.bodyText, encoding, MimeParser.getCharset(contentType));
    if (/text\/plain/i.test(contentType)) result.plain.push(decoded);
    if (/text\/html/i.test(contentType)) result.html.push(decoded);
  }

  return result;
}
}
