import { HttpError } from "../errors.js";
import { json, noStoreHeaders } from "./responses.js";
import { isValidUsername, parseMailboxInput } from "../utils/validation.js";
import { readJson } from "./responses.js";

export const LIST_CACHE_TTL_SECONDS = 5;

export class ListCache {
edgeCache() {
  try {
    return typeof caches !== "undefined" ? caches.default : null;
  } catch (_) {
    return null;
  }
}

async readEpoch(cache, username) {
  try {
    const hit = await cache.match(new Request("https://cache.local/__epoch/" + encodeURIComponent(username)));
    if (hit) return (await hit.text()) || "0";
  } catch (_) {}
  return "0";
}

async bumpListCache(username) {
  const cache = this.edgeCache();
  if (!cache || !username) return;
  try {
    await cache.put(
      new Request("https://cache.local/__epoch/" + encodeURIComponent(username)),
      new Response(String(Date.now()), { headers: { "Cache-Control": "public, max-age=31536000" } })
    );
  } catch (_) {}
}

listCacheRequest(username, epoch, url) {
  return new Request("https://cache.local/__list/" + encodeURIComponent(username) + "/" + epoch + url.pathname + url.search);
}

async cachedJson(request, env, cfg, ctx, produce) {
  const cache = this.edgeCache();
  if (!cache) return await produce();
  const url = new URL(request.url);
  const clean = parseMailboxInput(url.searchParams.get("username") || "", cfg);
  if (!clean || !isValidUsername(clean)) return await produce();
  const epoch = await this.readEpoch(cache, clean);
  const key = this.listCacheRequest(clean, epoch, url);
  try {
    const hit = await cache.match(key);
    if (hit) {
      return new Response(await hit.text(), {
        headers: noStoreHeaders({
          "Content-Type": "application/json; charset=UTF-8",
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "no-referrer",
          "Strict-Transport-Security": "max-age=31536000; includeSubDomains"
        })
      });
    }
  } catch (_) {}
  const response = await produce();
  if (response.status === 200) {
    try {
      const bodyText = await response.clone().text();
      const stored = new Response(bodyText, {
        headers: {
          "Content-Type": "application/json; charset=UTF-8",
          "Cache-Control": "public, max-age=" + LIST_CACHE_TTL_SECONDS
        }
      });
      if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(cache.put(key, stored));
      else await cache.put(key, stored);
    } catch (_) {}
  }
  return response;
}

async withListBump(request, env, cfg, produce) {
  const peekable = request.clone();
  const response = await produce();
  if (response.status < 300) {
    const url = new URL(request.url);
    let uname = url.searchParams.get("username") || "";
    if (!uname) {
      try {
        const peek = await readJson(peekable);
        uname = peek.username || peek.email || "";
      } catch (_) {}
    }
    const clean = uname ? parseMailboxInput(uname, cfg) : "";
    if (clean) await this.bumpListCache(clean);
  }
  return response;
}
}

const rlBuckets = new Map();

export function softRateOk(key, limit, windowMs) {
  const now = Date.now();
  let bucket = rlBuckets.get(key);
  if (!bucket || now - bucket.start >= windowMs) {
    bucket = { start: now, count: 0 };
    rlBuckets.set(key, bucket);
  }
  bucket.count += 1;
  if (rlBuckets.size > 5000) rlBuckets.clear();
  return bucket.count <= limit;
}
