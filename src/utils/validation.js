import { HttpError } from "../errors.js";
import { normalizeDomain, DEFAULT_DOMAIN } from "../config.js";

export const RESERVED_USERNAMES = new Set([
  "admin",
  "administrator",
  "api",
  "app",
  "abuse",
  "billing",
  "contact",
  "help",
  "hostmaster",
  "info",
  "mail",
  "mailer-daemon",
  "no-reply",
  "noreply",
  "postmaster",
  "privacy",
  "root",
  "security",
  "support",
  "webmaster",
  "www"
]);

export function normalizeUsername(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/@.*/, "")
    .replace(/[^a-z0-9._-]/g, "")
    .replace(/^[._-]+/, "")
    .slice(0, 64);
}

export function parseMailboxInput(value, cfg) {
  const raw = String(value || "").toLowerCase().trim();
  if (!raw) return "";

  if (raw.includes("@")) {
    const parts = raw.split("@");
    const domain = normalizeDomain(cfg && cfg.domain ? cfg.domain : DEFAULT_DOMAIN).replace(/\.+$/, "");
    const inputDomain = normalizeDomain(parts.slice(1).join("@")).replace(/\.+$/, "");

    if (parts.length !== 2 || !parts[0] || !inputDomain) {
      throw new HttpError(400, "invalid_username", "Use a username or a valid email address.");
    }

    if (inputDomain !== domain) {
      throw new HttpError(400, "invalid_domain", "Use a username or an address ending in @" + domain + ".");
    }

    return normalizeUsername(parts[0]);
  }

  return normalizeUsername(raw);
}

export function isValidUsername(username) {
  return /^[a-z0-9][a-z0-9._-]{1,63}$/.test(username) && !RESERVED_USERNAMES.has(username);
}

export function validateUsername(username, cfg) {
  const cleanUsername = parseMailboxInput(username, cfg);
  if (!cleanUsername || !isValidUsername(cleanUsername)) {
    throw new HttpError(400, "invalid_username", "Username is invalid or reserved.");
  }
  return cleanUsername;
}
