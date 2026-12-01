import { HttpError } from "../errors.js";
import { WORKER_VERSION } from "../config.js";
import { json, htmlResponse, notFound, methodNotAllowed, noStoreHeaders } from "./responses.js";
import { validateUsername } from "../utils/validation.js";
import { renderPage } from "../ui/page.js";

export class ApiRouter {
  constructor(mailboxes, messages, access, proxy, cache) {
    this.mailboxes = mailboxes;
    this.messages = messages;
    this.access = access;
    this.proxy = proxy;
    this.cache = cache;
  }

async serveShell(env, ctx, cfg) {
  const cache = this.cache.edgeCache();
  const key = new Request("https://cache.local/__shell/" + WORKER_VERSION + "/" + cfg.domain);
  if (cache) {
    try {
      const hit = await cache.match(key);
      if (hit) return htmlResponse(await hit.text());
    } catch (_) {}
  }
  const body = renderPage(cfg);
  if (cache) {
    try {
      const stored = new Response(body, {
        headers: {
          "Content-Type": "text/html; charset=UTF-8",
          "Cache-Control": "public, max-age=31536000, immutable"
        }
      });
      if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(cache.put(key, stored));
      else await cache.put(key, stored);
    } catch (_) {}
  }
  return htmlResponse(body);
}

async handleApi(request, env, cfg, ctx) {
  const url = new URL(request.url);

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: noStoreHeaders({
        "Access-Control-Allow-Origin": url.origin,
        "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Mailbox-Token",
        "Access-Control-Max-Age": "600"
      })
    });
  }

  try {
    if (url.pathname === "/api/ws") {
      if (request.method !== "GET") return methodNotAllowed("GET");
      return await this.handleWs(request, env, cfg);
    }

    if (url.pathname === "/api/access/verify") {
      if (request.method !== "POST") return methodNotAllowed("POST");
      return await this.access.handleAccessVerify(request, env, cfg);
    }

    if (url.pathname === "/api/img") {
      if (request.method !== "GET") return methodNotAllowed("GET");
      return await this.proxy.handleImgProxy(request, env, cfg);
    }

    if (url.pathname === "/api/mailbox/diag") {
      if (request.method !== "GET") return methodNotAllowed("GET");
      const diagUsername = validateUsername(url.searchParams.get("username") || "", cfg);
      if ((await this.mailboxes.resolveEngine(env, diagUsername)) !== "do") {
        return json({ ok: false, code: "not_do", error: "Mailbox is not on the object engine." }, { status: 400 });
      }
      const diag = await this.mailboxes.callDo(env, diagUsername, "diag", {});
      return json({ ok: true, username: diagUsername, diag });
    }

    if (url.pathname === "/api/mailbox") {
      if (request.method === "POST") return await this.mailboxes.handleCreateMailbox(request, env, cfg);
      if (request.method === "GET") return await this.cache.cachedJson(request, env, cfg, ctx, () => this.mailboxes.handleMailboxStatus(request, env, cfg));
      return methodNotAllowed("GET, POST");
    }

    if (url.pathname === "/api/emails") {
      if (request.method === "GET") return await this.cache.cachedJson(request, env, cfg, ctx, () => this.messages.handleListEmails(request, env, cfg));
      if (request.method === "DELETE") return await this.cache.withListBump(request, env, cfg, () => this.messages.handleDeleteAllEmails(request, env, cfg));
      return methodNotAllowed("GET, DELETE");
    }

    if (url.pathname === "/api/emails/delete-all") {
      if (request.method === "POST" || request.method === "DELETE") return await this.cache.withListBump(request, env, cfg, () => this.messages.handleDeleteAllEmails(request, env, cfg));
      return methodNotAllowed("POST, DELETE");
    }

    if (url.pathname === "/api/emails/read") {
      if (request.method === "POST") return await this.cache.withListBump(request, env, cfg, () => this.messages.handleMarkAllRead(request, env, cfg));
      return methodNotAllowed("POST");
    }

    if (url.pathname === "/api/emails/mark") {
      if (request.method === "POST") return await this.cache.withListBump(request, env, cfg, () => this.messages.handleBulkMark(request, env, cfg));
      return methodNotAllowed("POST");
    }

    if (url.pathname === "/api/emails/delete") {
      if (request.method === "POST") return await this.cache.withListBump(request, env, cfg, () => this.messages.handleBulkDelete(request, env, cfg));
      return methodNotAllowed("POST");
    }

    if (url.pathname === "/api/email") {
      if (request.method === "GET") return await this.cache.withListBump(request, env, cfg, () => this.messages.handleGetEmail(request, env, cfg));
      if (request.method === "PATCH") return await this.cache.withListBump(request, env, cfg, () => this.messages.handlePatchEmail(request, env, cfg));
      if (request.method === "DELETE") return await this.cache.withListBump(request, env, cfg, () => this.messages.handleDeleteEmail(request, env, cfg));
      return methodNotAllowed("GET, PATCH, DELETE");
    }

    return notFound();
  } catch (e) {
    if (e instanceof HttpError) {
      return json({ ok: false, code: e.code, error: e.message }, { status: e.status });
    }

    console.error("API error:", e);
    return json({ ok: false, code: "internal_error", error: "Failed to process request." }, { status: 500 });
  }
}

async handleWs(request, env, cfg) {
  const url = new URL(request.url);
  const cleanUsername = validateUsername(url.searchParams.get("username") || "", cfg);
  if (!env.MAILBOX) {
    return json({ ok: false, code: "ws_unavailable", error: "Realtime updates are not available." }, { status: 501 });
  }
  const engine = await this.mailboxes.resolveEngine(env, cleanUsername);
  if (engine !== "do") {
    return json({ ok: false, code: "ws_unavailable", error: "Realtime updates are not available for this mailbox." }, { status: 501 });
  }
  const stub = env.MAILBOX.get(env.MAILBOX.idFromName(cleanUsername));
  return await stub.fetch(request);
}
}
