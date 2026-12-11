/**
 * Request header proxy.ts sets to the path being rendered, so requireAppUser() can send a
 * page of a space that is off elsewhere. The proxy always overwrites it, so a client
 * can't choose it (and it only ever moves the user between their own pages).
 */
export const APP_PATH_HEADER = "x-app-path";
