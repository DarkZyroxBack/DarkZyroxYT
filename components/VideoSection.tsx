import type { Video } from "@/lib/youtube";
import { CHANNEL_URL } from "@/lib/env";

export default function VideoSection({ title, list }: { title: string; list: Video[] | null }) {
  return (
    <section className="mb-10">
      <h2 className="title">{title}</h2>
      {list === null && <p className="card">Videos can&apos;t be loaded right now. <a className="text-cyan-300 underline" href={CHANNEL_URL} target="_blank" rel="noreferrer">Watch on YouTube</a></p>}
      {list?.length === 0 && <p className="card">Nothing here yet.</p>}
      <div className="grid-cards">
        {list?.map((v) => (
          <article key={v.id} className="card flex flex-col gap-3 !p-3">
            <img src={v.thumb} alt="" loading="lazy" className="aspect-video w-full rounded object-cover" />
            <h3 className="line-clamp-2 font-semibold">{v.title}</h3>
            <div className="mt-auto flex gap-2">
              <a className="btn" href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noreferrer">Watch</a>
              <a className="btn-ghost" href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noreferrer">Like on YouTube</a>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
