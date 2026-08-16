import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { gateState } from "@/lib/gate";
import { loadStore } from "@/lib/firestore";
import { makeT, normalizeLang } from "@/lib/i18n";
import { LANG_COOKIE } from "@/lib/constants";
import { mediaCssVars } from "@/lib/art";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import WhatsFloat from "@/components/WhatsFloat";
import Toast from "@/components/Toast";
import ImageErrorGuard from "@/components/ImageErrorGuard";

export const metadata: Metadata = {
  // Open Graph and Twitter images have to be absolute URLs to be fetchable by anything that
  // renders a link preview. Without a base, Next resolves them against localhost and every shared
  // link previews as a broken image.
  metadataBase: new URL(process.env.SITE_ORIGIN || "https://www.anaellie.com"),
  title: "Ellie - Pet Store, Amman",
  description:
    "Food, litter, toys and gear for dogs, cats, birds and small pets. Free same-day delivery in Amman over 25 JD, cash on delivery, no card needed.",
  openGraph: {
    type: "website",
    siteName: "Ellie",
    title: "Ellie - Pet Store, Amman",
    description:
      "Food, litter, toys and gear for dogs, cats, birds and small pets. Free same-day delivery in Amman over 25 JD, cash on delivery, no card needed.",
    images: ["/assets/brand/wool/felt-hero-wide-v2.avif"],
  },
  twitter: { card: "summary_large_image" },
  icons: { icon: "/assets/brand/ellie-favicon.png" },
};

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  // The pre-launch door, checked before a single storefront byte is rendered. `/coming-soon.html`
  // is a static file in /public, so it is served without ever re-entering this layout — no loop.
  // The admin lives under its own root layout and is deliberately not behind this.
  const { allowed } = await gateState();
  if (!allowed) redirect("/coming-soon.html");

  const jar = await cookies();
  const lang = normalizeLang(jar.get(LANG_COOKIE)?.value);
  const store = await loadStore();
  const i18n = makeT(lang, store.settings.copy);

  // The footer and strip artwork are CSS backgrounds, and CSS cannot read settings. They are
  // declared `var(--art-*, url(<shipped>))` in store.css, so the shipped picture is correct with
  // no variable set at all. The old shop set these from JS after hydration, which meant an
  // overridden picture flashed the shipped one first; setting them in the server-rendered head
  // means the right picture is painted on the first frame.
  const cssVars = mediaCssVars(store.settings.media);

  return (
    // `data-scroll-behavior="smooth"` is load-bearing, not decoration.
    //
    // store.css sets `html { scroll-behavior: smooth }` so in-page anchors (the footer's link to
    // /#faq, for instance) glide instead of jumping. Next 15 and earlier silently neutralised that
    // during route transitions; Next 16 no longer does. The result was that every navigation
    // ANIMATED a scroll from wherever the visitor was up to the top of the new page — the new page
    // appeared to load part-way down and then slide up.
    //
    // This attribute restores the old behaviour: instant jump to the top on navigation, smooth
    // scrolling preserved for anchors within a page. Removing it brings the sliding back.
    <html lang={lang} dir={i18n.dir} data-scroll-behavior="smooth">
      <head>
        {/* The stylesheet is served as-is from /public rather than bundled, so it stays the
            byte-identical design system the Python shop shipped. It @imports fonts.css, which is
            why that file is preconnect-free and same-origin. */}
        <link rel="stylesheet" href="/assets/store.css" />
        {/* The cart shares its layout with the checkout — same receipt, same line items, same
            stepper — so both stylesheets load here. Without this the cart renders as raw HTML,
            which is exactly what happened the first time. */}
        <link rel="stylesheet" href="/assets/checkout.css" />
        {cssVars ? <style dangerouslySetInnerHTML={{ __html: `:root{${cssVars}}` }} /> : null}
      </head>
      <body>
        <a className="skip-link" href="#main">
          {lang === "ar" ? "تخطَّ إلى المحتوى" : "Skip to content"}
        </a>
        <Header store={store} lang={lang} />
        {children}
        <Footer store={store} lang={lang} />
        <WhatsFloat settings={store.settings} lang={lang} />
        <Toast />
        <ImageErrorGuard />
      </body>
    </html>
  );
}
