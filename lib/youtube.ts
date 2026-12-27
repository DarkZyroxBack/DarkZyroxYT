import { CHANNEL_ID } from "./env";

export type Video = { id: string; title: string; thumb: string };

// YouTube keeps per-type upload playlists: UULF = videos, UUSH = shorts, UULV = live streams.
// These prefixes are not officially documented, so an empty section is handled gracefully.
export async function videos(prefix: "UULF" | "UUSH" | "UULV", count = 12): Promise<Video[] | null> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return null;
  const q = new URLSearchParams({ part: "snippet", playlistId: prefix + CHANNEL_ID.slice(2), maxResults: String(count), key });
  try {
    const res = await fetch("https://www.googleapis.com/youtube/v3/playlistItems?" + q, { next: { revalidate: 900 } });
    if (res.status === 404) return [];
    if (!res.ok) return null;
    const data = await res.json();
    return (data.items ?? []).flatMap((i: any) => {
      const s = i.snippet, t = s.thumbnails?.medium ?? s.thumbnails?.default;
      return t ? [{ id: s.resourceId.videoId, title: s.title, thumb: t.url }] : [];
    });
  } catch {
    return null;
  }
}
