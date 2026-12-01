import { Database } from "./db/database.js";
import { AuditLog } from "./db/audit.js";
import { AccessControl } from "./auth/access.js";
import { MailboxService } from "./domain/mailboxes.js";
import { MessageService } from "./domain/messages.js";
import { ListCache } from "./http/cache.js";
import { ImageProxy } from "./mail/proxy.js";
import { IncomingMailProcessor } from "./mail/incoming.js";
import { ApiRouter } from "./http/router.js";
import { TempMailApp } from "./app.js";
import { MailboxDO } from "./do/mailbox-do.js";

const db = new Database();
const audit = new AuditLog();
const access = new AccessControl(audit);
const mailboxes = new MailboxService(db, access);
const messages = new MessageService(db, mailboxes, access, audit);
const cache = new ListCache();
const proxy = new ImageProxy();
const incoming = new IncomingMailProcessor(db, mailboxes, cache);
const router = new ApiRouter(mailboxes, messages, access, proxy, cache);
const app = new TempMailApp(db, router, incoming);

export { MailboxDO };

export default {
  fetch(request, env, ctx) {
    return app.fetch(request, env, ctx);
  },
  email(message, env, ctx) {
    return app.email(message, env, ctx);
  },
};
