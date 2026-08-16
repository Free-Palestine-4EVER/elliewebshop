import RAW_MANIFEST from "./image-manifest.json";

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
 * `next/image` injects its own wrapper markup and inline positioning, and the design here is
 * frozen: `store.css` styles `.card .img img`, `.mega .mp-img img` and two dozen more selectors
 * that all assume a bare `<img>`. So this builds the `src`/`srcSet` pair by hand and the DOM stays
 * a plain `<img>` — every existing CSS rule keeps applying, byte for byte.
 *
 * WHY THE VARIANTS ARE PRE-GENERATED
 * ----------------------------------
 * Routing through Next's optimizer at request time was still slow, and measuring said why: the
 * first request for a given photo cost ~0.76s fetching the source from ellie-lubb.web.app plus
 * ~0.7s encoding it. Every photo pays that once, and because the grid lazy-loads, it is paid while
 * the customer is scrolling — so pictures trickled in one at a time. Moving to WebP would only have
 * halved the encode and done nothing about the network hop.
 *
 * The source images never change (their filenames are content-addressed, and this project's own
 * convention is to rename rather than overwrite), so the work does not belong at request time at
 * all. `scripts/prebuild-images.mjs` does it ONCE, offline, and writes plain files to `public/img/`.
 * At runtime this is a hash lookup and a static file — no fetch, no encode, no optimizer.
 *
 * Anything NOT pre-generated — a photograph uploaded from the admin after the last build — falls
 * back to the runtime optimizer automatically, so the shop never shows a broken image.
 */

/** Widths generated offline. Must match LADDER in scripts/prebuild-images.mjs. */
export const LADDER = [128, 256, 384, 512, 768, 1080, 1600] as const;

/** Widths the RUNTIME optimizer may be asked for. Must stay in sync with `images.deviceSizes` +
 *  `images.imageSizes` in next.config.ts: the optimizer 400s on any width not in one of those. */
const RUNTIME_WIDTHS = [64, 96, 128, 256, 384, 512, 640, 750, 828, 1080, 1200, 1920];

/** Next 16 restricts the optimizer to `images.qualities`, which defaults to exactly `[75]`;
 *  anything else is coerced. Staying on 75 keeps that config empty. */
const QUALITY = 75;

/* A tiny, dependency-free hash that runs identically on the server and in the browser.
 *
 * It exists so the manifest can be keyed by a short string instead of by full URLs. Keying by URL
 * would put ~90 KB of catalog URLs into the client bundle, which is exactly the kind of weight this
 * whole change is trying to remove. Two djb2 passes with different seeds, concatenated, give 64
 * bits — enough that a collision across ~1,000 images is not a practical concern. */
function hash(str: string): string {
  let a = 5381;
  let b = 52711;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    a = (a * 33) ^ c;
    b = (b * 31) ^ c;
  }
  return ((a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0"));
}

export const imageKey = hash;

/** `{ hash: bitmask of LADDER indices generated }`
 *
 *  Unwrapped defensively. Depending on the bundler and the interop settings in play, a JSON import
 *  arrives either as the object itself or as a module namespace with the object under `default`.
 *  Getting that wrong does not throw — every lookup just returns undefined and every image quietly
 *  falls back to the slow runtime path, which is exactly the bug this file exists to remove, and it
 *  is invisible unless you count the URLs in the served HTML. */
const manifest = ((RAW_MANIFEST as { default?: Record<string, number> }).default ??
  RAW_MANIFEST) as Record<string, number>;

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
 *              This is what decides which file the browser actually picks, so every call site
 *              passes its real layout width rather than a guess.
 * @param max   the largest width worth serving in this slot; nothing above it is emitted.
 */
export function optimized(src: string, sizes: string, max = 1200): Optimized {
  if (!isOptimizable(src)) return { src };

  const key = hash(src);
  const mask = manifest[key];

  if (mask) {
    // Pre-generated: static files, no work at request time.
    const widths = LADDER.filter((w, i) => mask & (1 << i)).filter((w) => w <= max);
    // Always keep at least the smallest generated width, so a slot with a `max` below the whole
    // ladder (a 48px trust icon, say) still gets a file rather than an empty srcSet.
    const chosen = widths.length ? widths : [LADDER.filter((_, i) => mask & (1 << i))[0]];
    const url = (w: number) => `/img/${key}-${w}.avif`;
    return {
      src: url(chosen[chosen.length - 1]),
      srcSet: chosen.map((w) => `${url(w)} ${w}w`).join(", "),
      sizes,
    };
  }

  // Not pre-generated — an admin upload newer than the last build. The runtime optimizer handles
  // it, at the cost of one slow first request.
  const widths = RUNTIME_WIDTHS.filter((w) => w <= max);
  const url = (w: number) => `/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=${QUALITY}`;
  return {
    src: url(widths[widths.length - 1] ?? RUNTIME_WIDTHS[0]),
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
