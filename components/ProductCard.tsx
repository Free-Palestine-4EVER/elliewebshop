import Link from "next/link";
import Pic from "./Pic";
import QuickAdd from "./QuickAdd";
import { FallbackArt } from "@/lib/art";
import { SIZES } from "@/lib/img";
import { catName, money, nameOf, priceOf, stockOf } from "@/lib/format";
import type { I18n } from "@/lib/i18n";
import type { Category, Lang, Product } from "@/lib/types";

function Badge({ p, i18n }: { p: Product; i18n: I18n }) {
  const { t } = i18n;
  const pr = priceOf(p);
  if (stockOf(p) <= 0) return <span className="b out">{t("out")}</span>;
  if (pr.sale != null) {
    const pct = Math.round((1 - pr.now / pr.base) * 100);
    // dir="ltr" for the same reason the prices and the phone numbers carry it: the minus is a
    // bidi-neutral character, so in an Arabic paragraph "−17%" reorders to "17%−" and the sign
    // lands on the wrong end of the number.
    return (
      <span className="b sale" dir="ltr">
        −{pct}%
      </span>
    );
  }
  const badge = (p.badge || "").toLowerCase();
  if (badge === "bestseller") return <span className="b best">{t("bestseller")}</span>;
  if (badge === "new") return <span className="b new">{t("new_b")}</span>;
  if (p.badge) return <span className="b">{p.badge}</span>;
  return null;
}

export default function ProductCard({
  p,
  categories,
  i18n,
  lang,
  priority,
}: {
  p: Product;
  categories: Category[];
  i18n: I18n;
  lang: Lang;
  /** The first row of a grid is above the fold; lazy-loading it delays the LCP image. */
  priority?: boolean;
}) {
  const { t, isAr } = i18n;
  const pr = priceOf(p);
  const img = (p.images && p.images[0]) || "";
  const cat = categories.find((c) => c.id === p.categoryId);
  const soldOut = stockOf(p) <= 0;
  const meta = [p.brand, cat ? catName(cat, isAr) : ""].filter(Boolean).join(" · ");
  const name = nameOf(p, isAr);

  return (
    <Link className="card" href={`/product/${encodeURIComponent(p.id)}`}>
      <div className="img">
        <Badge p={p} i18n={i18n} />
        {img ? (
          <Pic src={img} sizes={SIZES.card} max={512} alt={name} priority={priority} />
        ) : (
          <FallbackArt product={p} />
        )}
      </div>
      <div className="bd">
        <h3>{name}</h3>
        <div className="m">{meta}</div>
        <div className="prow">
          {/* Same reasoning as the footer's phone numbers: a price is a left-to-right sequence
              even inside Arabic. Without an explicit dir the bidi algorithm can reorder and merge
              the two adjacent numbers, which reads as a garbled range rather than two prices. */}
          <span className="price">
            {pr.sale != null ? <s dir="ltr">{money(pr.base, lang)}</s> : null}
            <span dir="ltr">{money(pr.now, lang)}</span>
          </span>
          <QuickAdd
            productId={p.id}
            variable={p.type === "variable"}
            disabled={soldOut}
            label={t("add")}
            added={t("added")}
          />
        </div>
      </div>
    </Link>
  );
}
