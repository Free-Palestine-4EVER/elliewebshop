import type { Product } from "./types";

/* The shared catalog: Firestore's shape ⇄ the storefront's shape.
 *
 * PORTED FROM firestore_store.py. The iOS app (AnaEllie/Services/CatalogSchema.swift) writes
 * these same documents, so this mapping is a contract with an app that is already shipped —
 * changing a field name here silently breaks the app, not just this site.
 *
 * Prices are the one place to be careful: Firestore carries them as 3-decimal STRINGS on purpose
 * (a float round-trips 15.000 as 14.999999999999998, and that eventually prints on a receipt),
 * while this store works in plain numbers. Convert at the boundary, nowhere else.
 */

/** The care aisle is by purpose, not by animal: a shampoo belongs with the litter and the flea
 *  treatment, not under whichever pet it happens to suit. */
const CARE_CATEGORIES = new Set(["grooming", "health", "litter"]);

/** Ordered longest-first per bucket so "small-pet" is tested before a bare "pet" ever could be.
 *  Matched as whole words against tags + name + description. */
const PET_WORDS: [string, string[]][] = [
  ["c-cats", ["kitten", "kittens", "cat", "cats", "feline"]],
  ["c-dogs", ["puppy", "puppies", "dog", "dogs", "canine"]],
  ["c-birds", ["cockatiel", "budgie", "canary", "parrot", "parakeet", "finch", "aviary",
    "cage-treat", "perch", "birdcage", "bird", "birds", "seed"]],
  ["c-small", ["small-pet", "guinea", "hamster", "rabbit", "gerbil", "ferret", "turtle",
    "tortoise", "bloodworms", "aquarium", "aquatic", "shrimp", "fish"]],
];

type Doc = Record<string, any>;

/** Which companion aisle a Firestore catalog document belongs in.
 *
 *  Firestore's `category` is the MERCHANDISING category the iOS app uses (food, treats, litter,
 *  …). The storefront's nav is by COMPANION, because that is how a customer shops. So the id is
 *  derived here, per product, rather than stored. Unrecognised falls to dogs: the largest aisle,
 *  and a wrong aisle is a merchandising annoyance rather than a silent disappearance. */
