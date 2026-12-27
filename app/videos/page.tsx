import VideoSection from "@/components/VideoSection";
import { videos } from "@/lib/youtube";
import { CHANNEL_URL } from "@/lib/env";

export const revalidate = 900;

export default async function Videos() {
  const [long, shorts, live] = await Promise.all([videos("UULF"), videos("UUSH"), videos("UULV")]);
  return (
    <>
      <a className="btn-alt mb-6" href={`${CHANNEL_URL}?sub_confirmation=1`} target="_blank" rel="noreferrer">Subscribe to DarkZyroxYT</a>
      <VideoSection title="Videos" list={long} />
      <VideoSection title="Shorts" list={shorts} />
      <VideoSection title="Live streams" list={live} />
    </>
  );
}
