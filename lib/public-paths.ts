/**
 * Informational routes that no overlay (welcome screen, profile invitation) may
 * cover, so they are always readable. Exact matches only. This grants or
 * restricts no access — the whole app is public (docs/PUBLIC_ACCESS.md). Keep in
 * sync with the pages under app/{privacy,terms,ai-disclaimer}.
 */
export const PUBLIC_INFO_PATHS = [
  "/privacy",
  "/terms",
  "/ai-disclaimer",
] as const;

/** Whether `pathname` is one of the info pages (exact match). */
export function isPublicInfoPath(pathname: string | null): boolean {
  if (!pathname) return false;
  return (PUBLIC_INFO_PATHS as readonly string[]).includes(pathname);
}
