import Link from "next/link";
import { cookies } from "next/headers";
import type { Metadata } from "next";
import ProductCard from "@/components/ProductCard";
import ProductDetail from "@/components/ProductDetail";
import EmptyState from "@/components/EmptyState";
import { loadStore } from "@/lib/firestore";
import { makeT, normalizeLang } from "@/lib/i18n";
import { catName, descOf, nameOf, priceOf, stockOf } from "@/lib/format";
import { LANG_COOKIE } from "@/lib/constants";
import { art } from "@/lib/art";

export const revalidate = 60;

type Params = Promise<{ id: string }>;

/* Not statically pre-rendered, and deliberately so: the language is a cookie, which makes every
 * page dynamic by definition. What is cached is the expensive part — `loadStore()` holds the
 * catalog for `revalidate` seconds — so a product page costs one template render, not a Firestore
 * round trip. Pre-rendering would mean moving the language into the URL (/en, /ar) and changing
 * every link on the site, which is a bigger change than the speed is worth here. */

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const jar = await cookies();
  const lang = normalizeLang(jar.get(LANG_COOKIE)?.value);
  const store = await loadStore();
  const { isAr } = makeT(lang, store.settings.copy);
  const p = store.products.find((x) => x.id === decodeURIComponent(id));
  if (!p) return { title: "Ellie" };

  const name = nameOf(p, isAr);
  const description =
    (p.desc_en || "").slice(0, 155) ||
    `${name} — free delivery in Amman over 25 JD, cash on delivery.`;

  return {
    title: `${name} - Ellie`,
    description,
    // One canonical URL per product. Without it the same page is reachable at several addresses —
    // the legacy `/product.html?id=…` redirect preserves its query, so it lands on
    // `/product/<id>?id=<id>` — and a crawler treats those as competing duplicates.
    alternates: { canonical: `/product/${encodeURIComponent(p.id)}` },
    openGraph: { title: `${name} - Ellie`, description, images: (p.images || []).slice(0, 1) },
  };
}

export default async function ProductPage({ params }: { params: Params }) {
  const { id } = await params;
  const jar = await cookies();
  const lang = normalizeLang(jar.get(LANG_COOKIE)?.value);
  const store = await loadStore();
  const i18n = makeT(lang, store.settings.copy);
  const { t, isAr } = i18n;

  const p = store.products.find((x) => x.id === decodeURIComponent(id));

  if (!p) {
    return (
      <main id="main" tabIndex={-1}>
        <div className="wrap" style={{ paddingTop: 18 }}>
          <Link href="/shop" id="back" style={{ fontSize: 13.5, fontWeight: 700, color: "var(--green-d)" }}>
            {t("back_shop")}
          </Link>
        </div>
        <section className="pd" id="pd">
          <div style={{ gridColumn: "1/-1" }}>
            <EmptyState
              art={art(store.settings.media, "noResults")}
              emoji="🙀"
              title={t("no_results")}
              ctaText={t("go_shop")}
              ctaHref="/shop"
            />
          </div>
        </section>
      </main>
    );
  }

  const cat = store.categories.find((c) => c.id === p.categoryId);
  const name = nameOf(p, isAr);
  const brandLine = [p.brand, cat ? catName(cat, isAr) : ""].filter(Boolean).join(" · ");

  const related = (() => {
    const same = store.products.filter((x) => x.id !== p.id && x.categoryId === p.categoryId).slice(0, 4);
    return same.length ? same : store.products.filter((x) => x.id !== p.id).slice(0, 4);
  })();

  const pr = priceOf(p);

  /* Product structured data, so a search result can show price and stock status directly instead
   * of just a blue link. The old build injected this from JavaScript after the catalog loaded,
   * which a crawler reading the served HTML never saw. It is in the document now. */
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name_en,
    image: (p.images || [])[0] || undefined,
    description: p.desc_en || undefined,
    sku: p.sku || p.id,
    offers: {
      "@type": "Offer",
      priceCurrency: "JOD",
      price: pr.now,
      availability: stockOf(p) > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };

  return (
    <main id="main" tabIndex={-1}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <div className="wrap" style={{ paddingTop: 18 }}>
        <Link href="/shop" id="back" style={{ fontSize: 13.5, fontWeight: 700, color: "var(--green-d)" }}>
          {t("back_shop")}
        </Link>
      </div>

      <ProductDetail
        p={p}
        lang={lang}
        name={name}
        brandLine={brandLine}
        desc={descOf(p, isAr)}
        labels={{
          choose: t("choose"),
          in_stock: t("in_stock"),
          out_stock: t("out_stock"),
          low_stock: t("low_stock"),
          add_to_cart: t("add_to_cart"),
          added: t("added"),
          qty_dec: t("qty_dec"),
          qty_inc: t("qty_inc"),
          qty_label: t("qty_label"),
          sku: t("sku"),
        }}
      />

      <div className="sec">
        <h2 id="rel-h">{t("related")}</h2>
      </div>
      <section className="grid" id="related" style={{ paddingBottom: 30 }}>
        {related.map((x) => (
          <ProductCard key={x.id} p={x} categories={store.categories} i18n={i18n} lang={lang} />
        ))}
      </section>
    </main>
  );
}
