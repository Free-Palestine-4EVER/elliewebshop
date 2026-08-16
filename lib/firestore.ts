import "server-only";
import { cache } from "react";
import { catalogToStore, storeToCatalog } from "./catalog-schema";
import type { Category, Order, OrderStatus, Product, Settings, StoreData } from "./types";

/* The data layer.
 *
 * WHY THIS IS THE ADMIN SDK AND NOT THE REST API THE PYTHON SHOP USED
 * -------------------------------------------------------------------
 * The old shop signed in to Firebase Auth as a normal user and wrote through the REST API, so
 * every write was subject to the `ellie-lubb` security rules — and those rules refuse them. Reads
 * 404, writes 403 (rules, not credentials: the password was always fine). The result was a shop
 * whose admin saved to one server's local disk, with no off-box backup, that the iOS app could
 * never see.
 *
 * The Admin SDK authenticates as a service account and bypasses security rules entirely. On Cloud
 * Run there are no credentials to manage at all — Application Default Credentials come from the
 * runtime service account. That removes the 403 as a category of problem rather than patching it,
 * and it is the correct shape anyway: a customer's browser should never hold a credential that can
 * write the catalog, and now none does. Every write goes through this server.
 *
 * DEGRADING
 * ---------
 * Reads fall back twice, because a shop that shows an empty shelf when a network blips is worse
 * than one showing a slightly stale one:
 *   Admin SDK  →  public REST read  →  the bundled seed snapshot.
 * Writes have no fallback. They report failure honestly instead of pretending to have saved.
 */

const PROJECT = "ellie-lubb";
const REST = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;

const STORE_SETTINGS_DOC = "storeSettings";
const STORE_CATEGORIES_DOC = "storeCategories";

// ── admin sdk ────────────────────────────────────────────────────────────────────────────────

type Firestore = import("firebase-admin/firestore").Firestore;

let dbPromise: Promise<Firestore | null> | null = null;

/** Is there any point trying the Admin SDK in this process?
 *
 *  This check exists because of how `applicationDefault()` fails: with no credentials configured it
 *  falls through to asking the GCE metadata server, and OFF Google Cloud that request has nothing
 *  to answer it, so it sits there until the socket gives up — about a minute. A `try/catch` does
 *  not help; the call does not throw, it hangs, and it hung the production build for 60s per page
 *  before failing it. So: only reach for ADC when something says credentials exist. */
function credentialsPossible(): boolean {
  return Boolean(
    process.env.FIREBASE_SERVICE_ACCOUNT ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS ||
      // Set by Cloud Run and Cloud Functions respectively — where ADC genuinely does work.
      process.env.K_SERVICE ||
      process.env.FUNCTION_TARGET,
  );
}

/** Give even a plausible credential a hard ceiling. A slow metadata server must not become a slow
 *  homepage; falling back to public reads is always better than making the visitor wait. */
const INIT_TIMEOUT_MS = 5_000;

/** The Firestore handle, or null when this process has no credentials (a plain local checkout).
 *  Never throws and never hangs: a missing credential degrades to public reads. */
export function getDb(): Promise<Firestore | null> {
  if (dbPromise) return dbPromise;
  dbPromise = (async () => {
    if (!credentialsPossible()) {
      console.warn("[firestore] no credentials configured — public reads only, writes disabled.");
      return null;
    }
    try {
      const { getApps, initializeApp, applicationDefault, cert } = await import("firebase-admin/app");
      const { getFirestore } = await import("firebase-admin/firestore");

      const app = getApps()[0] ?? initializeApp(
        process.env.FIREBASE_SERVICE_ACCOUNT
          ? {
              // A JSON service account passed as an env var (base64 or raw). Used for local
              // admin work and any host that is not Google Cloud.
              credential: cert(JSON.parse(decodeServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT))),
              projectId: PROJECT,
            }
          : { credential: applicationDefault(), projectId: PROJECT },
      );
      const db = getFirestore(app);
      // A handle is cheap to construct even with bad credentials; this is the first call that
      // would actually fail, so it is where "do we have Firestore?" is really answered.
      await Promise.race([
        db.listCollections(),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error(`credential check timed out after ${INIT_TIMEOUT_MS}ms`)), INIT_TIMEOUT_MS),
        ),
      ]);
      return db;
    } catch (e) {
      console.warn("[firestore] admin unavailable, falling back to public reads:", (e as Error).message);
      return null;
    }
  })();
  return dbPromise;
}

