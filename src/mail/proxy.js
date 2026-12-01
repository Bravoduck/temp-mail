import { HttpError } from "../errors.js";
import { json } from "../http/responses.js";
import { sha256Hex } from "../utils/crypto.js";

export class ImageProxy {
isPrivateHost(hostname) {
  const h = String(hostname || "").toLowerCase();
  if (!h || h === "localhost" || h.endsWith(".localhost")) return true;
  if (h === "::1" || h === "[::1]") return true;
  const parts = h.split(".");
  if (parts.length === 4 && parts.every((p) => /^[0-9]+$/.test(p))) {
    const a = Number(parts[0]);
    const b = Number(parts[1]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true;
  }
  return false;
}

async handleImgProxy(request, env, cfg) {
  const url = new URL(request.url);
  const target = url.searchParams.get("u") || "";
  if (!target) throw new HttpError(400, "bad_url", "Image URL is required.");
  const cacheable = typeof caches !== "undefined" && caches.default;
  let cacheKey = null;
  if (cacheable) {
    try {
      cacheKey = new Request("https://cache.local/" + (await sha256Hex(target)).slice(0, 48), { method: "GET" });
      const hit = await caches.default.match(cacheKey);
      if (hit) return hit;
    } catch (_) {}
  }
  let current = target;
  for (let hop = 0; hop < 4; hop++) {
    let u;
    try {
      u = new URL(current);
    } catch (_) {
      throw new HttpError(400, "bad_url", "Image URL is invalid.");
    }
    if (u.protocol !== "http:" && u.protocol !== "https:") throw new HttpError(400, "bad_url", "Image URL is invalid.");
    if (this.isPrivateHost(u.hostname)) throw new HttpError(403, "blocked_host", "Image host is not allowed.");
    let upstream;
    try {
      upstream = await fetch(u.toString(), {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
          "Accept": "image/*,*/*;q=0.8"
        },
        redirect: "manual"
      });
    } catch (_) {
      return json({ ok: false, code: "upstream_error", error: "Image could not be loaded." }, { status: 502 });
    }
    if (upstream.status >= 300 && upstream.status < 400) {
      const loc = upstream.headers.get("location");
      if (!loc) break;
      current = new URL(loc, u).toString();
      continue;
    }
    if (!upstream.ok) return json({ ok: false, code: "upstream_error", error: "Image could not be loaded." }, { status: 502 });
    const ctype = (upstream.headers.get("content-type") || "").toLowerCase().split(";")[0].trim();
    if (!ctype.startsWith("image/") || ctype.includes("svg")) {
      return json({ ok: false, code: "not_image", error: "URL is not an image." }, { status: 415 });
    }
    const declared = Number(upstream.headers.get("content-length") || 0);
    if (declared > 5 * 1024 * 1024) return json({ ok: false, code: "too_large", error: "Image is too large." }, { status: 413 });
    const buf = await upstream.arrayBuffer();
    if (buf.byteLength > 5 * 1024 * 1024) return json({ ok: false, code: "too_large", error: "Image is too large." }, { status: 413 });
    const resp = new Response(buf, {
      status: 200,
      headers: {
        "Content-Type": ctype,
        "Cache-Control": "public, max-age=86400",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer"
      }
    });
    if (cacheable && cacheKey) {
      try {
        await caches.default.put(cacheKey, resp.clone());
      } catch (_) {}
    }
    return resp;
  }
  return json({ ok: false, code: "too_many_redirects", error: "Too many redirects." }, { status: 502 });
}
}
