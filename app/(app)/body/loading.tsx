import { ScreenSkeleton } from "@/components/ui/screen-skeleton";

export default function Loading() {
  return <ScreenSkeleton blocks={[120, 200, 160]} split={2} />;
}
