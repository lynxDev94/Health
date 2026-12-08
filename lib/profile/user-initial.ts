/** The letter on the avatar (Today, Settings): the name's first letter, or "ME" without one. */
export function userInitial(displayName: string | null | undefined): string {
  return (displayName?.trim()[0] ?? "Me").toUpperCase();
}
