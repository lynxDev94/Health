/** The area palette (21b): the database accepts only these. */
export const AREA_COLORS = [
  "#FF7A2E",
  "#7CC4FF",
  "#C6F25B",
  "#E05BD6",
  "#FFD23F",
  "#5BE0B3",
  "#B28CFF",
  "#A3A6AB",
] as const;
export type AreaColor = (typeof AREA_COLORS)[number];

export const AREA_COLOR_NAMES: Record<AreaColor, string> = {
  "#FF7A2E": "Orange",
  "#7CC4FF": "Sky blue",
  "#C6F25B": "Lime",
  "#E05BD6": "Pink",
  "#FFD23F": "Yellow",
  "#5BE0B3": "Mint",
  "#B28CFF": "Lavender",
  "#A3A6AB": "Grey",
};

export const AREA_NAME_MAX = 30;
export const AREA_DUPLICATE = "You already have an area with this name";

/** Another of the user's areas already has this name (ignoring case). */
export function hasAreaNamed(
  name: string,
  areas: readonly { id: string; name: string }[],
  exceptId?: string,
): boolean {
  const wanted = name.trim().toLowerCase();
  return areas.some(
    (area) => area.id !== exceptId && area.name.trim().toLowerCase() === wanted,
  );
}
