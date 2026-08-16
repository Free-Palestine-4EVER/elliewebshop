import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cloud Run wants a self-contained server directory rather than the whole node_modules tree.
  // Vercel builds its own serverless output and does not want this, so it is left off there —
  // the platform sets VERCEL=1 during the build.
  output: process.env.VERCEL ? undefined : "standalone",

  images: {
    // Every product photograph lives on the Firebase Hosting site the iOS app also reads from,
    // and Firebase Storage is where admin uploads land. Nothing else is allowed through the
    // optimizer: an open `remotePatterns` turns this site into a free image CDN for strangers.
    remotePatterns: [
      { protocol: "https", hostname: "ellie-lubb.web.app" },
      { protocol: "https", hostname: "ellie-lubb.firebaseapp.com" },
      { protocol: "https", hostname: "firebasestorage.googleapis.com" },
      { protocol: "https", hostname: "storage.googleapis.com" },
    ],

    // MUST stay in sync with WIDTHS in lib/img.ts — the optimizer 400s on any width that is not
    // in one of these two lists, which would show up as a broken image, not a slow one.
    imageSizes: [64, 96, 128, 256, 384],
    deviceSizes: [512, 640, 750, 828, 1080, 1200, 1920],

    formats: ["image/avif", "image/webp"],

    // The source images carry `max-age=3600`, so without this every optimized variant would be
    // re-fetched and re-encoded hourly. The URLs are content-addressed by width and quality, so a
    // year is safe: a replaced photograph gets a new filename (the -v2 convention this project
    // already follows), never the same one with new bytes.
    minimumCacheTTL: 31_536_000,

    // Product artwork is admin-uploadable and an SVG can carry script. Left off deliberately;
    // lib/img.ts routes SVG around the optimizer instead.
    dangerouslyAllowSVG: false,
  },

  async redirects() {
    // The Python shop's pages were files. Those URLs are in bookmarks, in WhatsApp messages already
    // sent to customers, in the handover document, and possibly hardcoded in the iOS app — so they
    // have to keep working rather than 404. Permanent, because these paths are never coming back.
    //
    // This is the mirror of `href()` in lib/links.ts, which handles legacy paths that are STORED as
    // data (the hero CTA, the side cards, the starter kits) and so never reach the network at all.
    return [
      { source: "/index.html", destination: "/", permanent: true },
      { source: "/shop.html", destination: "/shop", permanent: true },
      { source: "/cart.html", destination: "/cart", permanent: true },
      { source: "/track.html", destination: "/track", permanent: true },
      {
        // `/product.html?id=p-123` → `/product/p-123`. The id moved from the query into the path,
        // so this needs `has` to capture it; a plain source match would drop it and land everyone
        // on the same page.
        source: "/product.html",
        has: [{ type: "query", key: "id", value: "(?<id>.*)" }],
        destination: "/product/:id",
        permanent: true,
      },
      // A `/product.html` with no id at all has nothing to resolve to; the shop is the honest
      // destination rather than a 404.
      { source: "/product.html", destination: "/shop", permanent: true },
    ];
  },

  async rewrites() {
    return [
      // The admin dashboard is the original 1,400-line page, served byte-for-byte from /public and
      // talking to the new /api/admin routes. A rewrite rather than a redirect so the address bar
      // still reads /admin, which is what is bookmarked, installed as a PWA, and written in the
      // handover notes.
      { source: "/admin", destination: "/admin/index.html" },
    ];
  },

  async headers() {
    return [
      {
        // Self-hosted fonts and the frozen stylesheet are served from /public, which ships
        // `max-age=0` by default. They are stable, versioned files; without this the browser
        // revalidates all 20 woff2 files on every navigation.
        source: "/assets/fonts/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/assets/brand/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800" }],
      },
    ];
  },
};

export default nextConfig;
