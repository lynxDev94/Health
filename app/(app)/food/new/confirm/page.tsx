import type { Metadata } from "next";

import { ScreenHeader } from "@/components/food/close-link";
import { MealEditor } from "@/components/food/meal-editor";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import type { DraftItem, LoggableSource } from "@/lib/food/constants";
import { resolveLogDate } from "@/lib/food/dates";
import { defaultMealType, hourInZone } from "@/lib/food/meal-type";
import { lookupBarcode } from "@/lib/food/open-food-facts";
import { getDayTotals, getSavedMeal } from "@/lib/food/queries";
import { BARCODE_PATTERN, mealTypeSchema } from "@/lib/food/schema";
import { getUserTargets } from "@/lib/profile/targets";

export const metadata: Metadata = { title: "Check your meal · Health" };

type Draft = {
  source: LoggableSource;
  items: DraftItem[];
  startEditing: boolean;
  note: string | null;
  savedName: string | null;
};

const EMPTY = { kcal: 0, protein: 0, carbs: 0, fat: 0 };

function manualDraft(
  note: string | null,
  barcode: string | null = null,
): Draft {
  return {
    source: barcode ? "barcode" : "manual",
    items: [{ key: "item-0", name: "", grams: 100, per100: EMPTY, barcode }],
    startEditing: true,
    note,
    savedName: null,
  };
}

async function barcodeDraft(barcode: string): Promise<Draft> {
  try {
    const result = await lookupBarcode(barcode);
    if (result.status === "not_found")
      return manualDraft(
        "This barcode isn't in Open Food Facts. Enter the values from the label.",
        barcode,
      );
    return {
      source: "barcode",
      items: [
        {
          key: "item-0",
          name: result.name,
          grams: 100,
          per100: result.per100,
          barcode,
        },
      ],
      startEditing: false,
      note: "From Open Food Facts, per 100 g. Set the grams you ate; the numbers update.",
      savedName: null,
    };
  } catch {
    return manualDraft(
      "Couldn't reach the food database. Enter it manually.",
      barcode,
    );
  }
}

async function savedDraft(userId: string, savedId: string): Promise<Draft> {
  const saved = await getSavedMeal(userId, savedId);
  if (!saved)
    return manualDraft("That saved meal is gone. Enter the meal manually.");
  return {
    source: "saved",
    items: saved.items.map((item, i) => ({
      key: `item-${i}`,
      name: item.name,
      grams: item.grams,
      barcode: item.barcode,
      per100: {
        kcal: item.kcal_per_100g,
        protein: item.protein_per_100g,
        carbs: item.carbs_per_100g,
        fat: item.fat_per_100g,
      },
    })),
    startEditing: false,
    note: `${saved.name}: change anything for this time; the saved meal stays as it is.`,
    savedName: null,
  };
}

export default async function ConfirmMealPage({
  searchParams,
}: PageProps<"/food/new/confirm">) {
  const user = await requireAppUser();
  const today = userToday(user);
  const params = await searchParams;
  const date = resolveLogDate(params.date, today);
  const requestedMeal = mealTypeSchema.safeParse(params.meal);
  const mealType = requestedMeal.success
    ? requestedMeal.data
    : defaultMealType(hourInZone(user.timezone), user.dayStartHour);

  const barcode =
    typeof params.barcode === "string" && BARCODE_PATTERN.test(params.barcode)
      ? params.barcode
      : null;
  const savedId = typeof params.saved === "string" ? params.saved : null;

  const [draft, { targets }, eaten] = await Promise.all([
    barcode
      ? barcodeDraft(barcode)
      : savedId
        ? savedDraft(user.id, savedId)
        : Promise.resolve(manualDraft(null)),
    getUserTargets(user.id, today),
    getDayTotals(user.id, date),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <ScreenHeader
        title="Check your meal"
        href={`/food/new?date=${date}&meal=${mealType}`}
      />
      <MealEditor
        date={date}
        mealType={mealType}
        source={draft.source}
        items={draft.items}
        startEditing={draft.startEditing}
        note={draft.note}
        savedName={draft.savedName}
        kcalLeft={targets ? targets.kcal - eaten.kcal : null}
        proteinLeft={targets ? targets.proteinG - eaten.protein : null}
      />
    </div>
  );
}
