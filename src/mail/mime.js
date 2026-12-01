import { normalizeNewlines } from "../utils/common.js";

export class MimeParser {
splitHeaderBody(raw) {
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

parseHeaders(headerText) {
  const headers = {};
  const lines = normalizeNewlines(headerText).split("\n");
  let current = "";

  const save = (line) => {
    const i = line.indexOf(":");
    if (i > -1) {
      const key = line.slice(0, i).toLowerCase().trim();
      const value = this.decodeMimeWords(line.slice(i + 1).trim());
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

normalizeCharset(charset) {
  const value = String(charset || "utf-8").toLowerCase().trim();
  if (value === "utf8") return "utf-8";
  if (value === "latin1") return "iso-8859-1";
  return value || "utf-8";
}

decodeBytes(bytes, charset) {
  try {
    return new TextDecoder(this.normalizeCharset(charset), { fatal: false }).decode(bytes);
  } catch (_) {
    return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  }
}

bytesFromBinary(binary) {
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

decodeMimeWords(value) {
  return String(value || "").replace(/=\?([^?]+)\?([bqBQ])\?([^?]*)\?=/g, (_, charset, encoding, text) => {
    try {
      if (encoding.toUpperCase() === "B") {
        return this.decodeBytes(this.bytesFromBinary(atob(text.replace(/\s/g, ""))), charset);
      }

      const qp = text.replace(/_/g, " ").replace(/=([A-Fa-f0-9]{2})/g, function (__, hex) {
        return String.fromCharCode(parseInt(hex, 16));
      });

      return this.decodeBytes(this.bytesFromBinary(qp), charset);
    } catch (_) {
      return _;
    }
  });
}

getBoundary(contentType) {
  const match = String(contentType || "").match(/boundary=(?:"([^"]+)"|([^;]+))/i);
  return match ? String(match[1] || match[2]).trim() : "";
}

detectBoundary(raw) {
  const match = normalizeNewlines(raw).match(/^--([^\n\r-][^\n\r]*)/m);
  return match ? String(match[1]).replace(/--$/, "").trim() : "";
}

normalizeContentId(value) {
  return String(value || "").trim().replace(/^</, "").replace(/>$/, "").trim();
}

getCharset(contentType) {
  const match = String(contentType || "").match(/charset\s*=\s*"?([^";\s]+)"?/i);
  return match ? match[1] : "utf-8";
}

decodeBase64Text(value, charset) {
  try {
    const clean = String(value || "").replace(/\s/g, "");
    if (!clean) return "";
    return this.decodeBytes(this.bytesFromBinary(atob(clean)), charset || "utf-8");
  } catch (_) {
    return value;
  }
}

decodeQuotedPrintable(value, charset) {
  try {
    const fixed = String(value || "").replace(/=\n/g, "");
    const binary = fixed.replace(/=([A-Fa-f0-9]{2})/g, function (_, hex) {
      return String.fromCharCode(parseInt(hex, 16));
    });
    return this.decodeBytes(this.bytesFromBinary(binary), charset || "utf-8");
  } catch (_) {
    return value;
  }
}

decodeTransferEncoding(body, encoding, charset) {
  const enc = String(encoding || "").toLowerCase().trim();
  if (enc === "base64") return this.decodeBase64Text(body, charset);
  if (enc === "quoted-printable") return this.decodeQuotedPrintable(body, charset);
  return body;
}

decodeHtmlEntities(text) {
  return String(text || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#(\d+);/g, function (_, code) {
      return String.fromCharCode(Number(code));
    })
    .replace(/&#x([a-f0-9]+);/gi, function (_, code) {
      return String.fromCharCode(parseInt(code, 16));
    });
}

htmlToText(html) {
  return this.decodeHtmlEntities(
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

looksLikeMime(text) {
  text = normalizeNewlines(text);
  return /^--[^\n]+/m.test(text) || /Content-Type:\s*(text\/|multipart\/|image\/)/i.test(text);
}

extractMimeContent(raw, parentContentType = "", parentEncoding = "") {
  raw = normalizeNewlines(raw);
  // Boundary guessing is only safe for multipart content: in single-part mail a body line starting with "--" (MSO comments, signature dashes) would be mistaken for a delimiter and shred the message.
  const boundary = this.getBoundary(parentContentType) || (parentContentType === "" || /multipart\//i.test(parentContentType) ? this.detectBoundary(raw) : "");

  const result = {
    plain: [],
    html: [],
    cidImages: {},
    attachmentCount: 0
  };

  if (!boundary) {
    if (/text\/html/i.test(parentContentType)) {
      result.html.push(this.decodeTransferEncoding(raw, parentEncoding, this.getCharset(parentContentType)));
    } else if (/text\/plain/i.test(parentContentType)) {
      result.plain.push(this.decodeTransferEncoding(raw, parentEncoding, this.getCharset(parentContentType)));
    } else {
      result.plain.push(this.htmlToText(this.decodeTransferEncoding(raw, parentEncoding, this.getCharset(parentContentType))));
    }
    return result;
  }

  const chunks = raw.split("--" + boundary);

  for (let chunk of chunks) {
    let part = chunk.trim();
    if (!part || part === "--") continue;
    if (part.endsWith("--")) part = part.slice(0, -2).trim();

    const separated = this.splitHeaderBody(part);
    const headers = this.parseHeaders(separated.headerText);
    const contentType = headers["content-type"] || "text/plain";
    const encoding = headers["content-transfer-encoding"] || "";
    const disposition = headers["content-disposition"] || "";
    const contentId = this.normalizeContentId(headers["content-id"] || "");

    if (/multipart\//i.test(contentType)) {
      const nested = this.extractMimeContent(separated.bodyText, contentType);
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

    const decoded = this.decodeTransferEncoding(separated.bodyText, encoding, this.getCharset(contentType));
    if (/text\/plain/i.test(contentType)) result.plain.push(decoded);
    if (/text\/html/i.test(contentType)) result.html.push(decoded);
  }

  return result;
}
}
