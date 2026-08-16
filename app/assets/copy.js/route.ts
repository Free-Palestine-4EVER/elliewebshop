import { COPY } from "@/lib/copy";

/* `/assets/copy.js`, generated from lib/copy.ts.
 *
 * The admin page is served unchanged from /public and still loads this file with a plain
 * <script src>. Rather than keep a second copy of the 133-key catalogue on disk for it — which
 * would drift from the storefront's within a week, and the whole point of copy.ts is that the
 * shop, the admin and the save logic share ONE table — the file is generated from the module the
 * storefront itself renders from.
 */

export const dynamic = "force-static";

export function GET() {
  return new Response(`window.ELLIE_COPY = ${JSON.stringify(COPY)};\n`, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
