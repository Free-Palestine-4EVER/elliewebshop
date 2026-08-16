/* Legacy URL normalisation.
 *
 * The Python shop's pages were files: `/shop.html`, `/product.html?id=p-123`, `/cart.html`,
 * `/track.html`. Those paths are stored as DATA — the hero's CTA link, the two hero side cards, and
 * every starter-kit tile keep their destination in the settings document, which the shop owner
 * edits in the admin. Rebuilding the routes as `/shop` and `/product/[id]` therefore broke every one
 * of those stored links, and they 404'd: five dead links on the homepage.
 *
 * Cleaning the seed file alone would not have been enough, for two reasons:
 *
 *   1. The live settings document in Firestore still holds the old paths, and this codebase cannot
 *      rewrite it without credentials.
 *   2. The owner has a year of habit and a handover document full of `/shop.html?cat=…`. The next
 *      link she pastes into the admin will be a legacy one.
 *
 * So every settings-driven destination is passed through `href()` at render time. It is a pure
 * string rewrite with no I/O — cheap enough to run on every link on every render, and it means a
 * legacy path can never reach the DOM regardless of what is stored.
 *
 * `next.config.ts` also redirects the legacy paths themselves, which covers the other direction:
 * old bookmarks, links already shared on WhatsApp, and anything the iOS app has hardcoded.
 */

export function href(raw: string | undefined | null): string {
  const value = (raw || "").trim();
  if (!value) return "/shop";

  // Leave anything that is not an internal path alone: absolute URLs, mailto:, tel:, and bare
  // fragments are all legitimate destinations for these fields.
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith("//") || value.startsWith("#")) {
    return value;
  }

  const [pathAndQuery, hash = ""] = value.split("#", 2);
  const [path, query = ""] = pathAndQuery.split("?", 2);
  const suffix = (query ? `?${query}` : "") + (hash ? `#${hash}` : "");

  switch (path) {
    case "/index.html":
    case "/index.htm":
      return "/" + suffix;

    case "/shop.html":
      return "/shop" + suffix;

    case "/cart.html":
      return "/cart" + suffix;

    case "/track.html":
      return "/track" + suffix;

    case "/product.html": {
      // The id moved from a query parameter into the path segment.
      const id = new URLSearchParams(query).get("id");
      if (!id) return "/shop";
      const rest = new URLSearchParams(query);
      rest.delete("id");
      const remaining = rest.toString();
      return `/product/${encodeURIComponent(id)}${remaining ? `?${remaining}` : ""}${hash ? `#${hash}` : ""}`;
    }

    default:
      return value;
  }
}
