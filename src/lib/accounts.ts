/**
 * Rules for personal accounts and ministry requests, shared by forms and
 * Server Actions. The database enforces the same rules (see the
 * accounts_and_claiming migration); these give friendly messages first.
 */

export const MIN_AGE = 13;
export const HANDLE_PATTERN = /^[a-z0-9_]{3,30}$/;

/** Lower case, spaces and dashes to underscores, other characters dropped. */
export function normalizeHandle(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@/, "")
    .replace(/[\s-]+/g, "_")
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 30);
}

export function handleProblem(handle: string): string | null {
  if (handle.length < 3) return "Handles need at least 3 characters.";
  if (!HANDLE_PATTERN.test(handle)) return "Use letters, numbers and underscores only.";
  return null;
}

/** A starting handle from a display name, e.g. "Grace O. Ade" -> "grace_o_ade". */
export function suggestHandle(name: string): string {
  return normalizeHandle(name).replace(/_+/g, "_").replace(/^_|_$/g, "");
}

/** Age in whole years on `today` for a YYYY-MM-DD date of birth, or null if invalid. */
export function ageOn(bornOn: string, today: Date = new Date()): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(bornOn);
  if (!match) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const born = new Date(Date.UTC(y, m - 1, d));
  if (born.getUTCFullYear() !== y || born.getUTCMonth() !== m - 1 || born.getUTCDate() !== d) return null;
  if (y < 1900 || born.getTime() > today.getTime()) return null;
  let age = today.getUTCFullYear() - y;
  const beforeBirthday =
    today.getUTCMonth() < m - 1 || (today.getUTCMonth() === m - 1 && today.getUTCDate() < d);
  if (beforeBirthday) age -= 1;
  return age;
}

export function birthDateProblem(bornOn: string, today: Date = new Date()): string | null {
  const age = ageOn(bornOn, today);
  if (age === null) return "Enter your date of birth.";
  if (age < MIN_AGE) return `You need to be ${MIN_AGE} or older to create an account.`;
  return null;
}

/** A website as https://..., or null when blank. Throws on something that is not a web address. */
export function normalizeWebsite(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  const url = new URL(withScheme);
  if (!url.hostname.includes(".")) throw new Error("Enter the ministry's website, like gracechurch.org.");
  return url.toString().replace(/\/$/, "");
}

/** The registrable part of a host, roughly: "www.church.org.uk" stays "church.org.uk", "www.grace.org" -> "grace.org". */
function baseDomain(host: string): string {
  return host.toLowerCase().replace(/^www\./, "");
}

/**
 * True when an account email is at the ministry's website domain (or a
 * subdomain of it): a strong hint for reviewers that the claimant works there.
 */
export function emailMatchesWebsite(email: string | null | undefined, website: string | null | undefined): boolean {
  if (!email || !website) return false;
  const at = email.lastIndexOf("@");
  if (at < 0) return false;
  let host: string;
  try {
    host = baseDomain(new URL(website).hostname);
  } catch {
    return false;
  }
  const emailDomain = email.slice(at + 1).toLowerCase();
  return emailDomain === host || emailDomain.endsWith(`.${host}`);
}

/** Only same-site paths, never "//evil.com" or absolute URLs. */
export function safeNext(next: string | null | undefined, fallback = "/account"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
