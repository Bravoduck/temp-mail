# Architecture

Temp Mail is one Cloudflare Worker with two entry points: `fetch` for HTTP
and `email` for inbound mail delivered by Email Routing. The code is
organized in layers, and each layer depends only on the layers below it.

## Layers

### Entry and wiring: `src/index.js`, `src/app.js`

`index.js` exports the Worker handlers and delegates each event to a new
`TempMailApp`. The app resolves the effective `Config` from the
environment, selects the database backend, and routes the event: API
paths go to the `ApiRouter`, other paths render the web client, and
inbound messages go to the `IncomingMailProcessor`.

### Configuration: `src/config.js`, `src/errors.js`

`Config` is an immutable snapshot of the environment for one request:
domain, forwarding, and the size limits, each parsed and clamped to a
safe range. `HttpError` carries an HTTP status plus a stable
machine-readable code from any layer up to the router, which turns it
into the API error response.

### HTTP: `src/http/`

`ApiRouter` owns the route table and the CORS preflight response. It
dispatches to the services and translates errors. `responses.js` holds
the shared response constructors, including the no-store headers applied
to every API response.

### Domain services: `src/domain/`

`MailboxService` covers the mailbox lifecycle: creation (named or
random), access verification, statistics, and retention pruning.
`MessageService` covers message operations: listing with search, filter
and sort, reading, read-state changes, and deletion, single and bulk.
Services receive the environment and configuration at construction and
hold no global state.

### Mail: `src/mail/`

`MimeParser` is a set of pure functions grouped as static methods:
header parsing, encoded-word and charset decoding, base64 and
quoted-printable transfer decoding, multipart boundary handling, and
plain-text extraction. `EmailHtmlSanitizer` prepares message HTML for
display: it strips active content, manages remote images (blocked by
default, per-message opt-in), hides tracker pixels, and resolves inline
cid images. `IncomingMailProcessor` runs the inbound pipeline: read the
raw message, parse it, resolve the recipient mailbox (creating it when
auto-create is enabled), store the message, prune the inbox to its cap,
and forward a copy when forwarding is configured.

### Storage: `src/db/`

`Database` selects the backend and owns the schema. When
`TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` are set, the Turso adapter
replaces the D1 binding before anything else runs; the rest of the
system cannot tell the difference, because `TursoDatabase` implements
the same prepare, bind, run, first and all surface over the libSQL HTTP
protocol. The schema is created and migrated idempotently on first use
and cached for the lifetime of the isolate. `schema.sql` at the
repository root is the human-readable reference for the same schema.

### Web client: `src/ui/page.js`

The client is a single self-contained HTML document rendered by the
Worker: inline styles and scripts, no build step and no external assets
beyond fonts. It talks to the JSON API, polls and refreshes the inbox,
and offers the reading view with remote-image controls. Interface text
ships in English and Indonesian.

## Data flow for an inbound message

1. Email Routing delivers the message to the `email` handler.
2. `IncomingMailProcessor` reads the raw message up to the configured cap.
3. `MimeParser` decodes headers, subject, text and HTML parts.
4. `EmailHtmlSanitizer` prepares the HTML and counts remote images and attachments.
5. The recipient mailbox is resolved from the message headers and created if needed.
6. The message is stored, the inbox is pruned to its cap, and a copy is forwarded when configured.

## Design choices worth knowing

- **One database interface, two backends.** D1 needs no extra account;
  Turso removes the D1 quota ceiling. Switching is configuration, not code.
- **Parsing is honest about limits.** Oversized messages are truncated at
  documented caps, attachments are counted rather than decoded, and
  unsupported constructs degrade to plain text instead of failing.
- **The client is served by the Worker itself.** There is no separate
  frontend deployment to keep in sync.
