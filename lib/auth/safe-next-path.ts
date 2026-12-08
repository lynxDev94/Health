/**
 * Returns a same-origin relative path to redirect to after login, or "/".
 * Rejects absolute URLs, protocol-relative URLs ("//evil.com") and backslash tricks,
 * and the sign-in routes themselves (a "next" chain of /login links would only bounce).
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/")) return "/";
  if (next.startsWith("//") || next.includes("\\")) return "/";
  if (/[\u0000-\u001f]/.test(next)) return "/";
  if (/^\/(login|auth)([/?#]|$)/.test(next)) return "/";
  return next;
}
