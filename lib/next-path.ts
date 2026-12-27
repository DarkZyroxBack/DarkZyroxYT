// Only allow redirects to pages on this site.
export const safeNext = (value: string | null | undefined) =>
  value && value.startsWith("/") && !value.startsWith("//") && !value.includes("\\") ? value : "/wallet";
