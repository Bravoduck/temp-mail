import { sha256Hex } from "../utils/crypto.js";
import { nowIso } from "../utils/common.js";

export class AuditLog {
async ipHashOf(request) {
  const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "";
  if (!ip) return "";
  const digest = await sha256Hex("tm-ip:" + ip);
  return digest.slice(0, 16);
}

async auditTurso(env, username, action, request, detail) {
  try {
    await env.DB.prepare(`
      INSERT INTO audit_log (username, action, at, ip_hash, detail)
      VALUES (?, ?, ?, ?, ?)
    `).bind(username || "", action, nowIso(), await this.ipHashOf(request), String(detail || "").slice(0, 500)).run();
  } catch (_) {}
}
}