export function categoryIdFor(d: Doc): string {
  if (d.audience === "human") return "c-human";
  const category: string = d.category || "";
  if (CARE_CATEGORIES.has(category)) return "c-care";
  if (category === "birdSupplies") return "c-birds";

  const haystack = [
    (d.tags || []).join(" "),
    d.nameEN || "",
    d.descEN || "",
  ].join(" ").toLowerCase();

  const scores: Record<string, number> = {};
  for (const [bucket, words] of PET_WORDS) {
    let hits = 0;
    for (const w of words) {
      // Whole-word match. JS has no lookbehind-free equivalent worth risking here; the class
      // form below is the same rule the Python used: not preceded or followed by a letter.
      const re = new RegExp(`(?<![a-z])${escapeRe(w)}(?![a-z])`, "g");
      hits += (haystack.match(re) || []).length;
    }
    if (hits) scores[bucket] = hits;
  }
  const values = Object.values(scores);
  if (!values.length) return "c-dogs";
  // Ties break by PET_WORDS order, deliberately: cats and dogs before the long-tail buckets, so a
  // single stray "seed" in a cat-food description cannot outrank the word "cat" appearing as often.
  const best = Math.max(...values);
  for (const [bucket] of PET_WORDS) if (scores[bucket] === best) return bucket;
  return "c-dogs";
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function priceFromString(s: unknown): number {
  const n = parseFloat(String(s));
  return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : 0;
}

function priceToString(n: unknown): string {
  const v = typeof n === "number" ? n : parseFloat(String(n));
  return (Number.isFinite(v) ? v : 0).toFixed(3);
}

/** A Firestore catalog document as a storefront product. */
export function catalogToStore(d: Doc): Product {
  const sku: string = d.sku || "";
  const images: string[] = (d.imageURLs || []).filter(Boolean);
  return {
    id: "p-" + sku.toLowerCase().replace(/_/g, "-"),
    sku,
    name_en: d.nameEN || "",
    name_ar: d.nameAR || "",
    desc_en: d.descEN || "",
    desc_ar: d.descAR || "",
    brand: d.brand || "",
    categoryId: categoryIdFor(d),
    category: d.category || "",
    price: priceFromString(d.priceJD),
    salePrice: d.discountPriceJD ? priceFromString(d.discountPriceJD) : null,
    stock: parseInt(d.stock, 10) || 0,
    images,
    status: d.isActive === false ? "hidden" : "active",
    featured: !!d.isFeatured,
    badge: d.isFeatured ? "Bestseller" : "",
    tags: d.tags || [],
    type: (d.variants || []).length ? "variable" : "simple",
    attributes: (d.attributes || []).map((a: Doc) => ({
      name: a.nameEN || "",
      values: (a.values || []).map((v: Doc) => v.valueEN || ""),
    })),
    variants: (d.variants || []).map((v: Doc) => ({
      id: "v-" + (v.sku || "").toLowerCase(),
      sku: v.sku || "",
      options: Object.fromEntries(
        (v.selections || []).map((s: Doc) => [s.attributeNameEN || "", s.valueEN || ""]),
      ),
      price: priceFromString(v.priceJD),
      salePrice: v.discountPriceJD ? priceFromString(v.discountPriceJD) : null,
      stock: parseInt(v.stock, 10) || 0,
      image: v.imageURL || images[0] || "",
    })),
    // Kept so the drawn fallback art still works for a product with no photographs.
    symbolName: d.symbolName || "",
    paletteIndex: parseInt(d.paletteIndex, 10) || 0,
  } as Product;
}

/** A storefront product as a Firestore catalog document. */
export function storeToCatalog(p: Product): Doc {
  const options = (v: any) => (v.options || {}) as Record<string, string>;
  return {
    sku: p.sku || p.id || "",
    nameEN: p.name_en || "",
    nameAR: p.name_ar || "",
    descEN: p.desc_en || "",
    descAR: p.desc_ar || "",
    designName: "",
    brand: p.brand || "",
    category: p.category || "accessories",
    // `c-human` is the id in categories. This read `c-humans` until 2026-08-09, which matched
    // nothing, so every product saved from the admin was written back as audience "pet".
    audience: p.categoryId === "c-human" ? "human" : "pet",
    productType: (p.variants || []).length ? "variable" : "simple",
    priceJD: priceToString(p.price),
    discountPriceJD: p.salePrice ? priceToString(p.salePrice) : null,
    stock: Number(p.stock) || 0,
    petTypes: [],
    tags: (p as any).tags || [],
    sizeChartEN: "",
    sizeChartAR: "",
    isFeatured: !!p.featured,
    isActive: ((p as any).status || "active") === "active",
    rating: 0,
    reviewCount: 0,
    symbolName: (p as any).symbolName || "pawprint.fill",
    paletteIndex: Number(p.paletteIndex) || 0,
    imageURLs: p.images || [],
    // Always real arrays, never omitted: the app's parser treats a missing field as malformed and
    // silently drops the product. That already cost a whole catalog once.
    attributes: ((p as any).attributes || []).map((a: any, i: number) => ({
      nameEN: a.name || "",
      nameAR: a.name || "",
      sortOrder: i,
      values: (a.values || []).map((v: string, j: number) => ({
        valueEN: v, valueAR: v, sortOrder: j,
      })),
    })),
    variants: (p.variants || []).map((v: any) => ({
      sku: v.sku || "",
      priceJD: priceToString(v.price),
      discountPriceJD: v.salePrice ? priceToString(v.salePrice) : null,
      stock: Number(v.stock) || 0,
      barcode: "",
      weightGrams: 0,
      isActive: true,
      comboLabelEN: Object.values(options(v)).join(" · "),
      comboLabelAR: Object.values(options(v)).join(" · "),
      imageURL: v.image || "",
      selections: Object.entries(options(v)).map(([k, val]) => ({
        attributeNameEN: k, valueEN: val,
      })),
    })),
  };
}
