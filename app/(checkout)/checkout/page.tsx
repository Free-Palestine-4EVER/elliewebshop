import { cookies } from "next/headers";
import CheckoutView from "@/components/CheckoutView";
import { loadSettings } from "@/lib/firestore";
import { makeT, normalizeLang } from "@/lib/i18n";
import { LANG_COOKIE } from "@/lib/constants";
import { art } from "@/lib/art";

export default async function CheckoutPage() {
  const jar = await cookies();
  const lang = normalizeLang(jar.get(LANG_COOKIE)?.value);
  const s = await loadSettings();
  const { t, isAr } = makeT(lang, s.copy);
  const freeOver = Number(s.freeDeliveryOver ?? 25);

  return (
    <CheckoutView
      lang={lang}
      isAr={isAr}
      fee={Number(s.deliveryFee ?? 2)}
      freeOver={freeOver}
      orderedArt={art(s.media, "ordered")}
      payments={{ cod: s.payments?.cod !== false, cliq: s.payments?.cliq !== false }}
      labels={{
        s1: t("co_s1"),
        s1_hint: t("co_s1_hint"),
        s2: t("co_s2"),
        s2_hint: t("co_s2_hint"),
        s3: t("co_s3"),
        s3_hint: t("co_s3_hint"),
        name: t("name"),
        phone: t("phone"),
        city: t("city"),
        address: t("address"),
        note: t("note"),
        cod_t: t("cod_t"),
        cod_d: t("cod_d"),
        cliq_t: t("cliq_t"),
        cliq_d: t("cliq_d"),
        place: t("place"),
        placing: t("placing"),
        co_note: t("co_note"),
        mob_summary: t("mob_summary"),
        err_name: t("err_name"),
        err_phone: t("err_phone"),
        err_address: t("err_address"),
        cart_empty: t("cart_empty"),
        go_shop: t("go_shop"),
        confirm_t: t("confirm_t"),
        confirm_d: t("confirm_d"),
        confirm_keep: t("confirm_keep"),
        cliq_pay: t("cliq_pay"),
        track: t("track"),
        continue: t("continue"),
        // shared summary strings
        summary: t("summary"),
        subtotal: t("subtotal"),
        delivery: t("delivery"),
        free: t("free"),
        total: t("total"),
        free_note: t("free_note", { n: freeOver }),
        meter_away: t("meter_away"),
        meter_done: t("meter_done"),
      }}
    />
  );
}
