import Link from "next/link";
import { cookies } from "next/headers";
import Pic from "@/components/Pic";
import ProductCard from "@/components/ProductCard";
import { loadStore } from "@/lib/firestore";
import { makeT, normalizeLang } from "@/lib/i18n";
import { catName } from "@/lib/format";
import { HOME_DEFAULTS } from "@/lib/home-defaults";
import { LANG_COOKIE } from "@/lib/constants";
import { SIZES } from "@/lib/img";
import { href } from "@/lib/links";

/* The homepage.
 *
 * Every section below was rendered in the browser by an inline script in index.html, after a
 * blocking fetch of all 240 products. Nothing was on screen until that landed. It is all rendered
 * on the server now — the HTML arrives with the shop in it — and the markup is unchanged, so
 * store.css styles it exactly as before.
 */

export const revalidate = 60;

/** Trust strip. In this market the things that close a sale are delivery, cash on delivery, real
 *  stock and a phone somebody answers, not urgency. So: no countdowns, no "3 people are viewing". */
const TRUST: [string, string][] = [
  ["del", "M3 7h11v8H3zM14 10h4l3 3v2h-7z M6.5 17.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z M17.5 17.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z"],
  ["cod", "M3 6h18v12H3z M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"],
  ["gen", "M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z M9 12l2 2 4-4"],
  ["help", "M21 12a9 9 0 1 1-3.2-6.9 M12 8v4l3 2"],
];

