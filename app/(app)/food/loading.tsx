import { ScreenSkeleton } from "@/components/ui/screen-skeleton";

export default function Loading() {
  return <ScreenSkeleton blocks={[44, 40, 48, 140, 140]} split={3} />;
}
