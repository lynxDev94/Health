/**
 * The per-device cookie that remembers the day "Pick today's 3" last opened by itself.
 * A plain module: a Server Component importing it from the client sheet would get a
 * client reference, not the string.
 */
export const TOP3_ASKED_COOKIE = "life_top3_asked";

/** A task as "Pick today's 3" lists it. */
export type Top3Candidate = { id: string; title: string; meta: string };
