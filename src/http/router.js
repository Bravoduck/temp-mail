/**
 * JSON API routing. Dispatches each route to the mailbox or message
 * service and translates HttpError into the API error shape.
 */

import { HttpError } from "../errors.js";
import { json, noStoreHeaders, notFound, methodNotAllowed } from "./responses.js";
import { MailboxService } from "../domain/mailboxes.js";
import { MessageService } from "../domain/messages.js";

export class ApiRouter {
  constructor(env, cfg, mailboxes) {
    this.env = env;
    this.cfg = cfg;
    this.mailboxes = mailboxes || new MailboxService(env, cfg);
    this.messages = new MessageService(env, cfg, this.mailboxes);
  }

async handle(request) {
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
    if (url.pathname === "/api/mailbox") {
      if (request.method === "POST") return await this.mailboxes.create(request);
      if (request.method === "GET") return await this.mailboxes.status(request);
      return methodNotAllowed("GET, POST");
    }

    if (url.pathname === "/api/emails") {
      if (request.method === "GET") return await this.messages.list(request);
      if (request.method === "DELETE") return await this.messages.removeAll(request);
      return methodNotAllowed("GET, DELETE");
    }

    if (url.pathname === "/api/emails/delete-all") {
      if (request.method === "POST" || request.method === "DELETE") return await this.messages.removeAll(request);
      return methodNotAllowed("POST, DELETE");
    }

    if (url.pathname === "/api/emails/read") {
      if (request.method === "POST") return await this.messages.markAllRead(request);
      return methodNotAllowed("POST");
    }

    if (url.pathname === "/api/emails/mark") {
      if (request.method === "POST") return await this.messages.bulkMark(request);
      return methodNotAllowed("POST");
    }

    if (url.pathname === "/api/emails/delete") {
      if (request.method === "POST") return await this.messages.bulkDelete(request);
      return methodNotAllowed("POST");
    }

    if (url.pathname === "/api/email") {
      if (request.method === "GET") return await this.messages.get(request);
      if (request.method === "PATCH") return await this.messages.patch(request);
      if (request.method === "DELETE") return await this.messages.remove(request);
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
}
