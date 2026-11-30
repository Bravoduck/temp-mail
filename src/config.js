/**
 * Runtime configuration for Temp Mail.
 *
 * Every value can be overridden through Worker environment variables or
 * secrets. The defaults below are safe placeholders for a fresh deployment.
 */
export const DEFAULT_DOMAIN = "example.com";
export const DEFAULT_FORWARD_TO = "";

export function parseBool(value, fallback) {
  if (value === undefined || value === null || value === "") return fallback;
  return /^(1|true|yes|on)$/i.test(String(value));
}

export function toInt(value, fallback) {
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

/**
 * Immutable view of the effective configuration for one request.
 */
export class Config {
  constructor(env = {}) {
    this.domain = normalizeDomain(env.DOMAIN || DEFAULT_DOMAIN);
    this.forwardTo = String(env.FORWARD_TO || DEFAULT_FORWARD_TO || "").trim();
    this.forwardEnabled = parseBool(env.FORWARD_ENABLED, true);
    this.autoCreateOnEmail = parseBool(env.AUTO_CREATE_ON_EMAIL, true);
    this.maxEmailsPerInbox = clamp(toInt(env.MAX_EMAILS_PER_INBOX, 100), 10, 500);
    this.maxBodyChars = clamp(toInt(env.MAX_BODY_CHARS, 120000), 20000, 500000);
    this.maxHtmlChars = clamp(toInt(env.MAX_HTML_CHARS, 450000), 50000, 1000000);
    this.maxRawChars = clamp(toInt(env.MAX_RAW_CHARS, 1500000), 200000, 5000000);
  }

  static fromEnv(env) {
    return new Config(env);
  }
}
