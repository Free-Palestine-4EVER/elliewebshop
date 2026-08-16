import { optimized } from "@/lib/img";

/* A plain <img>, with `srcSet`/`sizes` filled in from Next's image optimizer.
 *
 * It renders EXACTLY the element store.css expects — same tag, same className, nothing wrapped
 * around it — so the frozen design is untouched while the browser gets AVIF at the right size.
 * See lib/img.ts for why this exists instead of next/image.
 */

interface Props extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src" | "srcSet" | "sizes"> {
  src: string;
  sizes: string;
  /** Largest width worth generating for this slot. */
  max?: number;
  /** The one image above the fold on each page (the hero) opts out of lazy loading — lazy-loading
   *  the LCP element delays the very thing the page is judged on. */
  priority?: boolean;
}

export default function Pic({ src, sizes, max, priority, alt = "", ...rest }: Props) {
  const o = optimized(src, sizes, max);
  return (
    <img
      {...rest}
      alt={alt}
      src={o.src}
      srcSet={o.srcSet}
      sizes={o.sizes}
      loading={priority ? "eager" : "lazy"}
      decoding={priority ? "sync" : "async"}
      // eslint-disable-next-line @next/next/no-img-element
      {...(priority ? { fetchPriority: "high" as const } : {})}
    />
  );
}
