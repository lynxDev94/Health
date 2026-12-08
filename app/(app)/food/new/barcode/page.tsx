import type { Metadata } from "next";

import { BarcodeScanner } from "@/components/food/barcode-scanner";
import { ScreenHeader } from "@/components/food/close-link";
import { requireAppUser } from "@/lib/auth/session";
import { todayInZone } from "@/lib/dates/today-in-zone";
import { resolveLogDate } from "@/lib/food/dates";
import { mealTypeSchema } from "@/lib/food/schema";

export const metadata: Metadata = { title: "Scan a barcode · Health" };

export default async function BarcodePage({
  searchParams,
}: PageProps<"/food/new/barcode">) {
  const user = await requireAppUser();
  const params = await searchParams;
  const date = resolveLogDate(params.date, todayInZone(user.timezone));
  const meal = mealTypeSchema.catch("snack").parse(params.meal);

  return (
    <div className="flex flex-col gap-4">
      <ScreenHeader
        title="Barcode"
        href={`/food/new?date=${date}&meal=${meal}`}
      />
      <BarcodeScanner date={date} meal={meal} />
      <p className="text-xs text-muted-foreground">
        Product data from Open Food Facts (openfoodfacts.org), shared under the
        Open Database License.
      </p>
    </div>
  );
}
