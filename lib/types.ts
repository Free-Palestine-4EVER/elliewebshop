/* The shapes the shop actually stores. Kept deliberately loose where the Python shop was loose:
 * these documents are written by TWO clients (this admin and the iOS app), so a field this file
 * does not know about must survive a read/write round trip rather than be dropped.
 */

export type Lang = "en" | "ar";

export interface Variant {
  id: string;
  name_en?: string;
  name_ar?: string;
  price?: number | null;
  salePrice?: number | null | "";
  stock?: number;
  image?: string;
  sku?: string;
  [k: string]: unknown;
}

export interface Product {
  id: string;
  name_en: string;
  name_ar?: string;
  desc_en?: string;
  desc_ar?: string;
  brand?: string;
  sku?: string;
  categoryId: string;
  /** The iOS app's enum name (`food`, `litter`, …). Drives the drawn fallback glyph. */
  category?: string;
  price: number;
  salePrice?: number | null | "";
  stock?: number;
  type?: "simple" | "variable";
  variants?: Variant[];
  images?: string[];
  badge?: string;
  featured?: boolean;
  hidden?: boolean;
  paletteIndex?: number;
  [k: string]: unknown;
}

export interface Category {
  id: string;
  name_en: string;
  name_ar?: string;
  emoji?: string;
  image?: string;
  [k: string]: unknown;
}

/* The order shape is a CONTRACT, not a free choice: the track page and the admin order list both
 * read these exact field names, and orders written by the Python shop are already in Firestore
 * under them. Renaming anything here orphans every order placed before today. */

export interface OrderItem {
  productId: string;
  variantId: string;
  name: string;
  name_ar: string;
  variantLabel: string;
  qty: number;
  price: number;
  image: string;
}

export interface OrderCustomer {
  name: string;
  phone: string;
  city: string;
  address: string;
  note: string;
}

export type OrderStatus = "new" | "preparing" | "delivered" | "cancelled";

export interface Order {
  id: string;
  number: string;
  customer: OrderCustomer;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  payment: "cod" | "cliq";
  status: OrderStatus;
  createdAt: string;
  history: { status: OrderStatus; at: string }[];
  [k: string]: unknown;
}

/** A single admin copy override: the two languages for one catalogue key. */
export interface CopyOverride {
  en?: string;
  ar?: string;
}

export interface HeroSideCard {
  title?: string;
  title_ar?: string;
  sub?: string;
  sub_ar?: string;
  emoji?: string;
  image?: string;
  bg?: string;
  color?: string;
  link?: string;
}

export interface Hero {
  kicker?: string;
  kicker_ar?: string;
  title?: string;
  title_ar?: string;
  sub?: string;
  sub_ar?: string;
  ctaText?: string;
  ctaText_ar?: string;
  ctaLink?: string;
  image?: string;
  imageMobile?: string;
  sideCards?: HeroSideCard[];
}

export interface Bundle {
  title?: string;
  title_ar?: string;
  desc?: string;
  desc_ar?: string;
  emoji?: string;
  image?: string;
  bg?: string;
  color?: string;
  link?: string;
}

export interface Review {
  name?: string;
  name_ar?: string;
  where?: string;
  where_ar?: string;
  text?: string;
  text_ar?: string;
  pet?: string;
}

export interface Faq {
  q?: string;
  q_ar?: string;
  a?: string;
  a_ar?: string;
}

/** The 14 non-product pictures, edited under Appearance → Site pictures. */
export interface Media {
  footerWide?: string;
  footerTall?: string;
  strip?: string;
  emptyCart?: string;
  noResults?: string;
  track?: string;
  ordered?: string;
  [k: string]: string | undefined;
}

export interface Settings {
  storeName?: string;
  storeName_ar?: string;
  announcement?: string;
  announcement_ar?: string;
  currency?: string;
  phone?: string;
  whatsapp?: string;
  instagram?: string;
  deliveryFee?: number;
  freeDeliveryOver?: number;
  cliqAlias?: string;
  adminPasscode?: string;
  /** Sparse: only the keys the owner actually edited. */
  copy?: Record<string, CopyOverride>;
  media?: Media;
  hero?: Hero;
  saleStrip?: { title?: string; title_ar?: string; desc?: string; desc_ar?: string };
  payments?: { cod?: boolean; cliq?: boolean };
  steps?: string[];
  trustIcons?: Record<string, string>;
  bundles?: Bundle[];
  reviews?: Review[];
  faq?: Faq[];
  deliveryAreas?: string;
  deliveryAreas_ar?: string;
  deliveryNote?: string;
  deliveryNote_ar?: string;
  /** ABSENT MEANS SHUT. The shop only opens to the public when this is exactly `true`. */
  gateOpen?: boolean;
  [k: string]: unknown;
}

export interface HomeDefaults {
  bundles: Bundle[];
  reviews: Review[];
  faq: Faq[];
  trustIcons: Record<string, string>;
  steps: string[];
  deliveryAreas: string;
  deliveryAreas_ar: string;
  deliveryNote: string;
  deliveryNote_ar: string;
}

/** Everything the storefront needs, in one payload — the old `GET /api/store`. */
export interface StoreData {
  settings: Settings;
  categories: Category[];
  products: Product[];
}