export default async function Home() {
  const jar = await cookies();
  const lang = normalizeLang(jar.get(LANG_COOKIE)?.value);
  const store = await loadStore();
  const i18n = makeT(lang, store.settings.copy);
  const { t, isAr, pick } = i18n;
  const s = store.settings;
  const D = HOME_DEFAULTS;

  const hero = s.hero || {};
  const heroTitle = pick(hero, "title");
  const heroCta = pick(hero, "ctaText") || t("hero_cta");

  // An ABSENT key means "never edited, show what ships"; a PRESENT but empty array means "she
  // deleted these on purpose", and that must hide the section rather than resurrect the defaults
  // on the next page load.
  const own = <T,>(a: T[] | undefined, d: T[]): T[] => (Array.isArray(a) ? a : d);

  const freeOver = Number(s.freeDeliveryOver ?? 25);
  const fee = Number(s.deliveryFee ?? 2);
  // The announcement bar and the trust strip both say "دينار" in Arabic, so these rows must too.
  // Leaving the Latin "JD" here made the same price read two different ways on one page.
  const cur = isAr ? "دينار" : s.currency || "JD";
  const trustIcons = { ...D.trustIcons, ...(s.trustIcons || {}) };

  const onSale = store.products.filter((p) => p.salePrice != null && p.salePrice !== "" && p.salePrice !== 0);
  const featured = store.products.filter((p) => p.featured).slice(0, 8);
  const rest = store.products.filter((p) => !p.featured).slice(0, 8);

  const counts: Record<string, number> = {};
  for (const p of store.products) counts[p.categoryId] = (counts[p.categoryId] || 0) + 1;
  const shelves = store.categories
    .filter((c) => counts[c.id])
    .sort((a, b) => counts[b.id] - counts[a.id])
    .slice(0, 3);

  const STEPS = Array.isArray(s.steps) ? s.steps : D.steps;
  const BUNDLES = own(s.bundles, D.bundles);
  const SAYS = own(s.reviews, D.reviews);
  const FAQ = own(s.faq, D.faq);

  const areasRaw = (isAr && (s.deliveryAreas_ar || D.deliveryAreas_ar))
    ? s.deliveryAreas_ar || D.deliveryAreas_ar
    : s.deliveryAreas || D.deliveryAreas;
  const areas = String(areasRaw).split(",").map((x) => x.trim()).filter(Boolean);
  const delivLede = pick(s, "deliveryNote") || pick(D, "deliveryNote");

  const strip = s.saleStrip || {};
  const wa = (s.whatsapp || "").replace(/\D/g, "");

  return (
    <main id="main" tabIndex={-1}>
      {/* hero */}
      <section className="hero" id="hero">
        <div className="promo">
          {pick(hero, "kicker") ? <span className="k">{pick(hero, "kicker")}</span> : null}
          <h1>{heroTitle}</h1>
          <p>{pick(hero, "sub")}</p>
          <Link className="btn big" href={hero.ctaLink ? href(hero.ctaLink) : "/shop?sale=1"}>
            {heroCta}
          </Link>
          {/* Two crops of the same felted scene, not one image squashed into both shapes. The wide
              21:9 leaves its left half empty for the headline; the 4:5 leaves its top half empty,
              because on a phone the copy sits above the animals rather than beside them. <picture>
              means the phone downloads only the phone crop.
              A client who uploads one plain image in the admin still gets the old, safe, small-art
              treatment instead of having her picture stretched across the whole card. */}
          {hero.image ? (
            hero.imageMobile ? (
              <picture className="art photo">
                <source media="(max-width:900px)" srcSet={hero.imageMobile} />
                <Pic src={hero.image} sizes={SIZES.hero} max={1920} alt="" priority />
              </picture>
            ) : (
              <Pic className="art" src={hero.image} sizes={SIZES.hero} max={1920} alt="" priority />
            )
          ) : null}
        </div>
        <div className="side">
          {(hero.sideCards || []).slice(0, 2).map((c, i) => (
            <Link
              className="mini"
              key={i}
              href={href(c.link)}
              style={{ background: c.bg || "#FFF3E3" }}
            >
              <div className="t" style={{ color: c.color || "#4A3F5C" }}>
                {pick(c, "title")}
              </div>
              <div className="s" style={{ color: c.color || "#4A3F5C" }}>
                {pick(c, "sub")} →
              </div>
              {c.image ? (
                <Pic className="ph" src={c.image} sizes={SIZES.bundle} max={512} alt="" />
              ) : (
                <span className="em">{c.emoji || "🐾"}</span>
              )}
            </Link>
          ))}
        </div>
      </section>

      {/* trust strip. The delivery threshold is read from settings rather than written into the
          copy, because it can change in admin and the promise must not go stale. */}
      <section className="trust" id="trust">
        {TRUST.map(([k, d]) => (
          <div className="ti" key={k}>
            {trustIcons[k] ? (
              <Pic className="ic" src={trustIcons[k]} sizes={SIZES.icon} max={128} alt="" />
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={d} />
              </svg>
            )}
            <div>
              <b>{t(`trust_${k}_t`, k === "del" ? { n: freeOver } : undefined)}</b>
              <span>{t(`trust_${k}_d`)}</span>
            </div>
          </div>
        ))}
      </section>

      <div className="sec">
        <h2 id="shopby-h">{t("shop_by")}</h2>
      </div>

      {/* A category shows its felted-wool photograph when it has one and falls back to its emoji
          when it does not. The fallback is not decoration: categories are client-editable, so a
          category added tonight has no artwork and must still look deliberate. */}
      <section className="cats" id="cats">
        {store.categories.map((c) => (
          <Link className={`cat${c.image ? " has-img" : ""}`} key={c.id} href={`/shop?cat=${c.id}`}>
            {c.image ? (
              <div className="e">
                <Pic src={c.image} sizes={SIZES.tile} max={384} alt="" />
              </div>
            ) : (
              <div className="e">{c.emoji}</div>
            )}
            <div className="n">{catName(c, isAr)}</div>
          </Link>
        ))}
      </section>

      {/* Starter kits. A first-time owner does not know what to buy; this answers that question
          instead of making them assemble a basket from six categories. */}
      {BUNDLES.length ? (
        <>
          <div className="sec" id="bundles-sec">
            <h2 id="bundles-h">{t("bundles_h")}</h2>
            <span id="bundles-d">{t("bundles_d")}</span>
          </div>
          <section className="bundles" id="bundles">
            {BUNDLES.map((b, i) => (
              <Link
                className="bundle"
                key={i}
                href={href(b.link)}
                style={{ background: b.bg || "#EFEBF7", color: b.color || "#4A3F5C" }}
              >
                {b.image ? (
                  <Pic src={b.image} sizes={SIZES.bundle} max={512} alt="" />
                ) : (
                  <span className="em">{b.emoji || "🐾"}</span>
                )}
                <div className="t">{pick(b, "title")}</div>
                <div className="d">{pick(b, "desc")}</div>
                <div className="go">{t("bundle_go")}</div>
              </Link>
            ))}
          </section>
        </>
      ) : null}

      {/* On sale. Discounting is the strongest reason to buy today, so it goes above the editorial
          rows. The whole section removes itself when nothing is discounted rather than rendering
          an empty "On sale now" heading, which would read as a broken page. */}
      {onSale.length ? (
        <>
          <div className="sec" id="deals-sec">
            <h2 id="deals-h">{t("deals_h")}</h2>
            <Link href="/shop?sale=1" id="deals-all">
              {t("deals_all")}
            </Link>
          </div>
          <section className="grid" id="deals">
            {onSale.slice(0, 10).map((p, i) => (
              <ProductCard key={p.id} p={p} categories={store.categories} i18n={i18n} lang={lang} priority={i < 4} />
            ))}
          </section>
        </>
      ) : null}

      {featured.length ? (
        <>
          <div className="sec">
            <h2 id="feat-h">{t("featured")}</h2>
            <Link href="/shop" id="feat-all">
              {t("see_all")}
            </Link>
          </div>
          <section className="grid" id="featured">
            {featured.map((p) => (
              <ProductCard key={p.id} p={p} categories={store.categories} i18n={i18n} lang={lang} />
            ))}
          </section>
        </>
      ) : null}

      {/* Shelf spotlights: the same categories again, but merchandised wide with a live product
          count instead of as small tiles. The count is the point — it tells a customer the shelf
          is actually stocked, which a bare category name does not. */}
      <div className="sec">
        <h2 id="shelves-h">{t("shelves_h")}</h2>
      </div>
      <section className="shelves" id="shelves">
        {shelves.map((c) => (
          <Link className="shelf" key={c.id} href={`/shop?cat=${c.id}`}>
            {c.image ? (
              <Pic src={c.image} sizes={SIZES.shelf} max={640} alt="" />
            ) : (
              <span className="em">{c.emoji}</span>
            )}
            <div className="b">
              <h3>{catName(c, isAr)}</h3>
              <p>
                {counts[c.id]} {t("results")} →
              </p>
            </div>
          </Link>
        ))}
      </section>

      <div className="sec">
        <h2 id="best-h">{t("best")}</h2>
        <Link href="/shop" id="best-all">
          {t("see_all")}
        </Link>
      </div>
      <section className="grid" id="best">
        {rest.map((p) => (
          <ProductCard key={p.id} p={p} categories={store.categories} i18n={i18n} lang={lang} />
        ))}
      </section>

      {/* What customers say. Three quotes, no star-count arithmetic and no invented review totals.
          The section hides itself entirely rather than render an empty heading. */}
      {SAYS.length ? (
        <>
          <div className="sec" id="says-sec">
            <h2 id="says-h">{t("says_h")}</h2>
            <span id="says-d">{t("says_d")}</span>
          </div>
          <section className="says" id="says">
            {SAYS.map((r, i) => {
              const nm = pick(r, "name");
              return (
                <figure className="say" key={i}>
                  <div className="stars" aria-hidden="true">
                    ★★★★★
                  </div>
                  <blockquote className="q">{pick(r, "text")}</blockquote>
                  <figcaption className="w">
                    {r.pet ? (
                      <Pic className="av ph" src={r.pet} sizes={SIZES.avatar} max={128} alt="" />
                    ) : (
                      <span className="av">{nm.slice(0, 1)}</span>
                    )}
                    <span>
                      <span className="n">{nm}</span>
                      <br />
                      <span className="p">{pick(r, "where")}</span>
                    </span>
                  </figcaption>
                </figure>
              );
            })}
          </section>
        </>
      ) : null}

      {/* Three steps, because the biggest question a first-time customer has here is not "how
          much" but "what actually happens after I press the button". Saying we phone before
          packing is the reassuring part, so it is the middle step rather than a footnote. */}
      <section className="how" id="how">
        <h2>{t("how_h")}</h2>
        <div className="steps">
          {[1, 2, 3].map((i) => (
            <div className={`step${STEPS[i - 1] ? " has-img" : ""}`} key={i}>
              {STEPS[i - 1] ? <Pic src={STEPS[i - 1]} sizes={SIZES.step} max={512} alt="" /> : null}
              <div className="sb">
                <span className="num">{isAr ? ["١", "٢", "٣"][i - 1] : i}</span>
                <b>{t(`how${i}_t`)}</b>
                <span className="d">{t(`how${i}_d`)}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Delivery band. Every number here is read from settings rather than typed into the copy,
          so raising the free-delivery threshold in admin updates the promise in three places at
          once and none of them can go stale. */}
      <section className="deliv" id="deliv">
        <div>
          <h2>{t("deliv_h")}</h2>
          <p className="lede">{delivLede}</p>
          <div className="areas" role="list" aria-label={t("areas_h")}>
            {areas.map((a) => (
              <span className="area" role="listitem" key={a}>
                {a}
              </span>
            ))}
          </div>
        </div>
        <div className="facts">
          <div className="fact">
            <b>{t("fact_fee")}</b>
            <span>
              {fee} {cur}
            </span>
          </div>
          <div className="fact">
            <b>{t("fact_free")}</b>
            <span>
              {freeOver} {cur}
            </span>
          </div>
          <div className="fact">
            <b>{t("fact_when")}</b>
            <span>{t("fact_when_v")}</span>
          </div>
          <div className="fact">
            <b>{t("fact_pay")}</b>
            <span>{t("fact_pay_v")}</span>
          </div>
        </div>
      </section>

      {/* FAQ. Native <details> rather than a scripted accordion: keyboard accessible and findable
          by the browser's own in-page search for free, which a div-based one is not. */}
      {FAQ.length ? (
        <>
          <div className="sec" id="faq-sec">
            <h2 id="faq-h">{t("faq_h")}</h2>
            <span id="faq-more">{t("faq_more")}</span>
          </div>
          <section className="faq" id="faq">
            {FAQ.map((f, i) => (
              <details key={i}>
                <summary>{pick(f, "q")}</summary>
                <div className="a">{pick(f, "a")}</div>
              </details>
            ))}
          </section>
        </>
      ) : null}

      <div className="strip" id="strip">
        <div>
          <div className="t">{pick(strip, "title") || t("subscribe_t")}</div>
          <div className="d">{pick(strip, "desc") || t("subscribe_d")}</div>
        </div>
        <a className="btn" href={wa ? "https://wa.me/" + wa : "#"} target="_blank" rel="noopener">
          {t("subscribe_cta")}
        </a>
      </div>
    </main>
  );
}
