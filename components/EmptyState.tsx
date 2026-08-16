import Link from "next/link";
import Pic from "./Pic";
import { SIZES } from "@/lib/img";

/* The standard empty state.
 *
 * An empty cart, a search with no hits and a missing product were a single emoji on white, which
 * is exactly where a shop stops looking staffed. The emoji is still here as the fallback: the
 * capture-phase image error handler unhides it and drops the broken image, so every one of these
 * degrades to the component it used to be rather than to a gap.
 */
export default function EmptyState({
  art,
  emoji,
  title,
  sub,
  ctaText,
  ctaHref = "/shop",
}: {
  art?: string;
  emoji?: string;
  title?: string;
  sub?: string;
  ctaText?: string;
  ctaHref?: string;
}) {
  return (
    <div className="empty">
      {art ? <Pic className="art" src={art} sizes={SIZES.empty} max={512} alt="" /> : null}
      {/* `[hidden]` only sets display:none in the UA stylesheet, so any author rule that sets
          display beats it. store.css carries a global `[hidden]{display:none !important}` for
          exactly this element — do not remove it. */}
      <div className="e" hidden={!!art}>
        {emoji || "🐾"}
      </div>
      <p>
        {title || ""}
        {sub ? (
          <>
            <br />
            <span className="sub">{sub}</span>
          </>
        ) : null}
      </p>
      {ctaText ? (
        <Link className="btn big" href={ctaHref}>
          {ctaText}
        </Link>
      ) : null}
    </div>
  );
}
