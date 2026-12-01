# Temp Mail Architecture

Temp Mail is a Cloudflare Worker with two storage tiers and one rule:
an inbox must open fast and update live, no matter where the reader is.

## Components

| Piece | Where | Responsibility |
| --- | --- | --- |
| Worker (`src/`) | Cloudflare edge | HTTP API, the inbox page, inbound mail handling |
| MailboxDO | one Durable Object per mailbox | that mailbox's live mail, unread counts, WebSocket fan-out, archive outbox |
| SQL database | D1, or Turso over HTTPS | mailbox registry, archive copy of all mail, audit log |
| Email Routing | Cloudflare | delivers inbound mail to the Worker's `email` handler |

## Why a Durable Object per mailbox

The first version of this service read every inbox from a single remote
SQL database, and an inbox open cost as many round trips as the page had
queries, each one crossing regions. Moving the live copy of each mailbox
into a Durable Object with embedded SQLite made reads local to one
object: one hop, no cross-region fan-out. The SQL database remains as
the registry (which mailboxes exist, which engine serves them) and as
the archive: the Durable Object queues every change in an outbox table
and flushes it to the archive on an alarm, so the archive can rebuild a
mailbox that loses its object.

A mailbox row carries an `engine` flag (`do` or `turso`), which is how
the fleet migrated object by object without downtime, and how a mailbox
can fall back to the SQL path if the object binding is unavailable.

## Request flows

**Reading an inbox.** The API resolves the mailbox's engine. For `do`
mailboxes it calls the object, which answers from its own SQLite. List
responses are also cached at the edge for 5 seconds under a per-mailbox
epoch; any change bumps the epoch, so a stale list is never served
after a write.

**Receiving mail.** Email Routing invokes the Worker's `email` handler.
The MIME pipeline extracts text, HTML and inline images; the message is
written to the mailbox's object (or the SQL tables on the `turso`
engine), the archive copy is queued, the list epoch is bumped, and the
object pushes a notification to every connected browser over its
WebSocket, so open inboxes update without polling.

**Creating and deleting.** Both pass the access gate: either the shared
access key itself, or a session token (an expiry plus an HMAC SHA-256
signature made with the operator key, valid 24 hours). The verify
endpoint exchanges the key for a token, rate-limits failures per hashed
IP, and logs both outcomes. Deletes are permanent and are written to
the audit log with the mailbox, the action and a hashed IP.

**Images.** Email HTML is sanitized, then remote image URLs are
rewritten to the built-in proxy. The proxy fetches the image so the
sender's server sees Cloudflare, not the reader; it refuses private
and reserved hosts, caps the response size, and caches at the edge.
One-pixel trackers are hidden by default.

## Failure behaviour

- No Durable Object binding: everything runs on the SQL engine.
- No rate limiting binding: an in-isolate soft limiter with the same
  budget takes over.
- Archive flush failures stay in the object outbox and retry on the
  next alarm; live mail is never blocked by the archive.
- A mailbox that stays empty past its TTL (24 hours by default) is
  wiped and the name returns to the pool.
