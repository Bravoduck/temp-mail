# Temp Mail

Disposable mailboxes on your own domain, running entirely on Cloudflare Workers and Email Routing. Create an address, receive mail in a real-time web inbox, read it safely, and let it go. No sign-up, no tracking, no third-party mail service.

Temp Mail is a single Cloudflare Worker that receives mail through Email Routing, parses and stores it, and serves both the web client and a small JSON API from the same deployment. Storage runs on Cloudflare D1 or on Turso (libSQL) through an adapter that presents one database interface to the rest of the system.

## Features

- **Instant addresses**: create a named mailbox, or generate a readable random one, on your own domain.
- **Real-time inbox**: new mail appears without a refresh, with unread counts, search, filters and sorting.
- **Full message reading**: multipart MIME parsing with charset decoding, encoded-word subjects, plain-text extraction and attachment counts.
- **Safe HTML rendering**: message HTML is sanitized before display, remote images are blocked by default with a per-message opt-in, and known tracker pixels are hidden.
- **Forwarding**: incoming mail can be forwarded to a private address you control, while the copy in the inbox stays available.
- **Two storage backends**: Cloudflare D1 out of the box, or Turso by setting two secrets. The schema is created and migrated automatically on first use.
- **Configurable limits**: inbox size and message size caps are set through environment variables.
- **Bilingual client**: the web interface ships in English and Indonesian and remembers the visitor's choice.
- **No build step**: the Worker is plain ES modules. Wrangler deploys the source as it is.

## How it works

```mermaid
flowchart LR
    A[Sender] --> B[Cloudflare Email Routing]
    B --> C[Worker: email handler]
    C --> D[IncomingMailProcessor: parse and sanitize]
    D --> E[(D1 or Turso)]
    C -->|optional forward| F[Owner inbox]
    G[Browser] --> H[Worker: fetch handler]
    H --> I[ApiRouter and services]
    I --> E
    H --> J[Web client, rendered by the Worker]
```

The codebase is organized in layers with one responsibility each. The entry point wires a `TempMailApp` per request, the HTTP layer routes to mailbox and message services, the mail layer parses and sanitizes messages, and the database layer selects and prepares the storage backend. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the module map.

## Quick start

Requirements: a Cloudflare account, a domain on Cloudflare with Email Routing enabled, and Node.js for Wrangler.

1. Clone this repository and install Wrangler:

   ```bash
   npm install
   ```

2. Create a D1 database and copy its id into your configuration:

   ```bash
   npx wrangler d1 create temp-mail-db
   cp wrangler.toml.example wrangler.toml
   ```

3. Edit `wrangler.toml`: set your domain in `DOMAIN`, and the D1 `database_id` from the previous step.

4. Deploy:

   ```bash
   npm run deploy
   ```

5. In the Cloudflare dashboard, open your domain's Email Routing settings and add a catch-all rule that sends mail to this Worker. Mail to any address on the domain now lands in Temp Mail.

6. Optional: to store data on Turso instead of D1, set the two secrets and the Worker switches backends automatically:

   ```bash
   npx wrangler secret put TURSO_DATABASE_URL
   npx wrangler secret put TURSO_AUTH_TOKEN
   ```

## Configuration

Configuration is read from environment variables and secrets on every request. Nothing sensitive is stored in the code.

| Name | Kind | Default | Purpose |
| --- | --- | --- | --- |
| `DOMAIN` | variable | `example.com` | Domain that mailbox addresses are created on |
| `FORWARD_TO` | variable | empty | Address that receives forwarded copies |
| `FORWARD_ENABLED` | variable | `true` | Master switch for forwarding |
| `AUTO_CREATE_ON_EMAIL` | variable | `true` | Create a mailbox automatically when mail arrives for a new address |
| `MAX_EMAILS_PER_INBOX` | variable | `100` | Messages kept per mailbox, oldest pruned first (10 to 500) |
| `MAX_BODY_CHARS` | variable | `120000` | Plain-text body cap per message |
| `MAX_HTML_CHARS` | variable | `450000` | HTML body cap per message |
| `MAX_RAW_CHARS` | variable | `1500000` | Raw message cap before parsing |
| `DB` | D1 binding | required | The D1 database binding (also the fallback backend) |
| `TURSO_DATABASE_URL` | secret | unset | libSQL URL; when set with the token, Turso becomes the backend |
| `TURSO_AUTH_TOKEN` | secret | unset | Auth token for the Turso database |

## API

All API responses are JSON and carry no-store cache headers.

| Route | Methods | Purpose |
| --- | --- | --- |
| `/healthz` | GET | Service health check |
| `/api/mailbox` | GET, POST | Mailbox status, or create a mailbox |
| `/api/emails` | GET, DELETE | List messages with search and filters, or delete all |
| `/api/email` | GET, PATCH, DELETE | Read one message, update its state, or delete it |
| `/api/emails/read` | POST | Mark every message as read |
| `/api/emails/mark` | POST | Mark selected messages read or unread |
| `/api/emails/delete` | POST | Delete selected messages |
| `/api/emails/delete-all` | POST, DELETE | Delete every message in a mailbox |

## Project structure

```
.
├── src/
│   ├── index.js            Worker entry point (fetch and email handlers)
│   ├── app.js              TempMailApp: per-request wiring
│   ├── config.js           Config: environment-driven settings
│   ├── errors.js           HttpError: status and machine-readable code
│   ├── db/
│   │   ├── database.js     Backend selection, schema and migrations
│   │   └── turso.js        Turso/libSQL adapter with the D1 surface
│   ├── domain/
│   │   ├── mailboxes.js    MailboxService: lifecycle and access control
│   │   └── messages.js     MessageService: list, read, mark, delete
│   ├── http/
│   │   ├── router.js       ApiRouter: route dispatch and error shape
│   │   └── responses.js    JSON and HTML response constructors
│   ├── mail/
│   │   ├── incoming.js     IncomingMailProcessor: the inbound pipeline
│   │   ├── mime.js         MimeParser: headers, charsets, multipart
│   │   └── sanitize.js     EmailHtmlSanitizer: safe HTML rendering
│   ├── ui/
│   │   └── page.js         The web client, rendered by the Worker
│   └── utils/
│       ├── text.js         String and text helpers
│       └── validation.js   Mailbox name validation and address parsing
├── test/
│   └── smoke.mjs           End-to-end smoke test on an in-memory database
├── docs/
│   └── ARCHITECTURE.md     Module map and design notes
├── schema.sql              Reference schema (applied automatically at runtime)
├── wrangler.toml.example   Deployment configuration template
├── SECURITY.md             Security model and disclosure
└── LICENSE
```

## Development

The smoke test drives the Worker through its main flows (health check, page rendering, mailbox creation, inbound mail, reading and deletion) against an in-memory SQLite database. It needs Node.js 22.5 or newer:

```bash
npm test
```

## Security

Received HTML is never rendered unsanitized, API responses are served with no-store headers, and database credentials exist only as Worker secrets. See [SECURITY.md](SECURITY.md) for the model and how to report a problem.

## License

Released under the MIT License. See [LICENSE](LICENSE).
