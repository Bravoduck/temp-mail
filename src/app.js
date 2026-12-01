import { Config, WORKER_VERSION } from "./config.js";
import { json } from "./http/responses.js";
import { nowIso } from "./utils/common.js";
import { applyTursoDb } from "./db/turso.js";
import { softRateOk } from "./http/cache.js";

export class TempMailApp {
  constructor(db, router, incoming) {
    this.db = db;
    this.router = router;
    this.incoming = incoming;
  }

async email(message, env, ctx) {
    env = applyTursoDb(env || {});
    const cfg = new Config(env);
    try {
      await this.incoming.handleIncomingEmail(message, env, cfg);
    } catch (e) {
      console.error("Email error:", e);
    }
  }

async fetch(request, env, ctx) {
    env = applyTursoDb(env || {});
    const cfg = new Config(env);
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try {
        await this.db.ensureDatabase(env);
      } catch (e) {
        console.error("DB init error:", e);
      }

      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      let allowed = true;
      if (env.API_RATE_LIMITER && typeof env.API_RATE_LIMITER.limit === "function") {
        try {
          const verdict = await env.API_RATE_LIMITER.limit({ key: "api:" + ip });
          allowed = !!verdict.success;
        } catch (_) {
          allowed = softRateOk("api:" + ip, 600, 60000);
        }
      } else {
        allowed = softRateOk("api:" + ip, 600, 60000);
      }
      if (!allowed) {
        return json({ ok: false, code: "rate_limited", error: "Too many requests. Please slow down." }, { status: 429 });
      }
      return await this.router.handleApi(request, env, cfg, ctx);
    }

    if (url.pathname === "/healthz") {
      return json({ ok: true, service: "Temp Mail", version: WORKER_VERSION, time: nowIso() });
    }

    return await this.router.serveShell(env, ctx, cfg);
  }
}
