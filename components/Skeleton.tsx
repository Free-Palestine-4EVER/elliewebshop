/* Loading placeholders.
 *
 * These exist for navigation, not decoration. Every storefront page is dynamic (the language is a
 * cookie), and a dynamic route WITHOUT a `loading.tsx` makes the browser sit on the old page until
 * the server responds — which reads as the app having ignored the click. Adding one does two
 * things: the transition starts immediately, and Next can partially prefetch the route when the
 * link enters the viewport instead of not at all.
 *
 * Styled only with the tokens store.css already defines, so nothing new enters the design. The
 * shapes deliberately match the real layout's boxes, so the page does not jump when it arrives.
 */

const shimmer: React.CSSProperties = {
  background: "var(--lav, #E9E7F5)",
  borderRadius: 14,
  opacity: 0.55,
};

export function CardSkeleton() {
  return (
    <div className="card" style={{ pointerEvents: "none" }}>
      <div className="img" style={{ ...shimmer, aspectRatio: "1 / 1" }} />
      <div className="bd">
        <div style={{ ...shimmer, height: 13, width: "80%", marginBottom: 8, borderRadius: 6 }} />
        <div style={{ ...shimmer, height: 11, width: "50%", marginBottom: 12, borderRadius: 6 }} />
        <div style={{ ...shimmer, height: 16, width: "38%", borderRadius: 6 }} />
      </div>
    </div>
  );
}

export function GridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <section className="grid" style={{ paddingBottom: 30 }}>
      {Array.from({ length: count }, (_, i) => (
        <CardSkeleton key={i} />
      ))}
    </section>
  );
}

export function HeadSkeleton() {
  return (
    <div className="page-head">
      <div style={{ ...shimmer, height: 30, width: 220, borderRadius: 8 }} />
    </div>
  );
}

export function PanelSkeleton({ height = 320 }: { height?: number }) {
  return <div style={{ ...shimmer, height, margin: "24px 5vw", borderRadius: 18 }} />;
}
