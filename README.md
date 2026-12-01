# Temp Mail

Disposable mailboxes on your own domain, running on Cloudflare Workers and Email Routing. Create an address, receive mail in a real-time web inbox, read it, delete it. No account system and no password: one shared access key guards creating inboxes and deleting mail, while reading stays public for anyone who knows the address.

**Live:** https://mail.bravoduck.tech

## How it works

```
Email Routing ──▶ Worker ──▶ one Durable Object per mailbox (SQLite inside)
                     │              │ WebSocket push to open inboxes
                     ├──────────────┤ archive copy + registry + audit log
                     ▼              ▼
              SQL database (D1 or Turso)
```

- **A Durable Object per mailbox** holds that mailbox's mail in its own SQLite storage, so an inbox read never waits on a distant database. New mail is pushed to open browsers over a WebSocket the moment it lands.
- **The SQL database** (D1, or Turso through its HTTP API) keeps the mailbox registry, an archive copy of every email for recovery, and an audit log of destructive actions and access-key events.
- **Inbound mail** is parsed by a full MIME pipeline: nested multiparts, base64 and quoted-printable, encoded words, charsets, inline images by content-id, and plain-text fallbacks derived from HTML.
- **HTML mail is rendered the way the sender designed it**, sanitized first: scripts, forms and event handlers are stripped, remote images load through a privacy proxy (sender servers never see the reader's IP, trackers are hidden by default), and the sender's table layout and image sizes are respected.

## Access model

Temp Mail is a public inbox service with one lock, placed where it matters:

- **Reading is public.** Anyone who knows an address can read its inbox. Treat addresses as public, never receive anything secret.
- **Creating a mailbox and deleting mail require the access key.** The key is entered once in the browser; the server exchanges it for a signed session token (HMAC SHA-256, 24 hours) so the key itself is not sent with every request.
- **The operator key** signs the session tokens and is accepted at every gate, so the operator can never be locked out of a mailbox.
- Wrong keys are rate-limited per IP and logged; deletes are written to the audit log with a hashed IP.
- A mailbox that stays empty for 24 hours is wiped and its name can be claimed again. Deletes are permanent.

## Features

- Real-time inbox over WebSocket, with a 5 second refresh fallback
- Search, unread filter, bulk mark and bulk delete (capped per request)
- One-time code detection that surfaces likely OTP codes on each message
- Image proxy with SSRF guards (private and reserved hosts are refused)
- Edge-cached inbox lists with a 5 second TTL and epoch invalidation on change
- API rate limiting, 600 requests per minute per IP, through the Workers rate limiting binding with an in-isolate fallback
- Indonesian and English interface

## Project structure

```
src/
  index.js          wiring: builds the services, exports the Worker and MailboxDO
  app.js            TempMailApp: fetch and email entry points, rate limiting
  config.js         Config: environment-driven settings with clamps
  errors.js         HttpError with a machine-readable code
  auth/access.js    AccessControl: key verification, signed session tokens, gates
  domain/           MailboxService and MessageService (the API use cases)
  do/mailbox-do.js  MailboxDO: one Durable Object per mailbox
  db/               Database (registry SQL), TursoDatabase client, AuditLog
  http/             ApiRouter, responses, ListCache (edge cache + soft limiter)
  mail/             MimeParser, EmailHtmlSanitizer, ImageProxy, IncomingMailProcessor
  ui/page.js        the single-page inbox, rendered server-side
  utils/            text helpers, username validation, hashing
schema.sql          the registry and archive schema (created automatically too)
test/smoke.mjs      module-level smoke tests, no Cloudflare account needed
```

## Getting started

```bash
npm install
cp wrangler.toml.example wrangler.toml   # fill in your database id
npx wrangler secret put ACCESS_KEY       # the shared access key
npx wrangler secret put ADMIN_KEY        # the operator key (token signing)
npm run deploy
```

Then point Cloudflare Email Routing for your domain at the Worker. Configuration arrives through bindings and secrets only; see `wrangler.toml.example` for the full list (Durable Object binding and migration, rate limiting binding, `DEFAULT_ENGINE`, optional Turso secrets for the archive).

Local checks:

```bash
npm test    # smoke tests for the modules
```

## Design

The interface uses a neo-brutalist visual language shared with its sibling projects: cream background, ink borders and shadows, rotating pastel cards, Nunito for headings and Space Mono for addresses and codes. Layouts are built for phone, tablet and desktop, with large touch targets and reduced-motion support.

## Security

The honest summary lives in [SECURITY.md](SECURITY.md): what the access key does and does not protect, and how to report a problem. The architecture, storage split and request flows are documented in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## License

Released under the MIT License. See [LICENSE](LICENSE).
