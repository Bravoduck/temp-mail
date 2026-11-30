/**
 * Temp Mail: disposable mailboxes on your own domain.
 *
 * Entry point for the Cloudflare Worker. HTTP requests and inbound email
 * (Email Routing) are handed to TempMailApp; see docs/ARCHITECTURE.md for
 * how the layers fit together.
 */

import { TempMailApp } from "./app.js";

export default {
  fetch(request, env, ctx) {
    return new TempMailApp(env).fetch(request, ctx);
  },

  email(message, env, ctx) {
    return new TempMailApp(env).email(message, ctx);
  },
};
