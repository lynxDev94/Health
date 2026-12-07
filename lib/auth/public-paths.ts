const PUBLIC_PATHS = ["/login", "/no-access", "/auth/callback"] as const;

/** Routes reachable without a session. Everything else requires sign-in. */
export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}
