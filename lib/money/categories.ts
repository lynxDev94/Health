/** The category palette (23a, 23d): the database accepts only these. */
export const CATEGORY_COLORS = [
  "#C6F25B",
  "#FF7A2E",
  "#7CC4FF",
  "#FFD23F",
  "#E05BD6",
  "#4FD1C5",
  "#B28CFF",
  "#A3A6AB",
] as const;
export type CategoryColor = (typeof CATEGORY_COLORS)[number];

export const CATEGORY_COLOR_NAMES: Record<CategoryColor, string> = {
  "#C6F25B": "Lime",
  "#FF7A2E": "Orange",
  "#7CC4FF": "Sky blue",
  "#FFD23F": "Yellow",
  "#E05BD6": "Pink",
  "#4FD1C5": "Teal",
  "#B28CFF": "Lavender",
  "#A3A6AB": "Grey",
};

export const CATEGORY_NAME_MAX = 30;
export const CATEGORY_DUPLICATE = "You already have a category with this name";
export const OTHER_COLOR: CategoryColor = "#A3A6AB";

/** First-time setup's starter list; Other is added last by the database. */
export const STARTER_CATEGORIES: readonly {
  name: string;
  color: CategoryColor;
}[] = [
  { name: "Groceries", color: "#C6F25B" },
  { name: "Eating out", color: "#FF7A2E" },
  { name: "Utilities", color: "#7CC4FF" },
  { name: "Car", color: "#FFD23F" },
  { name: "Subscriptions", color: "#E05BD6" },
  { name: "Fun", color: "#4FD1C5" },
];

export type MoneyCategory = {
  id: string;
  name: string;
  color: CategoryColor;
  limitCents: number | null;
  isOther: boolean;
};

/** Another category already has this name (ignoring case and spaces around it). */
export function hasCategoryNamed(
  name: string,
  categories: readonly { id: string; name: string }[],
  exceptId?: string,
): boolean {
  const wanted = name.trim().toLowerCase();
  return categories.some(
    (category) =>
      category.id !== exceptId && category.name.trim().toLowerCase() === wanted,
  );
}

/** A new category starts with a colour nobody uses yet, when one is left. */
export function firstFreeColor(
  categories: readonly { color?: string }[],
): CategoryColor {
  const used = new Set(categories.map((category) => category.color));
  return (
    CATEGORY_COLORS.find((color) => !used.has(color)) ?? CATEGORY_COLORS[0]
  );
}
