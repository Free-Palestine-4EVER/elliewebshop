import { COPY } from "./copy";
import type { CopyOverride, Lang } from "./types";

/* Placeholder validation, enforced on the SERVER.
 *
 * The admin blocks an edit that drops `{n}` / `{total}` / `{alias}`, but that guard is client-side:
 * a direct `PUT /api/admin/settings` was verified to accept and store "Free delivery over JD",
 * which silently deletes the threshold from the trust strip with no visible error anywhere.
 *
 * Two decisions carried over from the Python implementation, both deliberate:
 *
 * 1. The required tokens are READ OUT OF THE CATALOGUE at request time, not hardcoded, so a new
 *    interpolated string is protected the day it is written.
 *
 * 2. They are tracked PER LANGUAGE, each compared against its own shipped string, never unioned
 *    across languages. Unioning looks equivalent today, because all four interpolated strings
 *    carry the same tokens in English and Arabic — but it bakes in a false rejection the moment an
 *    Arabic phrasing legitimately drops one, and the owner would then have no way to save a correct
 *    translation. The general lesson, for any validator built from a default table: check each
 *    variant against its OWN default, or the guard becomes the failure it exists to prevent.
 *
 * Parsing failure falls open on purpose: refusing every settings save because a regex drifted would
 * be far worse than the edge this closes.
 */

const LANGS: Lang[] = ["en", "ar"];

function tokensOf(s: string): string[] {
  return [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
}

/** Returns an error message naming the key, the language and the missing token, or null if the
 *  overrides are fine. */
export function validateCopy(copy: Record<string, CopyOverride> | undefined): string | null {
  if (!copy || typeof copy !== "object") return null;

  try {
    for (const [key, override] of Object.entries(copy)) {
      if (!override || typeof override !== "object") continue;
      for (const lang of LANGS) {
        const value = override[lang];
        if (typeof value !== "string" || !value.trim()) continue; // cleared → falls back to shipped

        const shipped = COPY[lang]?.[key];
        if (typeof shipped !== "string") continue;

        for (const token of tokensOf(shipped)) {
          if (!value.includes("{" + token + "}")) {
            return `"${key}" (${lang}) must keep {${token}} — without it the value it stands for disappears from the page.`;
          }
        }
      }
    }
  } catch {
    return null; // fall open
  }
  return null;
}
