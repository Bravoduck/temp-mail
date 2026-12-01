// Smoke tests for the modular edition. No Cloudflare account needed:
// they exercise the module graph, configuration, MIME parsing, HTML
// sanitizing, page rendering and the access-token round trip.
import assert from "node:assert";

const { Config } = await import("../src/config.js");
const { MimeParser } = await import("../src/mail/mime.js");
const { EmailHtmlSanitizer } = await import("../src/mail/sanitize.js");
const { renderPage } = await import("../src/ui/page.js");
const { AccessControl } = await import("../src/auth/access.js");
const worker = (await import("../src/index.js")).default;
const { MailboxDO } = await import("../src/index.js");

let passed = 0;
const ok = (name, cond) => { assert.ok(cond, name); passed++; console.log("ok -", name); };

// Config
const cfg = new Config({ DOMAIN: "Example.COM" });
ok("config normalizes the domain", cfg.domain === "example.com");
ok("config defaults to the Durable Object engine only when asked", cfg.defaultEngine === "turso");
ok("config clamps the inbox cap", cfg.maxEmailsPerInbox === 100);

// MIME parsing
const mime = new MimeParser();
const parts = mime.splitHeaderBody("Subject: Hi\r\nFrom: a@b.c\r\n\r\nBody line");
ok("mime splits headers from body", parts.bodyText.includes("Body line"));
const headers = mime.parseHeaders("Subject: =?UTF-8?B?SGVsbG8=?=\r\nFrom: a@b.c");
ok("mime decodes encoded words", headers.subject === "Hello");

// Sanitizer
const dirty = '<p onclick="x()">Hi</p><script>alert(1)</script>';
const clean = new EmailHtmlSanitizer().sanitizeEmailHtml(dirty);
ok("sanitizer strips scripts", !clean.includes("<script"));

// Page
const page = renderPage(cfg);
ok("page renders with the configured domain", page.includes("Temp Mail @example.com"));
ok("page carries no leftover production branding", !page.includes("Bravoduck"));

// Access tokens: sign with ADMIN_KEY, verify round trip, reject tampering
const audit = { async auditTurso() {}, async ipHashOf() { return "ip"; } };
const access = new AccessControl(audit);
const env = { ADMIN_KEY: "operator-secret", ACCESS_KEY: "user-key" };
const exp = Math.floor(Date.now() / 1000) + 3600;
const sig = await access.accessTokenSign(env, exp);
ok("access token verifies", await access.verifyAccessToken(env, exp + "." + sig));
ok("tampered token is rejected", !(await access.verifyAccessToken(env, exp + ".00" + sig.slice(2))));

// Worker shape
ok("worker exports fetch and email handlers", typeof worker.fetch === "function" && typeof worker.email === "function");
ok("MailboxDO is exported for the binding", typeof MailboxDO === "function");

console.log(`\n${passed} smoke tests passed.`);
