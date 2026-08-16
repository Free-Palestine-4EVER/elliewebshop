import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { gateState } from "@/lib/gate";
import { loadSettings } from "@/lib/firestore";
import { makeT, normalizeLang } from "@/lib/i18n";
import { LANG_COOKIE } from "@/lib/constants";
import Toast from "@/components/Toast";

/* The checkout's own root layout.
 *
 * It deliberately does NOT render the site header, the category bar, the search field, the mega
 * menu, the footer or the floating WhatsApp button. That is the whole point of a dedicated
 * checkout: every one of those is an exit, and a customer three fields from ordering should not be
 * offered six ways to wander back into the shop. What replaces them is a logo that still links
 * home, a breadcrumb back to the cart, and nothing else.
 *
 * A second root layout is possible because the storefront lives under its own route group — see
 * app/(shop)/layout.tsx.
 */

export const metadata: Metadata = {
  title: "Checkout - Ellie",
  robots: { index: false },
};

export default async function CheckoutLayout({ children }: { children: React.ReactNode }) {
  // The same pre-launch door as the storefront. Without this the checkout would be a hole straight
  // through the gate.
  const { allowed } = await gateState();
  if (!allowed) redirect("/coming-soon.html");

  const jar = await cookies();
  const lang = normalizeLang(jar.get(LANG_COOKIE)?.value);
  const s = await loadSettings();
  const { t, isAr, dir } = makeT(lang, s.copy);
  const storeName = isAr ? s.storeName_ar || s.storeName || "إيلي" : s.storeName || "Ellie";

  return (
    <html lang={lang} dir={dir} data-scroll-behavior="smooth">
      <head>
        <link rel="stylesheet" href="/assets/store.css" />
        <link rel="stylesheet" href="/assets/checkout.css" />
      </head>
      {/* `checkout` on the body is what stands the floating WhatsApp button down, in case anything
          else on the page renders it. */}
      <body className="checkout">
        <header className="co-top">
          <div className="co-top-in">
            <Link className="co-logo" href="/">
              <img src="/assets/brand/ellie-mark.png" alt="" />
              {storeName}
            </Link>
            <span className="co-secure">
              <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
                <rect x="4" y="8.5" width="12" height="8" rx="2" />
                <path d="M7 8.5V6a3 3 0 0 1 6 0v2.5" />
              </svg>
              {t("co_secure")}
            </span>
          </div>
        </header>

        <nav className="crumbs" aria-label={t("crumb_cart")}>
          <Link href="/cart">{t("crumb_cart")}</Link>
          <span className="sep">›</span>
          <span className="on">{t("crumb_info")}</span>
          <span className="sep">›</span>
          <span>{t("crumb_pay")}</span>
        </nav>

        {children}
        <Toast />
      </body>
    </html>
  );
}