function decodeServiceAccount(v: string): string {
  const s = v.trim();
  if (s.startsWith("{")) return s;
  return Buffer.from(s, "base64").toString("utf8");
}

// ── reads ────────────────────────────────────────────────────────────────────────────────────

async function restJson(path: string): Promise<any> {
  const r = await fetch(`${REST}/${path}`, { next: { revalidate: 60 } });
  if (!r.ok) throw new Error(`REST ${path}: ${r.status}`);
  return r.json();
}

/** Firestore's REST value encoding → a plain object. Only needed on the fallback path; the Admin
 *  SDK hands back plain objects already. */
function fromValue(v: any): any {
  if (v == null) return null;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return parseInt(v.integerValue, 10);
  if ("doubleValue" in v) return v.doubleValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("nullValue" in v) return null;
  if ("timestampValue" in v) return v.timestampValue;
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(fromValue);
  if ("mapValue" in v) return docToDict(v.mapValue);
  return null;
}

function docToDict(doc: any): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(doc?.fields || {})) out[k] = fromValue(v);
  return out;
}

async function readProducts(): Promise<Product[]> {
  const db = await getDb();
  if (db) {
    const snap = await db.collection("catalog").doc("products").collection("items").get();
    return snap.docs.map((d) => catalogToStore(d.data()));
  }
  const out: Product[] = [];
  let page: string | undefined;
  do {
    const q = new URLSearchParams({ pageSize: "300" });
    if (page) q.set("pageToken", page);
    const payload = await restJson(`catalog/products/items?${q}`);
    for (const doc of payload.documents || []) out.push(catalogToStore(docToDict(doc)));
    page = payload.nextPageToken;
  } while (page);
  return out;
}

async function readSiteDoc(name: string): Promise<Record<string, any>> {
  const db = await getDb();
  if (db) {
    const snap = await db.collection("site").doc(name).get();
    return snap.exists ? (snap.data() as Record<string, any>) : {};
  }
  return docToDict(await restJson(`site/${name}`));
}

/** Everything the storefront needs, in one payload — the old `GET /api/store`.
 *
 *  `cache()` dedupes this across one render pass: the header, the footer and the page body all
 *  ask for the store and one request hits Firestore once. Freshness across requests is handled by
 *  the route's own `revalidate`, and by `revalidatePath` after an admin write. */
export const loadStore = cache(async (): Promise<StoreData> => {
  // Fall back PER SOURCE, not all-or-nothing.
  //
  // This is not hypothetical tidiness. As of the migration, `catalog/products/items` reads fine
  // over the public API, while `site/storeSettings` and `site/storeCategories` do not exist in
  // Firestore at all — every write to them was refused by the security rules, so they only ever
  // lived on the old server's disk. One combined try/catch meant a missing settings document threw
  // away 240 perfectly good products and served the whole shop from a stale snapshot. Now each
  // piece degrades on its own and the live catalog is used even when the settings are not.
  const seed = await loadSeed();

  const [products, settings, categories] = await Promise.all([
    readProducts()
      .then((list) => (list.length ? list.filter((p) => (p as any).status !== "hidden") : seed.products))
      .catch((e) => {
        console.warn("[firestore] products read failed, using the bundled snapshot:", (e as Error).message);
        return seed.products;
      }),
    readSiteDoc(STORE_SETTINGS_DOC)
      .then((doc) => (Object.keys(doc).length ? (doc as Settings) : seed.settings))
      .catch(() => seed.settings),
    readSiteDoc(STORE_CATEGORIES_DOC)
      .then((doc) => ((doc.list as Category[])?.length ? (doc.list as Category[]) : seed.categories))
      .catch(() => seed.categories),
  ]);

  return { settings, categories, products };
});

/** The bundled snapshot, imported lazily so it never costs anything on the healthy path. */
async function loadSeed(): Promise<StoreData> {
  const [settings, categories, products] = await Promise.all([
    import("../seed/settings.json"),
    import("../seed/categories.json"),
    import("../seed/products.json"),
  ]);
  return {
    settings: (settings.default ?? settings) as unknown as Settings,
    categories: (categories.default ?? categories) as unknown as Category[],
    products: ((products.default ?? products) as unknown as Product[])
      .filter((p) => (p as any).status !== "hidden"),
  };
}

export const loadSettings = cache(async (): Promise<Settings> => (await loadStore()).settings);

// ── writes (admin sdk only) ──────────────────────────────────────────────────────────────────

