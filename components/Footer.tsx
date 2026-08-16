import Link from "next/link";
import { makeT } from "@/lib/i18n";
import { catName } from "@/lib/format";
import type { Lang, StoreData } from "@/lib/types";

/* The footer.
 *
 * Built from live data, never from a hand-written list: the Shop column is the actual categories,
 * and every contact row drops itself unless its setting holds a value. A footer link that resolves
 * to "#" reads as an abandoned shop, which is the exact opposite of what this block exists to do.
 */

function Row({
  label,
  value,
  href,
  ext,
  ltr,
}: {
  label: string;
  value: string;
  href?: string;
  ext?: boolean;
  ltr?: boolean;
}) {
  if (!value) return null;
  return (
    <li>
      <span className="k">{label}</span>
      {href ? (
        <a
          href={href}
          {...(ltr ? { dir: "ltr" as const } : {})}
          {...(ext ? { target: "_blank", rel: "noopener" } : {})}
        >
          {value}
        </a>
      ) : (
        <span className="v" {...(ltr ? { dir: "ltr" as const } : {})}>
          {value}
        </span>
      )}
    </li>
  );
}

export default function Footer({ store, lang }: { store: StoreData; lang: Lang }) {
  const { t, isAr } = makeT(lang, store.settings.copy);
  const s = store.settings;

  const wa = (s.whatsapp || "").replace(/\D/g, "");
  const tel = (s.phone || "").trim();
  const storeName = isAr ? s.storeName_ar || s.storeName || "إيلي" : s.storeName || "Ellie";
  const cats = (store.categories || []).slice(0, 6);
  // Rendered on the server, so this is the server's year. That is the same year the visitor is in
  // for every practical purpose, and it avoids a hydration mismatch on New Year's Eve.
  const year = new Date().getFullYear();

  return (
    <footer className="site" id="site-footer">
      <span className="fveil" aria-hidden="true" />
      <div className="fmain">
        <div className="fbrand">
          <Link className="flogo" href="/">
            <img src="/assets/brand/ellie-mark-cream.png" alt="" />
            <span>{storeName}</span>
          </Link>
          <p className="ftag">{t("f_tagline")}</p>
          <p className="fplace">{isAr ? "عمّان · الأردن" : "Amman · Jordan · عمّان"}</p>
        </div>

        <nav className="fcol" aria-label={t("f_shop_h")}>
          <h3>{t("f_shop_h")}</h3>
          <ul>
            <li>
              <Link href="/shop">{t("all")}</Link>
            </li>
            {cats.map((c) => (
              <li key={c.id}>
                <Link href={`/shop?cat=${c.id}`}>{catName(c, isAr)}</Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav className="fcol" aria-label={t("f_help_h")}>
          <h3>{t("f_help_h")}</h3>
          <ul>
            <li>
              <Link href="/shop?sale=1">{t("deals_h")}</Link>
            </li>
            <li>
              <Link href="/cart">{t("f_cart")}</Link>
            </li>
            <li>
              <Link href="/track">{t("track")}</Link>
            </li>
            <li>
              <Link href="/#faq">{t("f_faq")}</Link>
            </li>
            {wa ? (
              <li>
                <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener">
                  {t("footer_wa")}
                </a>
              </li>
            ) : null}
          </ul>
        </nav>

        <div className="fcard">
          <h3>{t("f_reach_h")}</h3>
          <ul className="fmeta">
            {/* `ltr` is forced on the VALUE, not the row: a phone number is a left-to-right
                sequence even inside Arabic, and without it the leading "+" renders at the far END
                of the number, which is simply a wrong phone number on screen. */}
            <Row
              label={t("f_wa_l")}
              value={wa ? "+" + wa : ""}
              href={wa ? "https://wa.me/" + wa : ""}
              ext
              ltr
            />
            <Row
              label={t("f_phone_l")}
              value={tel}
              href={tel ? "tel:" + tel.replace(/\s/g, "") : ""}
              ltr
            />
            <Row label={t("f_hours_l")} value={t("f_hours")} />
            {s.instagram ? <Row label="Instagram" value="Instagram" href={s.instagram} ext /> : null}
          </ul>
          {wa ? (
            <a className="fcta" href={`https://wa.me/${wa}`} target="_blank" rel="noopener">
              {t("subscribe_cta")}
            </a>
          ) : null}
        </div>
      </div>

      <div className="fbar">
        <span>
          © {year} {storeName}. {t("f_rights")}
        </span>
        <span className="fchips">
          <span className="fchip">{t("f_cod")}</span>
          <span className="fchip">{t("f_amman")}</span>
        </span>
        <span>{t("f_made")} 🐾</span>
      </div>
    </footer>
  );
}
