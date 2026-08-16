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
      <div className="cart2-head">
        <h1>{t("cart_title")}</h1>
        <p>{t("cart_sub")}</p>
      </div>
      <CartView
        lang={lang}
        isAr={isAr}
        fee={Number(s.deliveryFee ?? 2)}
        freeOver={Number(s.freeDeliveryOver ?? 25)}
        emptyArt={art(s.media, "emptyCart")}
        labels={{
          title: t("cart_title"),
          count_one: t("result_one"),
          count_many: t("results"),
          cart_empty: t("cart_empty"),
          cart_empty_d: t("cart_empty_d"),
          go_shop: t("go_shop"),
          checkout: t("checkout_cta"),
          keep_shopping: t("keep_shopping"),
          remove: isAr ? "احذف" : "Remove",
          qty_dec: t("qty_dec"),
          qty_inc: t("qty_inc"),
          qty_label: t("qty_label"),
          trust_cod: t("trust_cod2"),
          trust_call: t("trust_call2"),
          trust_amman: t("trust_amman2"),
          // shared summary strings
          summary: t("summary"),
          subtotal: t("subtotal"),
          delivery: t("delivery"),
          free: t("free"),
          total: t("total"),
          free_note: t("free_note", { n: Number(s.freeDeliveryOver ?? 25) }),
          meter_away: t("meter_away"),
          meter_done: t("meter_done"),
        }}
      />
    </main>
  );
}
