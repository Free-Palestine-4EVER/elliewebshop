/* Responsive images without touching the markup.
 *
 * THE PROBLEM THIS SOLVES
 * -----------------------
 * Every product photograph on the old shop was a hotlinked full-size JPEG on ellie-lubb.web.app,
 * ~120 KB each, served at whatever size the browser happened to need — a 96px cart thumbnail and
 * a 900px product hero downloaded the identical file. No WebP, no AVIF, no srcset, and a one-hour
 * cache. That is the "photos slow" complaint, and it is most of it.
 *
 * WHY NOT <Image> FROM next/image
 * -------------------------------
 * `next/image` is the usual answer, but it injects its own wrapper markup and inline positioning,
 * and the design here is frozen: `store.css` styles `.card .img img`, `.mega .mp-img img` and two
 * dozen more selectors that all assume a bare `<img>`. Swapping in a component that renders
 * something else would mean rewriting the stylesheet, which is exactly what "don't change the
 * design" rules out.
 *
 * So this builds the `src`/`srcSet` pair by hand against Next's own optimizer endpoint. The DOM
 * stays a plain `<img>` — every existing CSS rule keeps applying, byte for byte — and the browser
 * still gets AVIF/WebP at the right size for its viewport and DPR. The optimizer also caches the
 * result at the edge with a long TTL, which fixes the one-hour `max-age` at the same time.
 */

/** Must stay in sync with `images.deviceSizes` + `images.imageSizes` in next.config.ts: the
 *  optimizer rejects any width that is not in one of those two lists. */
const WIDTHS = [64, 96, 128, 256, 384, 512, 640, 750, 828, 1080, 1200, 1920];

/** Next 16 restricts the optimizer to the qualities listed in `images.qualities`, which defaults
 *  to exactly `[75]`; anything else is coerced to the nearest allowed value. Staying on 75 keeps
 *  that config empty rather than adding a knob to hold one number. */
const QUALITY = 75;

function isOptimizable(src: string): boolean {
  if (!src) return false;
  if (src.startsWith("data:") || src.startsWith("blob:")) return false;
  // SVG is already resolution-independent, and Next refuses to run it through the optimizer
  // without `dangerouslyAllowSVG` — which this app deliberately does not set, because product
  // artwork is admin-uploadable and an SVG is a script-execution vector.
  if (/\.svg($|\?)/i.test(src)) return false;
  return true;
}

export interface Optimized {
  src: string;
  srcSet?: string;
  sizes?: string;
}

/**
 * @param src   the stored image URL (remote catalog photo, or a local /assets path)
 * @param sizes the CSS `sizes` attribute — what width this image occupies at each breakpoint.
 *              Getting this roughly right is what decides which file the browser picks, so every
 *              call site passes the real layout width rather than a guess.
 * @param max   the largest width worth generating for this slot; nothing above it is emitted.
 */
export function optimized(src: string, sizes: string, max = 1200): Optimized {
  if (!isOptimizable(src)) return { src };
  const widths = WIDTHS.filter((w) => w <= max);
  if (!widths.includes(max) && max <= WIDTHS[WIDTHS.length - 1]) {
    const next = WIDTHS.find((w) => w > max);
    if (next) widths.push(next);
  }
  const url = (w: number) =>
    `/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=${QUALITY}`;
  return {
    src: url(widths[widths.length - 1]),
    srcSet: widths.map((w) => `${url(w)} ${w}w`).join(", "),
    sizes,
  };
}

/** Layout widths for the slots that repeat across the site, so the numbers live in one place and
 *  a card that changes size cannot silently keep requesting the old width. */
export const SIZES = {
  /** Product grid: 2-up on a phone, 3-up on a tablet, 4-up on a wide screen. */
  card: "(max-width: 560px) 45vw, (max-width: 900px) 30vw, 260px",
  /** The 21:9 / 4:5 homepage hero. Full-bleed at every width. */
  hero: "100vw",
  /** Category tiles and shelf spotlights. */
  tile: "(max-width: 700px) 30vw, 220px",
  shelf: "(max-width: 900px) 100vw, 380px",
  /** Mega-menu picks and drawer rows — small, fixed. */
  thumb: "96px",
  /** The product page's main photograph. */
  product: "(max-width: 900px) 100vw, 560px",
  /** Cart line items. */
  line: "88px",
  /** Bundles, steps, review pets, empty states. */
  bundle: "(max-width: 900px) 90vw, 320px",
  step: "(max-width: 900px) 90vw, 300px",
  avatar: "48px",
  empty: "(max-width: 600px) 70vw, 280px",
  icon: "48px",
} as const;
