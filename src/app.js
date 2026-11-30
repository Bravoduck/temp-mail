/**
 * Application wiring. One instance is created per request or inbound
 * message: it resolves configuration, selects the database backend, and
 * delegates to the router, the page renderer, or the inbound pipeline.
 */

import { Config } from "./config.js";
import { Database } from "./db/database.js";
import { ApiRouter } from "./http/router.js";
import { htmlResponse, json } from "./http/responses.js";
import { IncomingMailProcessor } from "./mail/incoming.js";
import { MailboxService } from "./domain/mailboxes.js";
import { renderPage } from "./ui/page.js";
import { nowIso } from "./utils/text.js";

export class TempMailApp {
  constructor(env) {
    this.env = Database.applyTo(env || {});
    this.config = Config.fromEnv(this.env);
    this.mailboxes = new MailboxService(this.env, this.config);
  }

  async email(message, ctx) {
    try {
      const processor = new IncomingMailProcessor(this.env, this.config, this.mailboxes);
      await processor.process(message);
    } catch (e) {
      console.error("Email error:", e);
    }
  }

  async fetch(request, ctx) {
    const cfg = this.config;
    try {
      await Database.ensure(this.env);
    } catch (e) {
      console.error("DB init error:", e);
    }

    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      const router = new ApiRouter(this.env, cfg, this.mailboxes);
      return await router.handle(request);
    }

    if (url.pathname === "/healthz") {
      return json({ ok: true, service: "Bravoduck Mailbox Pro", time: nowIso() });
    }

    return htmlResponse(renderPage(cfg));
  }
}
