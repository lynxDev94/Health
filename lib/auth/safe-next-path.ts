const BASE = "http://n.invalid";

/**
 * Returns a same-origin relative path to redirect to after login, or "/".
 * Rejects absolute URLs, protocol-relative URLs ("//evil.com") and backslash tricks,
 * and the sign-in routes themselves (a "next" chain of /login links would only bounce).
 * The path is normalised first ("/./x", "/a/../x", non-ASCII) and the checks run on the
 * result, so what is checked is what the browser will open.
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/")) return "/";
  if (next.startsWith("//") || next.includes("\\")) return "/";
  if (/[\u0000-\u001f\u007f]/.test(next)) return "/";

  let url: URL;
  try {
    url = new URL(next, BASE);
  } catch {
    return "/";
  }
  if (url.origin !== BASE || url.pathname.startsWith("//")) return "/";
  const path = url.pathname + url.search + url.hash;
  if (/^\/(login|auth)([/?#]|$)/.test(path)) return "/";
  return path;
}
