import type { Media, Product } from "./types";

/* Artwork: the shipped picture defaults, the 16px icon set, and the drawn fallback for a product
 * with no photograph. Ported from store.js unchanged — this is design, and the design is frozen.
 */

/** An empty cart, a search that found nothing and the tracking form were a lone emoji on white,
 *  which is exactly where a shop looks abandoned. These are the same felted-wool photographs as
 *  the rest of the site. */
export const ART_DEFAULTS = {
  emptyCart: "/assets/brand/wool/empty-cart-v2.avif",
  noResults: "/assets/brand/wool/no-results-v2.avif",
  track: "/assets/brand/wool/step-3-v2.avif",
  ordered: "/assets/brand/wool/ordered-v2.avif",
} as const;

/** Same rule as the copy: an override only counts when it holds a value, so emptying the field in
 *  admin falls back to the shipped picture rather than leaving a hole. */
export function art(media: Media | undefined, key: keyof typeof ART_DEFAULTS): string {
  const v = media?.[key];
  return (typeof v === "string" && v.trim()) || ART_DEFAULTS[key];
}

/** The three CSS-background pictures, as a `:root` declaration string. Empty when nothing is
 *  overridden, which leaves the `var(--art-*, url(<shipped>))` fallbacks in store.css intact. */
export function mediaCssVars(media: Media | undefined): string {
  const pairs: [string, string | undefined][] = [
    ["--art-footer-wide", media?.footerWide],
    ["--art-footer-tall", media?.footerTall],
    ["--art-strip", media?.strip],
  ];
  return pairs
    .filter(([, url]) => url && String(url).trim())
    .map(([name, url]) => `${name}:url("${String(url).replace(/"/g, "%22")}")`)
    .join(";");
}

// ── the icon set ─────────────────────────────────────────────────────────────────────────────
// 16px line icons, one stroke weight, currentColor. Deliberately tiny and boring: they are
// wayfinding, not decoration, and the photography is what carries the character here.

const ICON_PATHS: Record<string, React.ReactNode> = {
  cart: (
    <>
      <path d="M2.5 3h2l1.9 8.6a1.4 1.4 0 0 0 1.4 1.1h6.1a1.4 1.4 0 0 0 1.4-1.1L17 6.2H5.4" />
      <circle cx="8" cy="16.4" r="1.1" />
      <circle cx="14.4" cy="16.4" r="1.1" />
    </>
  ),
  box: (
    <>
      <path d="M3.2 6.2 10 2.8l6.8 3.4v7.6L10 17.2l-6.8-3.4z" />
      <path d="M3.2 6.2 10 9.6l6.8-3.4M10 9.6v7.6" />
    </>
  ),
  chat: <path d="M17 9.4c0 3.3-3.1 6-7 6-.9 0-1.7-.1-2.5-.4L3.2 16.4l1.2-3.4A5.7 5.7 0 0 1 3 9.4c0-3.3 3.1-6 7-6s7 2.7 7 6z" />,
  spark: (
    <>
      <path d="M10 2.6c.4 2.7 1.3 4.2 3.4 5.1-2.1.9-3 2.4-3.4 5.1-.4-2.7-1.3-4.2-3.4-5.1 2.1-.9 3-2.4 3.4-5.1z" />
      <path d="M15.4 12.2c.2 1.4.7 2.1 1.8 2.6-1.1.5-1.6 1.2-1.8 2.6-.2-1.4-.7-2.1-1.8-2.6 1.1-.5 1.6-1.2 1.8-2.6z" />
    </>
  ),
  phone: <path d="M6.4 3.4 8 6.6 6.4 8.2a9.4 9.4 0 0 0 5.4 5.4l1.6-1.6 3.2 1.6v2.6c0 .6-.5 1-1.1 1C8.7 16.8 3.2 11.3 3.2 4.5c0-.6.4-1.1 1-1.1z" />,
};

