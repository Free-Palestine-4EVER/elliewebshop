import Link from "next/link";
import { cookies } from "next/headers";
import type { Metadata } from "next";
import ProductCard from "@/components/ProductCard";
import EmptyState from "@/components/EmptyState";
import SortSelect from "@/components/SortSelect";
import { loadStore } from "@/lib/firestore";
import { makeT, normalizeLang } from "@/lib/i18n";
import { catName, nameOf, priceOf } from "@/lib/format";
import { LANG_COOKIE } from "@/lib/constants";
import { art } from "@/lib/art";

export const revalidate = 60;

type SP = Promise<Record<string, string | string[] | undefined>>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || "";

/* Per-page metadata, which the old build could only do by rewriting <meta> tags after the catalog
 * had loaded — far too late for a crawler or a link preview, both of which read the HTML as
 * served. A category page now describes itself in its own first bytes. */
export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const sp = await searchParams;
  const jar = await cookies();
  const lang = normalizeLang(jar.get(LANG_COOKIE)?.value);
  const store = await loadStore();
  const { isAr } = makeT(lang, store.settings.copy);

  const cat = one(sp.cat);
  const sale = one(sp.sale) === "1";
  const catObj = store.categories.find((c) => c.id === cat);
  const name = catObj ? catName(catObj, isAr) : sale ? "Deals" : "Shop";
  const description = catObj
    ? `${catName(catObj, isAr)} for sale in Amman — free delivery over 25 JD, cash on delivery.`
    : sale
      ? "Current deals and discounts on pet food, toys and litter — free delivery in Amman over 25 JD."
      : "Browse every product: food, toys, litter and treats for dogs, cats, birds and small pets.";

  // The shelf a page represents is decided by `cat` and `sale` only. `sort` and `q` produce the
  // same shelf in a different order, so they are deliberately left out of the canonical rather than
  // splitting one category across a dozen near-identical indexed URLs.
  const canonical = cat ? `/shop?cat=${cat}` : sale ? "/shop?sale=1" : "/shop";

  return {
    title: `${name} - Ellie`,
    description,
    alternates: { canonical },
    openGraph: { title: `${name} - Ellie`, description },
  };
}

export default async function Shop({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const jar = await cookies();
  const lang = normalizeLang(jar.get(LANG_COOKIE)?.value);
  const store = await loadStore();
  const i18n = makeT(lang, store.settings.copy);
  const { t, isAr } = i18n;

  const q = one(sp.q).trim().toLowerCase();
  const cat = one(sp.cat);
  const sale = one(sp.sale) === "1";
  const sort = one(sp.sort) || "new";

  const catObj = store.categories.find((c) => c.id === cat);

  let list = store.products.slice();
  if (cat) list = list.filter((p) => p.categoryId === cat);
  if (sale) {
    list = list.filter((p) => {
      if (priceOf(p).sale != null) return true;
      // A variable product can be on sale through one variant while its own top-level price is
      // not discounted, so both have to be checked or the deals shelf loses those products.
      return (p.variants || []).some(
        (v) => v.salePrice != null && v.salePrice !== 0 && v.salePrice !== "",
      );
    });
  }
  if (q) {
    list = list.filter((p) =>
      [p.name_en, p.name_ar || "", p.brand || "", ((p as { tags?: string[] }).tags || []).join(" "), p.sku || ""]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }

  if (sort === "pa") list.sort((a, b) => priceOf(a).now - priceOf(b).now);
  else if (sort === "pd") list.sort((a, b) => priceOf(b).now - priceOf(a).now);
  else if (sort === "nm") list.sort((a, b) => nameOf(a, isAr).localeCompare(nameOf(b, isAr)));
  // default "new": keep catalog order (newest first)

  const title = sale
    ? t("deals").replace("🔥 ", "") + " 🔥"
    : catObj
      ? catName(catObj, isAr)
      : q
        ? `"${q}"`
        : t("shop");

  return (
    <main id="main" tabIndex={-1}>
      <div className="page-head">
        <h1 id="title">{title}</h1>
      </div>

      <div className="toolbar">
        <div className="chips" id="chips">
          <Link
            className={`fchip ${!cat && !sale ? "on" : ""}`}
            href={q ? `/shop?q=${encodeURIComponent(q)}` : "/shop"}
          >
            {t("all")}
          </Link>
          {store.categories.map((c) => (
            <Link className={`fchip ${cat === c.id ? "on" : ""}`} key={c.id} href={`/shop?cat=${c.id}`}>
              {c.emoji} {catName(c, isAr)}
            </Link>
          ))}
        </div>
        <SortSelect
          value={sort}
          labels={{
            new: t("sort_new"),
            pa: t("sort_price_a"),
            pd: t("sort_price_d"),
            nm: t("sort_name"),
          }}
        />
        <span className="count" id="count">
          {list.length} {t("results")}
        </span>
      </div>

      <section className="grid" id="grid" style={{ paddingBottom: 30 }}>
        {list.map((p, i) => (
          <ProductCard
            key={p.id}
            p={p}
            categories={store.categories}
            i18n={i18n}
            lang={lang}
            priority={i < 4}
          />
        ))}
      </section>

      {list.length ? null : (
        <div id="empty">
          <EmptyState
            art={art(store.settings.media, "noResults")}
            emoji="🙀"
            title={t("no_results")}
            ctaText={q ? t("all") : t("go_shop")}
            ctaHref="/shop"
          />
        </div>
      )}
    </main>
  );
}
