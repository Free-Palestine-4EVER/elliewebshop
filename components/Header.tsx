import { Suspense } from "react";
import Nav, { type NavCat } from "./Nav";
import { makeT } from "@/lib/i18n";
import { catName, money, nameOf, priceOf, stockOf } from "@/lib/format";
import type { Lang, StoreData } from "@/lib/types";

/* The header, merchandised on the server.
 *
 * The mega menu shows each shelf's own photograph, its live product count and four real products
 * with real prices — built from the catalog rather than a hand-written "Popular in Dogs" list,
 * which would be wrong the first time the stock changes. That was true in the old build too; what
 * changed is WHERE it happens. It used to ship all 240 products to the browser and compute this
 * after the catalog fetch resolved. Now the picks are chosen here and only they cross the wire.
 */
export default async function Header({ store, lang }: { store: StoreData; lang: Lang }) {
  const { t, isAr, pick } = makeT(lang, store.settings.copy);
  const s = store.settings;

  const byCat = new Map<string, typeof store.products>();
  for (const p of store.products) {
    const list = byCat.get(p.categoryId) || [];
    list.push(p);
    byCat.set(p.categoryId, list);
  }

  const cats: NavCat[] = store.categories.map((c) => {
    const list = byCat.get(c.id) || [];
    // Show what a customer would want first: things actually in stock, discounted first.
    const picks = list
      .filter((p) => stockOf(p) > 0)
      .sort((a, b) => Number(priceOf(b).sale != null) - Number(priceOf(a).sale != null))
      .slice(0, 4)
      .map((p) => ({
        id: p.id,
        name: nameOf(p, isAr),
        price: money(priceOf(p).now, lang),
        image: (p.images && p.images[0]) || "",
      }));
    return {
      id: c.id,
      name: catName(c, isAr),
      emoji: c.emoji || "",
      image: c.image || "",
      count: list.length,
      picks,
    };
  });

  // Same `_ar` twin pattern as every other setting: the shop name is a word a customer reads, so
  // it is written in each language rather than transliterated once.
  const storeName = isAr ? s.storeName_ar || s.storeName || "إيلي" : s.storeName || "Ellie";

  return (
    // useSearchParams needs a Suspense boundary above it. The fallback is the bare header shell so
    // the page never flashes without its chrome.
    <Suspense fallback={<header className="site" id="site-header" />}>
      <Nav
        cats={cats}
        total={store.products.length}
        storeName={storeName}
        announcement={pick(s, "announcement")}
        whatsapp={s.whatsapp || ""}
        phone={s.phone || ""}
        lang={lang}
        labels={{
          home: t("home"),
          deals: t("deals"),
          all: t("all"),
          search: t("search"),
          search_ph: t("search_ph"),
          cart: t("cart"),
          results: t("results"),
          result_one: t("result_one"),
          see_all: t("see_all"),
          deals_h: t("deals_h"),
          menu: t("menu"),
          menu_close: t("menu_close"),
          f_shop_h: t("f_shop_h"),
          f_help_h: t("f_help_h"),
          menu_lang_h: t("menu_lang_h"),
          track: t("track"),
          f_cart: t("f_cart"),
          f_faq: t("f_faq"),
          f_reach_h: t("f_reach_h"),
          subscribe_cta: t("subscribe_cta"),
          lang: t("lang"),
        }}
      />
    </Suspense>
  );
}
