import { nowIso } from "../utils/common.js";

export function noStoreHeaders(extra = {}) {
  return {
    "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
    "Pragma": "no-cache",
    "Expires": "0",
    ...extra
  };
}

export function json(data, init = {}) {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: noStoreHeaders({
      "Content-Type": "application/json; charset=UTF-8",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
      ...(init.headers || {})
    })
  });
}

export function htmlResponse(body) {
  return new Response(body, {
    headers: noStoreHeaders({
      "Content-Type": "text/html; charset=UTF-8",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
      "X-Frame-Options": "DENY",
      "Content-Security-Policy": [
        "default-src 'self'",
        "base-uri 'self'",
        "object-src 'none'",
        "form-action 'none'",
        "frame-ancestors 'none'",
        "connect-src 'self'",
        "img-src 'self' data: https:",
        "frame-src 'self' data: blob:",
        "child-src 'self' data: blob:",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com",
        "script-src 'self' 'unsafe-inline'",
        "upgrade-insecure-requests"
      ].join("; ")
    })
  });
}

export function notFound() {
  return json({ ok: false, error: "Not found." }, { status: 404 });
}

export function methodNotAllowed(allow) {
  return json({ ok: false, error: "Method not allowed." }, { status: 405, headers: { Allow: allow } });
}

export async function readJson(request) {
  try {
    const type = request.headers.get("content-type") || "";
    if (!/application\/json/i.test(type)) return {};
    return await request.json();
  } catch (_) {
    return {};
  }
}

