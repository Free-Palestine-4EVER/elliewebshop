import { COPY } from "./copy";
import type { CopyOverride, Lang } from "./types";

/* i18n.
 *
 * Two things changed from the Python shop's `store.js`, both forced by rendering on a server:
 *
 * 1. NO module-level `lang`. `store.js` kept the current language in a module variable because a
 *    browser tab is one user. A Node process is not: it renders many visitors' pages at once, and
 *    a module-level language would let an Arabic request flip the language of an English one
 *    already mid-render. The language is therefore carried in a per-request object built by
 *    `makeT()` and passed down the tree.
 *
 * 2. NO escaping. `t()` used to run `esc()` over its result because ~200 call sites dropped the
 *    string straight into `innerHTML`, and every one of these strings is admin-editable. JSX
 *    escapes interpolated text by itself, so escaping here as well would double-escape and print
 *    a literal `&amp;` on the page. The XSS hole that `esc()` closed stays closed, because
 *    nothing in this app renders copy through `dangerouslySetInnerHTML`.
 */

export const LANGS: Lang[] = ["en", "ar"];

export function normalizeLang(value: string | undefined | null): Lang {
  return value === "ar" ? "ar" : "en";
}

export type Translate = (key: string, vars?: Record<string, string | number>) => string;

export interface I18n {
  lang: Lang;
  isAr: boolean;
  dir: "rtl" | "ltr";
  t: Translate;
  /** The `_ar` twin rule used by every settings-driven string: `pick(hero, "title")`. */
  pick: (obj: object | undefined | null, key: string) => string;
}

export function makeT(lang: Lang, overrides?: Record<string, CopyOverride> | null): I18n {
  const ov = overrides && typeof overrides === "object" ? overrides : {};

  // Resolution order per key: the owner's override for THIS language, then the shipped string for
  // this language, then English, then the key itself. An override only counts when it is a
  // non-empty string, so clearing a field in admin restores the shipped wording rather than
  // blanking the label — and improving copy.ts still reaches every key nobody has overridden.
  const t: Translate = (key, vars) => {
    const o = ov[key];
    const override = o && typeof o[lang] === "string" ? o[lang]!.trim() : "";
    let s = override || COPY[lang]?.[key] || COPY.en[key] || key;
    if (vars) {
      for (const v of Object.keys(vars)) s = s.replace("{" + v + "}", String(vars[v]));
    }
    return s;
  };

  const isAr = lang === "ar";

  const pick: I18n["pick"] = (obj, key) => {
    if (!obj) return "";
    const rec = obj as Record<string, unknown>;
    const ar = rec[key + "_ar"];
    if (isAr && typeof ar === "string" && ar) return ar;
    const en = rec[key];
    return typeof en === "string" ? en : "";
  };

  return { lang, isAr, dir: isAr ? "rtl" : "ltr", t, pick };
}

/** The four interpolated strings, and the tokens each one must keep. Read from the catalogue at
 *  call time rather than hardcoded, so a new `{placeholder}` is protected the day it is written.
 *  See `validateCopy()` in lib/validate-copy.ts — dropping `{n}` from `trust_del_t` silently
 *  deletes the delivery threshold from the page with no visible error. */
export function requiredTokens(key: string, lang: Lang): string[] {
  const shipped = COPY[lang]?.[key];
  if (typeof shipped !== "string") return [];
  return [...shipped.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
}