export class NotWritableError extends Error {
  constructor() {
    super("Firestore is not writable from this process: no service-account credentials.");
    this.name = "NotWritableError";
  }
}

async function requireDb(): Promise<Firestore> {
  const db = await getDb();
  if (!db) throw new NotWritableError();
  return db;
}

export async function isWritable(): Promise<boolean> {
  return (await getDb()) !== null;
}

export async function saveSettings(settings: Settings): Promise<void> {
  const db = await requireDb();
  await db.collection("site").doc(STORE_SETTINGS_DOC).set(settings, { merge: true });
}

export async function saveCategories(list: Category[]): Promise<void> {
  const db = await requireDb();
  await db.collection("site").doc(STORE_CATEGORIES_DOC).set({ list });
}

export async function saveProduct(p: Product): Promise<void> {
  const db = await requireDb();
  const sku = p.sku || p.id;
  await db.collection("catalog").doc("products").collection("items")
    .doc(sku).set(storeToCatalog(p), { merge: true });
}

export async function deleteProduct(sku: string): Promise<void> {
  const db = await requireDb();
  await db.collection("catalog").doc("products").collection("items").doc(sku).delete();
}

// ── orders ───────────────────────────────────────────────────────────────────────────────────
//
// One document per order under the top-level `orders` collection, keyed by the human-facing
// number (`orders/AE-1001`), never one array document — two customers checking out in the same
// second would otherwise overwrite each other's order.

export async function saveOrder(order: Order): Promise<void> {
  const db = await requireDb();
  await db.collection("orders").doc(order.number).set(order);
}

export async function loadOrders(): Promise<Order[]> {
  const db = await getDb();
  if (!db) return [];
  const snap = await db.collection("orders").orderBy("createdAt", "desc").get();
  return snap.docs.map((d) => d.data() as Order);
}

export async function loadOrder(number: string): Promise<Order | null> {
  const db = await getDb();
  if (!db) return null;
  const snap = await db.collection("orders").doc(number).get();
  return snap.exists ? (snap.data() as Order) : null;
}

export async function setOrderStatus(number: string, status: OrderStatus): Promise<void> {
  const db = await requireDb();
  await db.collection("orders").doc(number).update({ status });
}

/** The next order number. A transaction on a counter document, because the old shop derived it
 *  from the length of a JSON array — two checkouts in the same second produced the same number,
 *  and the second one overwrote the first. */
export async function nextOrderNumber(): Promise<string> {
  const db = await requireDb();
  const ref = db.collection("site").doc("orderCounter");
  const n = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const current = snap.exists ? Number(snap.data()?.value) || 1000 : 1000;
    const next = current + 1;
    tx.set(ref, { value: next }, { merge: true });
    return next;
  });
  return `AE-${n}`;
}

// ── admin reads ──────────────────────────────────────────────────────────────────────────────

/** Every product INCLUDING the hidden ones. The storefront filters `status: "hidden"` out; the
 *  admin must see them, since hiding a product is done from there and 126 of the 240 are hidden
 *  today for want of photography. */
export async function loadAllProducts(): Promise<Product[]> {
  try {
    return await readProducts();
  } catch {
    const seed = await loadSeed();
    return seed.products;
  }
}

/** Settings for the admin form.
 *
 *  This used to return the raw document with no fallback, on the reasoning that the admin should
 *  edit what is actually stored. That was wrong in practice, because `site/storeSettings` does not
 *  exist yet: the admin showed an empty phone, an empty WhatsApp number and payment toggles that
 *  disagreed with the live shop — while the storefront, which DOES fall back to the seed, displayed
 *  real values. The owner saw a blank form describing a shop that was visibly not blank, and the
 *  first save would have written that emptiness over the defaults as fact.
 *
 *  So the admin now falls back to the same snapshot the storefront does. What she edits is what she
 *  can see on the site, and saving persists it rather than erasing it. */
export async function loadSettingsRaw(): Promise<Settings> {
  try {
    const doc = (await readSiteDoc(STORE_SETTINGS_DOC)) as Settings;
    if (Object.keys(doc).length) return doc;
  } catch {
    /* fall through */
  }
  return (await loadSeed()).settings;
}

export async function loadCategoriesRaw(): Promise<Category[]> {
  try {
    const doc = await readSiteDoc(STORE_CATEGORIES_DOC);
    if ((doc.list as Category[])?.length) return doc.list as Category[];
  } catch {
    /* fall through */
  }
  return (await loadSeed()).categories;
}
