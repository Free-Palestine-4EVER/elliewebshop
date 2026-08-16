import { HeadSkeleton, PanelSkeleton } from "@/components/Skeleton";

export default function Loading() {
  return (
    <main id="main" tabIndex={-1}>
      <HeadSkeleton />
      <PanelSkeleton height={360} />
    </main>
  );
}
