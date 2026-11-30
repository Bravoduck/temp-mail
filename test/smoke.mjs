// Smoke test: drives the Worker through its main flows against an
// in-memory SQLite database exposed through a D1-shaped mock.
// Requires Node 22.5 or newer (node:sqlite). Run with: node test/smoke.mjs
import { DatabaseSync } from "node:sqlite";
import worker from "../src/index.js";

class D1Mock {
  constructor() { this.db = new DatabaseSync(":memory:"); }
  prepare(sql) {
    const self = this;
    return {
      _params: [],
      bind(...params) { this._params = params.map(v => (v === undefined ? null : v)); return this; },
      async run() { self.db.prepare(sql).run(...this._params); return { success: true, meta: {} }; },
      async first() { const row = self.db.prepare(sql).get(...this._params); return row === undefined ? null : row; },
      async all() { return { results: self.db.prepare(sql).all(...this._params), success: true, meta: {} }; },
    };
  }
}

const MIME = [
  "From: Alice Example <alice@example.org>",
  "To: tester@example.com",
  "Subject: =?UTF-8?B?SGVsbG8gVGVzdGVyIC0gY29kZSA0MjQy?=",
  "Date: Sun, 30 Nov 2026 02:00:00 +0000",
  "MIME-Version: 1.0",
  'Content-Type: multipart/alternative; boundary="BOUND42"',
  "",
  "--BOUND42",
  'Content-Type: text/plain; charset="UTF-8"',
  "Content-Transfer-Encoding: base64",
  "",
  "SGVsbG8sIHlvdXIgdGVtcG9yYXJ5IGNvZGUgaXMgNDI0Mi4K",
  "--BOUND42",
  'Content-Type: text/html; charset="UTF-8"',
  "Content-Transfer-Encoding: base64",
  "",
  "PHA+SGVsbG8sIHlvdXIgdGVtcG9yYXJ5IGNvZGUgaXMgNDI0Mi48L3A+",
  "--BOUND42--",
  "",
].join("\r\n");

let failures = 0;
function check(name, condition) {
  console.log((condition ? "PASS" : "FAIL") + "  " + name);
  if (!condition) failures++;
}

const env = { DB: new D1Mock(), DOMAIN: "example.com", FORWARD_ENABLED: "false" };

let res = await worker.fetch(new Request("https://mail.example/healthz"), env, {});
check("health check returns ok", res.status === 200 && (await res.json()).ok === true);

res = await worker.fetch(new Request("https://mail.example/"), env, {});
check("web client is served", res.status === 200 && (await res.text()).includes("example.com"));

res = await worker.fetch(new Request("https://mail.example/api/mailbox", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "tester" }),
}), env, {});
check("mailbox creation returns 201", res.status === 201 && (await res.json()).ok === true);

res = await worker.fetch(new Request("https://mail.example/api/mailbox", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}),
}), env, {});
const randomBody = await res.json();
check("random mailbox creation returns 201 with a username", res.status === 201 && randomBody.ok === true && typeof randomBody.username === "string");

await worker.email({
  from: "alice@example.org",
  to: "tester@example.com",
  headers: new Headers({ from: "Alice Example <alice@example.org>", to: "tester@example.com" }),
  raw: MIME,
  forward: async () => {},
  setReject: () => {},
}, env, {});

res = await worker.fetch(new Request("https://mail.example/api/emails?username=tester"), env, {});
const list = await res.json();
check("inbound message is stored and listed", list.ok === true && list.count === 1 && list.emails[0].snippet.includes("4242"));

const id = list.emails[0].id;
res = await worker.fetch(new Request("https://mail.example/api/email?username=tester&id=" + encodeURIComponent(id)), env, {});
const one = await res.json();
check("message body and decoded subject are readable", one.ok === true && one.email.body.includes("4242") && one.email.headers.subject.includes("Hello Tester"));

res = await worker.fetch(new Request("https://mail.example/api/emails/delete-all", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "tester" }),
}), env, {});
check("delete-all empties the inbox", res.status === 200 && (await res.json()).deleted === 1);

console.log(failures === 0 ? "\nAll smoke tests passed." : "\n" + failures + " smoke test(s) failed.");
process.exit(failures === 0 ? 0 : 1);
