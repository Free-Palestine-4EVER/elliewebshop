"use client";

import { LANG_COOKIE } from "@/lib/constants";
import type { Lang } from "@/lib/types";

/* The EN ⇄ عربي switch.
 *
 * The language moved from localStorage to a cookie because the server renders the page and has to
 * know the language before the first byte — see lib/constants.ts. A full reload rather than a
 * router refresh is deliberate: switching language also flips `dir` on <html>, and letting the
 * document re-render from scratch in the new direction is both simpler and visibly cleaner than
 * relaying out the existing tree.
 */
export default function LangToggle({
  lang,
  label,
  className = "chip",
}: {
  lang: Lang;
  label: string;
  className?: string;
}) {
  const next: Lang = lang === "ar" ? "en" : "ar";
  return (
    <button
      className={className}
      type="button"
      onClick={() => {
        document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
        location.reload();
      }}
    >
      {label}
    </button>
  );
}
