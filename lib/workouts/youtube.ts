// No imports: used by client components and the server schema.

const HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);
const VIDEO_PATH = /^\/(watch|playlist)$|^\/(shorts|live|embed)\/[\w-]+\/?$/;

/**
 * A link to a YouTube video or playlist. Only known video paths pass, so YouTube's
 * own redirector (youtube.com/redirect?q=…) can't bounce a stored link off-site.
 */
export function isYouTubeVideoUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port)
    return false;
  if (url.hostname === "youtu.be") return /^\/[\w-]{6,}\/?$/.test(url.pathname);
  return HOSTS.has(url.hostname) && VIDEO_PATH.test(url.pathname);
}
