import { HOME_DEFAULTS } from "@/lib/home-defaults";

/* `/assets/home-defaults.js`, generated from lib/home-defaults.ts — see the sibling copy.js route
 * for why this is generated rather than a second file on disk. The admin prefills its editors from
 * these values so the owner edits the words that are actually on the page. */

export const dynamic = "force-static";

export function GET() {
  return new Response(`window.ELLIE_HOME_DEFAULTS = ${JSON.stringify(HOME_DEFAULTS)};\n`, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
