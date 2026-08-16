import { GridSkeleton, HeadSkeleton } from "@/components/Skeleton";

/** Without this, clicking a category leaves the browser on the previous page until the server
 *  responds — the click appears to do nothing. See components/Skeleton.tsx. */
export default function Loading() {
  return (
    <main id="main" tabIndex={-1}>
      <HeadSkeleton />
      <GridSkeleton count={12} />
    </main>
  );
}
