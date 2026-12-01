# Security Policy

## What protects what

Temp Mail's model is deliberately simple, and this document states it
plainly so nobody has to guess:

- **Reading an inbox is public.** Knowing an address is enough to read
  its mail. Never use a Temp Mail address for anything confidential;
  one-time codes sent to it are visible to anyone with the address.
- **Creating mailboxes and deleting mail require the access key**
  (`ACCESS_KEY`), exchanged in the browser for a 24 hour session token
  signed with the operator key (`ADMIN_KEY`). The operator key is also
  accepted directly at every gate, so the operator cannot be locked
  out.
- **Abuse controls:** API rate limiting per IP, failure throttling and
  audit logging on the key endpoint, an audit row (with a hashed IP)
  for every delete, parameterized SQL everywhere, a strict HTML
  sanitizer for message bodies, and an image proxy that refuses
  private and reserved hosts.

## Reporting a vulnerability

If you find a problem, for example a way to delete mail without the
key, escape the sanitizer, or reach internal addresses through the
image proxy, please open a GitHub issue describing the impact and the
reproduction steps. Do not include anyone's real mail or keys in the
report.
