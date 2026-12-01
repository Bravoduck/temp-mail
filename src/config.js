export const DEFAULT_DOMAIN = "example.com";
export const DEFAULT_FORWARD_TO = "";
export const WORKER_VERSION = "2.0.0";

export function parseBool(value, fallback) {
  if (value === undefined || value === null || value === "") return fallback;
  return /^(1|true|yes|on)$/i.test(String(value));
}

export function toInt(value, fallback) {
  if (value === undefined || value === null || value === "") return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? Math.trunc(number) : fallback;
}

export function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

export function normalizeDomain(value) {
  return String(value || DEFAULT_DOMAIN)
    .toLowerCase()
    .trim()
    .replace(/^@+/, "")
    .replace(/\/$/, "");
}

export class Config {
  constructor(env) {
    Object.assign(this, {
    domain: normalizeDomain(env.DOMAIN || DEFAULT_DOMAIN),
    forwardTo: String(env.FORWARD_TO || DEFAULT_FORWARD_TO || "").trim(),
    forwardEnabled: parseBool(env.FORWARD_ENABLED, true),
    autoCreateOnEmail: parseBool(env.AUTO_CREATE_ON_EMAIL, true),
    maxEmailsPerInbox: clamp(toInt(env.MAX_EMAILS_PER_INBOX, 100), 10, 500),
    maxBodyChars: clamp(toInt(env.MAX_BODY_CHARS, 120000), 20000, 500000),
    maxHtmlChars: clamp(toInt(env.MAX_HTML_CHARS, 450000), 50000, 1000000),
    maxRawChars: clamp(toInt(env.MAX_RAW_CHARS, 1500000), 200000, 5000000),
    defaultEngine: String(env.DEFAULT_ENGINE || "turso").toLowerCase() === "do" ? "do" : "turso",
    emptyTtlHours: clamp(toInt(env.EMPTY_TTL_HOURS, 24), 0, 720)
    });
  }
}
