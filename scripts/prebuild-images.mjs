#!/usr/bin/env node
/* Pre-generate every image variant the shop serves.
 *
 * WHY
 * ---
 * Routing photographs through Next's image optimizer at request time was measured at ~0.76s to
 * fetch the source from ellie-lubb.web.app plus ~0.7s to encode it — per photograph, on first
 * view. Because the product grid lazy-loads, that cost is paid while the customer is scrolling, so
 * pictures appeared one at a time. Switching to WebP would only have halved the encode half and
 * done nothing about the network hop.
 *
 * The sources never change: filenames are content-addressed, and this project's convention is to
 * rename rather than overwrite an image. So the work does not belong at request time at all. This
 * does it once and writes plain files to `public/img/`, which are then served as static assets.
 *
 * Run it whenever the catalog gains photography:
 *   node scripts/prebuild-images.mjs
 *
 * It skips variants that already exist, so re-running is cheap.
 */

import { mkdir, writeFile, readFile, access } from "node:fs/promises";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(root, "public", "img");
const MANIFEST = join(root, "lib", "image-manifest.json");

/** Must match LADDER in lib/img.ts. */
const LADDER = [128, 256, 384, 512, 768, 1080, 1600];

/** Same two-pass djb2 as lib/img.ts — the filename must be derivable in the browser without
 *  shipping a table of URLs. */
function hash(str) {
  let a = 5381;
  let b = 52711;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    a = (a * 33) ^ c;
    b = (b * 31) ^ c;
  }
  return (a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0");
}

// ── collect every image the shop can render ──────────────────────────────────────────────────

const urls = new Set();
const add = (u) => {
  if (typeof u === "string" && u.trim() && !u.startsWith("data:") && !/\.svg($|\?)/i.test(u)) {
    urls.add(u.trim());
  }
};

/** Walk any structure and collect anything that looks like an image path. Deliberately broad: the
 *  settings document is user-editable and grows new picture fields over time, and a missed field
 *  means that picture silently falls back to the slow path. */
function walk(node) {
  if (!node) return;
  if (typeof node === "string") {
    if (/^(https?:)?\/\/|^\//.test(node) && /\.(jpe?g|png|webp|avif|gif)($|\?)/i.test(node)) add(node);
    return;
  }
  if (Array.isArray(node)) return node.forEach(walk);
  if (typeof node === "object") return Object.values(node).forEach(walk);
}

const readJson = async (p) => JSON.parse(await readFile(p, "utf8"));

walk(await readJson(join(root, "seed", "products.json")));
walk(await readJson(join(root, "seed", "settings.json")));
walk(await readJson(join(root, "seed", "categories.json")));

// home-defaults.ts is TypeScript, so it is scraped rather than imported — this script has no
// TS pipeline and adding one for a list of ~15 filenames would not pay for itself.
const homeDefaults = await readFile(join(root, "lib", "home-defaults.ts"), "utf8");
for (const m of homeDefaults.matchAll(/"(\/assets\/[^"]+\.(?:jpe?g|png|webp|avif|gif))"/gi)) add(m[1]);

// The shipped empty-state and icon artwork lives in lib/art.tsx.
const artSrc = await readFile(join(root, "lib", "art.tsx"), "utf8");
for (const m of artSrc.matchAll(/"(\/assets\/[^"]+\.(?:jpe?g|png|webp|avif|gif))"/gi)) add(m[1]);

// The LIVE catalog, which is the set that actually matters — the seed is a snapshot and the shop
// reads products straight from Firestore. Public read, no credentials needed.
try {
  const base = "https://firestore.googleapis.com/v1/projects/ellie-lubb/databases/(default)/documents";
  let page;
  let n = 0;
  do {
    const q = new URLSearchParams({ pageSize: "300" });
    if (page) q.set("pageToken", page);
    const r = await fetch(`${base}/catalog/products/items?${q}`);
    if (!r.ok) throw new Error(`${r.status}`);
    const payload = await r.json();
    for (const doc of payload.documents || []) {
      for (const v of doc.fields?.imageURLs?.arrayValue?.values || []) add(v.stringValue);
      for (const v of doc.fields?.variants?.arrayValue?.values || []) {
        add(v.mapValue?.fields?.imageURL?.stringValue);
      }
      n++;
    }
    page = payload.nextPageToken;
  } while (page);
  console.log(`live catalog: ${n} products scanned`);
} catch (e) {
  console.warn(`live catalog unreachable (${e.message}) — using the bundled snapshot only`);
}

console.log(`${urls.size} distinct images to prepare\n`);

// ── generate ─────────────────────────────────────────────────────────────────────────────────

await mkdir(OUT, { recursive: true });

const manifest = {};
let made = 0;
let skipped = 0;
let failed = 0;

async function source(url) {
  if (url.startsWith("/")) {
    const p = join(root, "public", url.replace(/^\//, ""));
    return existsSync(p) ? readFile(p) : null;
  }
  const r = await fetch(url);
  if (!r.ok) return null;
  return Buffer.from(await r.arrayBuffer());
}

async function one(url) {
  const key = hash(url);
  try {
    // If every width for this key already exists, skip the download entirely — that is what makes
    // a re-run cheap.
    const existing = [];
    for (let i = 0; i < LADDER.length; i++) {
      if (existsSync(join(OUT, `${key}-${LADDER[i]}.avif`))) existing.push(i);
    }

    let buf = null;
    let meta = null;
    if (existing.length === 0) {
      buf = await source(url);
      if (!buf) {
        failed++;
        return;
      }
      meta = await sharp(buf).metadata();
    }

    let mask = 0;
    for (let i = 0; i < LADDER.length; i++) {
      const w = LADDER[i];
      const file = join(OUT, `${key}-${w}.avif`);

      if (existsSync(file)) {
        mask |= 1 << i;
        skipped++;
        continue;
      }
      if (!buf) {
        buf = await source(url);
        if (!buf) {
          failed++;
          return;
        }
        meta = await sharp(buf).metadata();
      }
      // Never upscale: a 400px source has no business being served as a 1600px file.
      if (meta.width && w > meta.width && mask !== 0) continue;

      const out = await sharp(buf)
        .resize({ width: Math.min(w, meta.width || w), withoutEnlargement: true })
        .avif({ quality: 62, effort: 4 })
        .toBuffer();
      await writeFile(file, out);
      mask |= 1 << i;
      made++;
    }
    if (mask) manifest[key] = mask;
  } catch (e) {
    failed++;
    console.warn(`  ! ${url.slice(0, 70)} — ${e.message}`);
  }
}

// Bounded concurrency: sharp is CPU-bound and the fetches are network-bound, so a small pool keeps
// both busy without opening 200 sockets at ellie-lubb.web.app at once.
const list = [...urls];
const CONCURRENCY = 8;
let cursor = 0;
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    while (cursor < list.length) {
      const i = cursor++;
      await one(list[i]);
      if (i % 25 === 0) process.stdout.write(`\r  ${i}/${list.length}`);
    }
  }),
);

await writeFile(MANIFEST, JSON.stringify(manifest) + "\n");

console.log(`\n\ngenerated ${made} files, reused ${skipped}, failed ${failed}`);
console.log(`manifest: ${Object.keys(manifest).length} images -> lib/image-manifest.json`);
