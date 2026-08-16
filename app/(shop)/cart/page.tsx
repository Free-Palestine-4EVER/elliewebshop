import { cookies } from "next/headers";
import type { Metadata } from "next";
import CartView from "@/components/CartView";
import { loadSettings } from "@/lib/firestore";
import { makeT, normalizeLang } from "@/lib/i18n";
import { LANG_COOKIE } from "@/lib/constants";
import { art } from "@/lib/art";

export const metadata: Metadata = {
  title: "Your cart - Ellie",
  // A cart page has nothing a search engine should index, and every one of them is different.
  robots: { index: false },
};

export default async function CartPage() {
  const jar = await cookies();
  const lang = normalizeLang(jar.get(LANG_COOKIE)?.value);
  const s = await loadSettings();
  const { t, isAr } = makeT(lang, s.copy);

  return (
    <main id="main" tabIndex={-1}>
      <div id="cart-view">
        <div className="page-head">
          <h1 id="title">{t("cart_title")}</h1>
        </div>
        <CartView
          lang={lang}
          isAr={isAr}
          freeOver={Number(s.freeDeliveryOver ?? 25)}
          deliveryFee={Number(s.deliveryFee ?? 2)}
          payments={{
            cod: s.payments?.cod !== false,
            cliq: s.payments?.cliq !== false,
          }}
          emptyArt={art(s.media, "emptyCart")}
          orderedArt={art(s.media, "ordered")}
          labels={{
            cart_empty: t("cart_empty"),
            cart_empty_d: t("cart_empty_d"),
            go_shop: t("go_shop"),
            summary: t("summary"),
            subtotal: t("subtotal"),
            delivery: t("delivery"),
            free: t("free"),
            free_note: t("free_note"),
            total: t("total"),
            your_details: t("your_details"),
            name: t("name"),
            phone: t("phone"),
            city: t("city"),
            address: t("address"),
            note: t("note"),
            payment: t("payment"),
            cod: t("cod"),
            cliq: t("cliq"),
            place: t("place"),
            placing: t("placing"),
            qty_dec: t("qty_dec"),
            qty_inc: t("qty_inc"),
            qty_label: t("qty_label"),
            remove: isAr ? "احذف" : "Remove",
            confirm_t: t("confirm_t"),
            confirm_d: t("confirm_d"),
            confirm_keep: t("confirm_keep"),
            cliq_pay: t("cliq_pay"),
            track: t("track"),
            continue: t("continue"),
          }}
        />
      </div>
    </main>
  );
}
