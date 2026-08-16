import { Suspense } from "react";
import { cookies } from "next/headers";
import type { Metadata } from "next";
import TrackView from "@/components/TrackView";
import { loadSettings } from "@/lib/firestore";
import { makeT, normalizeLang } from "@/lib/i18n";
import { LANG_COOKIE } from "@/lib/constants";
import { art } from "@/lib/art";

export const metadata: Metadata = {
  title: "Track your order - Ellie",
  robots: { index: false },
};

export default async function TrackPage() {
  const jar = await cookies();
  const lang = normalizeLang(jar.get(LANG_COOKIE)?.value);
  const s = await loadSettings();
  const { t, isAr } = makeT(lang, s.copy);

  return (
    <main id="main" tabIndex={-1}>
      <Suspense>
        <TrackView
          lang={lang}
          isAr={isAr}
          artUrl={art(s.media, "track")}
          labels={{
            track_t: t("track_t"),
            track_d: t("track_d"),
            order_no: t("order_no"),
            phone: t("phone"),
            track_btn: t("track_btn"),
            not_found: t("not_found"),
            st_new: t("st_new"),
            st_preparing: t("st_preparing"),
            st_delivered: t("st_delivered"),
            st_cancelled: t("st_cancelled"),
            st_new_d: t("st_new_d"),
            st_preparing_d: t("st_preparing_d"),
            st_delivered_d: t("st_delivered_d"),
          }}
        />
      </Suspense>
    </main>
  );
}
