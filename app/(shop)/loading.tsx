import { GridSkeleton, PanelSkeleton } from "@/components/Skeleton";

export default function Loading() {
  return (
    <main id="main" tabIndex={-1}>
      <PanelSkeleton height={380} />
      <GridSkeleton count={8} />
    </main>
  );
}
