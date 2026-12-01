import { HttpError } from "../errors.js";
import { json, readJson } from "../http/responses.js";
import { sha256Hex } from "../utils/crypto.js";

const accessFails = new Map();

export class AccessControl {
  constructor(audit) {
    this.audit = audit;
  }

async accessTokenSign(env, exp) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(String(env.ADMIN_KEY || "")),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("tm-access:" + exp));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async verifyAccessToken(env, token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 2) return false;
  const exp = Number(parts[0]);
  if (!Number.isFinite(exp) || exp <= Math.floor(Date.now() / 1000)) return false;
  const expected = await this.accessTokenSign(env, exp);
  return expected === parts[1];
}

async accessGate(env, request) {
  const direct = request.headers.get("x-access-key") || "";
  if (direct && env.ACCESS_KEY) {
    const given = await sha256Hex(direct);
    const wanted = await sha256Hex(String(env.ACCESS_KEY));
    if (given === wanted) return;
  }
  const token = request.headers.get("x-access-token") || "";
  if (token && env.ADMIN_KEY && (await this.verifyAccessToken(env, token))) return;
  throw new HttpError(403, "access_key_required", "Creating inboxes and deleting emails need the access key.");
}

async handleAccessVerify(request, env, cfg) {
  const ipHash = await this.audit.ipHashOf(request);
  const nowMs = Date.now();
  const rec = accessFails.get(ipHash) || { count: 0, first: 0 };
  if (rec.count >= 5 && nowMs - rec.first < 10 * 60 * 1000) {
    throw new HttpError(429, "too_many_attempts", "Too many wrong keys. Try again in a few minutes.");
  }
  const body = await readJson(request);
  const key = String(body.key || "");
  let ok = false;
  if (key && env.ACCESS_KEY) {
    ok = (await sha256Hex(key)) === (await sha256Hex(String(env.ACCESS_KEY)));
  }
  if (!ok) {
    if (nowMs - rec.first >= 10 * 60 * 1000) {
      rec.count = 0;
      rec.first = nowMs;
    }
    rec.count += 1;
    accessFails.set(ipHash, rec);
    await this.audit.auditTurso(env, "", "access_key_fail", request, ipHash);
    throw new HttpError(403, "invalid_key", "That access key is wrong.");
  }
  accessFails.delete(ipHash);
  const exp = Math.floor(nowMs / 1000) + 24 * 60 * 60;
  const token = exp + "." + (await this.accessTokenSign(env, exp));
  await this.audit.auditTurso(env, "", "access_key_ok", request, ipHash);
  return json({ ok: true, token, expiresAt: new Date(exp * 1000).toISOString() });
}
}
