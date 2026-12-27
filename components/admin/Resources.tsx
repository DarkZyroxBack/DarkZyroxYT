"use client";
import { useState } from "react";
import { db } from "@/lib/supabase";
import { formValues, Props, report, useRows } from "./shared";

export default function Resources({ say }: Props) {
  const [rows, load] = useRows("resources", "created_at", say);
  const [editing, setEditing] = useState<any>(null);
  const [kind, setKind] = useState("file");
  const [busy, setBusy] = useState(false);

  async function edit(r: any) {
    const { data } = await db().from("resource_links").select("url").eq("resource_id", r.id).maybeSingle();
    setEditing({ ...r, url: data?.url }); setKind(r.kind);
  }

  async function save(e: React.FormEvent<HTMLFormElement>) {
    const form = e.currentTarget, v = formValues(e);
    const picked = Array.from(form.querySelector<HTMLInputElement>("input[type=file]")?.files ?? []);
    setBusy(true); say("Saving...");
    const s = db();
    const row = { title: v.title, description: v.description, kind, price: Number(v.price), thumbnail_url: v.thumbnail || null };
    // New items stay hidden until their content has uploaded.
    const saved = editing
      ? await s.from("resources").update(row).eq("id", editing.id).select().single()
      : await s.from("resources").insert(row).select().single();
    let error: { message: string } | null = saved.error;
    const id: string = saved.data?.id;

    if (!error && kind === "link") ({ error } = await s.from("resource_links").upsert({ resource_id: id, url: v.url }));
    if (!error && kind !== "link") {
      for (const file of picked) {
        const name = file.webkitRelativePath || file.name;
        const path = `${id}/${crypto.randomUUID()}`; // random key, so any file name is safe
        error = (await s.storage.from("resources").upload(path, file)).error;
        if (!error) error = (await s.from("resource_files").insert({ resource_id: id, name, storage_path: path })).error;
        if (error) break;
      }
    }
    if (!error) error = (await s.from("resources").update({ published: v.published === "on" }).eq("id", id)).error;
    setBusy(false);
    if (id) load();
    if (report(say, error)) { form.reset(); setEditing(null); }
    else if (id) setEditing({ ...row, id, url: v.url });
  }

  async function removeFiles(id: string) {
    const s = db();
    const { data, error } = await s.from("resource_files").select("storage_path").eq("resource_id", id);
    if (error) return error;
    if (!data.length) return null;
    const gone = await s.storage.from("resources").remove(data.map((f) => f.storage_path));
    return gone.error ?? (await s.from("resource_files").delete().eq("resource_id", id)).error;
  }

  async function remove(id: string) {
    if (!confirm("Delete this resource and its files? Buyers will lose access.")) return;
    const error = (await removeFiles(id)) ?? (await db().from("resources").delete().eq("id", id)).error;
    if (report(say, error, "Deleted")) { load(); setEditing(null); }
  }

  const folder = kind === "folder" ? { webkitdirectory: "" } : {};
  return (
    <div className="space-y-4">
      <form key={editing?.id ?? "new"} className="card grid gap-3 sm:grid-cols-2" onSubmit={save}>
        <input className="input" name="title" placeholder="Title" defaultValue={editing?.title} required />
        <label className="text-sm">Price in coins (0 = free)<input className="input" name="price" type="number" min={0} defaultValue={editing?.price ?? 0} required /></label>
        <textarea className="input sm:col-span-2" name="description" placeholder="Description" rows={3} defaultValue={editing?.description} />
        <input className="input" name="thumbnail" type="url" placeholder="Thumbnail image link (optional)" defaultValue={editing?.thumbnail_url ?? ""} />
        <select className="input" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="file">File</option><option value="zip">ZIP</option><option value="folder">Folder</option><option value="link">External link</option>
        </select>
        {kind === "link"
          ? <input className="input sm:col-span-2" name="url" type="url" placeholder="https://" defaultValue={editing?.url} required />
          : <label className="text-sm sm:col-span-2">{editing ? "Add more files (optional)" : "Upload"}
              <input key={kind} className="input" type="file" {...folder} multiple={kind === "file"} accept={kind === "zip" ? ".zip" : undefined} required={!editing} />
            </label>}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="published" defaultChecked={editing?.published ?? true} /> Published</label>
        <div className="flex flex-wrap gap-2">
          <button className="btn" disabled={busy}>{editing ? "Save changes" : "Add resource"}</button>
          {editing && <>
            <button type="button" className="btn-ghost" onClick={async () => { if (confirm("Remove all uploaded files?")) report(say, await removeFiles(editing.id), "Files removed"); }}>Remove files</button>
            <button type="button" className="btn-ghost" onClick={() => { setEditing(null); setKind("file"); }}>Cancel</button>
          </>}
        </div>
      </form>
      <div className="card table-wrap">
        <table><tbody>{rows.map((r) => (
          <tr key={r.id}>
            <td>{r.title}</td><td>{r.kind}</td><td>{r.price} coins</td><td>{r.published ? "Published" : "Hidden"}</td>
            <td className="space-x-2 whitespace-nowrap">
              <button className="btn-ghost" onClick={() => edit(r)}>Edit</button>
              <button className="btn-ghost" onClick={() => remove(r.id)}>Delete</button>
            </td>
          </tr>
        ))}</tbody></table>
      </div>
    </div>
  );
}
