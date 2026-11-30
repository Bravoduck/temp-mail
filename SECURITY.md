# Security

## Model

Temp Mail is a public, disposable mailbox service. Addresses are meant to
be shared and thrown away, so the design assumes anyone may know an
address exists. Within that model, the implementation protects three
things:

- **The reader's browser.** Message HTML is sanitized before it is
  rendered: active content is stripped, remote images are blocked by
  default and loaded only on a per-message opt-in, and known tracker
  pixels are hidden. API responses carry no-store cache headers.
- **The operator's accounts.** Database credentials exist only as Worker
  secrets (`TURSO_AUTH_TOKEN`, `TURSO_DATABASE_URL`). No credential, token
  or private address is stored in this repository.
- **The operator's private inbox.** Forwarding targets are configuration,
  never code. A deployment that does not set `FORWARD_TO` forwards
  nothing.

Mailbox names that collide with service functions (for example `admin`
or `api`) are reserved and cannot be registered. Message and inbox sizes
are capped by configuration, and oversized input is truncated at those
caps rather than processed without limit.

## Reporting a vulnerability

Open a private report through GitHub's security advisory flow on this
repository, or contact the maintainer through the address on the GitHub
profile. Please do not open a public issue for a security problem.