export function Icon({ name, size = 17 }: { name: keyof typeof ICON_PATHS | string; size?: number }) {
  return (
    <svg
      className="ic"
      viewBox="0 0 20 20"
      width={size}
      height={size}
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

// ── drawn fallback art ───────────────────────────────────────────────────────────────────────
//
// A product with no photograph used to render an empty box. 126 of the 240 products have no
// photography yet, so on a busy category page these drawn tiles sit directly beside real packshots
// shot on #E4E3F4. Keeping the gradients inside that same lavender-to-oatmeal range is what makes
// a half-photographed shelf read as one deliberate set rather than two.
//
// Mirrors the same idea in the iOS app (AnaEllie/Components/ProductArt.swift).

const ART_BANDS: [string, string][] = [
  ["#EFEDF8", "#D9D4EA"], ["#F2F0F9", "#DFDAEE"], ["#EDEBF6", "#D2CCE4"],
  ["#F4F0E9", "#E2D8C3"], ["#EFEDF5", "#D6D0E6"], ["#F2EEE6", "#DFD5C4"],
  ["#EEECF7", "#D5CFE8"], ["#F1EFF8", "#DCD6EC"],
];

const ART_GLYPH: Record<string, string> = {
  food: "M20 34h24a6 6 0 0 1-6 6H26a6 6 0 0 1-6-6zm2-6c0-6 4-10 10-10s10 4 10 10z",
  treats: "M22 26c0-4 3-7 7-7h6c4 0 7 3 7 7v12c0 4-3 7-7 7h-6c-4 0-7-3-7-7z",
  toys: "M32 18a14 14 0 1 0 0 28 14 14 0 0 0 0-28zm0 8a6 6 0 1 1 0 12 6 6 0 0 1 0-12z",
  accessories: "M32 18a14 14 0 1 0 0 28 14 14 0 0 0 0-28zm0 5a9 9 0 1 1 0 18 9 9 0 0 1 0-18z",
  grooming: "M24 20l16 24M40 20L24 44",
  health: "M28 20h8v8h8v8h-8v8h-8v-8h-8v-8h8z",
  litter: "M20 28h24v16a4 4 0 0 1-4 4H24a4 4 0 0 1-4-4z",
  birdSupplies: "M26 24c8 0 14 5 14 12 0 4-3 8-8 8s-10-4-10-10c0-5 2-10 4-10z",
  apparel: "M24 22l8-4 8 4 4 6-5 3v15H25V31l-5-3z",
  drinkware: "M24 22h14v18a6 6 0 0 1-6 6h-2a6 6 0 0 1-6-6zm14 4h4a4 4 0 0 1 0 8h-4",
  bags: "M22 26h20v18a4 4 0 0 1-4 4H26a4 4 0 0 1-4-4zm6 0v-4a4 4 0 0 1 8 0v4",
  digitalGoods: "M22 20h20v24H22zM26 26h12M26 32h12M26 38h8",
};

const ART_FALLBACK = "M26 30a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm12 0a4 4 0 1 1 0-8 4 4 0 0 1 0 8zM22 42a10 10 0 0 1 20 0z";

export function FallbackArt({ product }: { product: Product }) {
  const idx = product.paletteIndex || 0;
  const band = ART_BANDS[idx % ART_BANDS.length];
  const path = ART_GLYPH[product.category || ""] || ART_FALLBACK;
  const stroke = /M\d+ \d+l/.test(path) || product.category === "grooming";
  // The gradient id must be unique per product, not per palette index: two products sharing an
  // index render two <defs> with the same id on one page, and every later one resolves to the
  // first — which is only visible when their bands differ, i.e. never in testing and always in
  // production. Keyed by the product id instead.
  const gid = `g-${product.id}`;
  return (
    <svg className="art" viewBox="0 0 64 64" role="img" aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={band[0]} />
          <stop offset="100%" stopColor={band[1]} />
        </linearGradient>
      </defs>
      <rect width="64" height="64" fill={`url(#${gid})`} />
      <path
        d={path}
        fill={stroke ? "none" : "#4A3F5C"}
        stroke={stroke ? "#4A3F5C" : "none"}
        strokeWidth={3}
        strokeLinecap="round"
        opacity={0.34}
      />
    </svg>
  );
}
