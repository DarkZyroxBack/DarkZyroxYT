const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const db = CONFIG.SUPABASE_URL ? supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY) : null;
let tab = "videos", folder = null, items = [], videos = [], me = null, staff = false, owner = false;

function say(t) { $("#msg").textContent = t; clearTimeout(say.t); say.t = setTimeout(() => $("#msg").textContent = "", 4000); }
async function rpc(fn, args) {
  if (!db) return say("Setup not finished: see README");
  const { data, error } = await db.rpc(fn, args);
  if (error) { say(error.message); return null; }
  return data ?? true;
}

async function refresh() {
  if (db) {
    const user = (await db.auth.getSession()).data.session?.user;
    me = user ? (await db.from("profiles").select().eq("id", user.id).single()).data : null;
    owner = user ? (await db.rpc("is_owner")).data === true : false;
    staff = owner || me?.role === "admin";
    items = (await db.from("items").select().order("name")).data || [];
  }
  account(); render();
}

function account() {
  $("#account").innerHTML = me
    ? `<b>${esc(me.name)}: ${me.coins} coins</b><br><button data-a="daily">Daily 20</button><button data-a="join">Discord 50</button><button data-a="code">Use code</button>
       ${owner ? '<button data-a="admin">Admins</button><button data-a="newcode">New code</button>' : ""}<button data-a="out">Log out</button>`
    : `<button data-a="login">Log in / Register</button>`;
}

function render() {
  $("#tabs").innerHTML = ["videos", "shorts", "lives", "resources"]
    .map(t => `<button data-tab="${t}" class="${t === tab ? "on" : ""}">${t[0].toUpperCase() + t.slice(1)}</button>`).join("");
  const q = $("#search").value.trim().toLowerCase();
  if (tab !== "resources") {
    $("#tools").innerHTML = "";
    const v = videos.filter(x => x.type === tab && x.title.toLowerCase().includes(q));
    const id = CONFIG.YOUTUBE_CHANNEL_ID.trim();
    const pl = /^UC[\w-]{22}$/.test(id) && { videos: "UULF", shorts: "UUSH", lives: "UULV" }[tab] + id.slice(2);
    const html = v.length ? `<div class="grid">${v.map(x => `<a href="https://youtu.be/${x.id}" target="_blank" rel="noopener"><img src="${x.img}" alt="" loading="lazy">${esc(x.title)}</a>`).join("")}</div>`
      : videos.length ? "<p>Nothing found.</p>"
      : pl ? `<iframe class="player" src="https://www.youtube.com/embed/videoseries?list=${pl}" title="DarkZyroxYT ${tab}" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe>`
      : '<div class="empty"><h3>Videos are not connected yet</h3><p>Site owner: add your YouTube channel ID in config.js.</p></div>';
    if ($("#list").innerHTML !== html) $("#list").innerHTML = html;
    return;
  }
  $("#tools").innerHTML = (folder ? '<button data-a="back">Back</button>' : "") + (staff ? '<button data-a="add">Add folder, file or link</button>' : "");
  const shown = items.filter(i => q ? i.name.toLowerCase().includes(q) : i.parent === folder);
  $("#list").innerHTML = shown.map(i => `<div class="row"><span>${i.kind}: ${esc(i.name)}</span>
    <button data-open="${i.id}">${i.cost ? "Unlock / open (" + i.cost + " coins)" : "Open"}</button>
    ${staff ? `<button data-del="${i.id}">Delete</button>` : ""}</div>`).join("") || "<p>Nothing found.</p>";
}

function ask(title, fields, buttons) {
  const box = $("#box");
  box.innerHTML = `<form method="dialog"><h3>${title}</h3>${fields}${buttons.map(b => `<button value="${b[0]}">${b[1]}</button>`).join("")}<button value="" formnovalidate>Close</button></form>`;
  box.returnValue = ""; box.showModal();
  return new Promise(done => box.onclose = () => done(box.returnValue && { action: box.returnValue, ...Object.fromEntries(new FormData(box.querySelector("form"))), file: box.querySelector("[type=file]")?.files[0] }));
}

async function login() {
  if (!db) return say("Setup not finished: see README");
  const r = await ask("Log in or register",
    '<input name="email" type="email" placeholder="Email"><input name="password" type="password" minlength="8" placeholder="Password">',
    [["in", "Log in"], ["up", "Register"], ["google", "Connect with Google"], ["discord", "Connect with Discord"]]);
  if (!r) return;
  const back = location.origin + location.pathname;
  if (r.action === "google" || r.action === "discord") return db.auth.signInWithOAuth({ provider: r.action, options: { redirectTo: back } });
  const { error } = r.action === "in" ? await db.auth.signInWithPassword(r)
    : await db.auth.signUp({ email: r.email, password: r.password, options: { emailRedirectTo: back } });
  say(error ? error.message : r.action === "up" ? "Check your email to confirm" : "Logged in");
  refresh();
}

const actions = {
  login,
  back: () => { folder = items.find(i => i.id === folder)?.parent ?? null; render(); },
  out: async () => { await db.auth.signOut(); refresh(); },
  daily: async () => { if (await rpc("daily")) { say("+20 coins"); refresh(); } },
  join: async () => { window.open(CONFIG.DISCORD, "_blank"); if (await rpc("claim_discord")) { say("+50 coins"); refresh(); } },
  code: async () => { const r = await ask("Use a code", '<input name="c" required>', [["ok", "Redeem"]]); if (r && await rpc("redeem", { c: r.c })) { say("Coins added"); refresh(); } },
  newcode: async () => { const r = await ask("New coin code", '<input name="c" placeholder="Code" required><input name="n" type="number" min="1" placeholder="Coins" required>', [["ok", "Create"]]); if (r && await rpc("add_code", { c: r.c, n: +r.n })) say("Code created"); },
  admin: async () => { const r = await ask("Manage admins", '<input name="e" type="email" placeholder="Their email" required>', [["add", "Make admin"], ["del", "Remove admin"]]); if (r && await rpc("set_admin", { e: r.e, make: r.action === "add" })) say("Saved"); },
  add: async () => {
    const r = await ask("Add to resources", '<select name="kind"><option>folder</option><option>file</option><option>link</option></select><input name="name" placeholder="Name" required><input name="cost" type="number" min="0" value="0" aria-label="Coin price"><input name="url" type="url" placeholder="https:// link"><input type="file" aria-label="Or upload a file">', [["ok", "Add"]]);
    if (!r) return;
    let url = r.url;
    if (r.file) {
      const path = crypto.randomUUID() + "/" + r.file.name.replace(/[^\w.-]/g, "_");
      say("Uploading...");
      const { error } = await db.storage.from("files").upload(path, r.file);
      if (error) return say(error.message);
      url = db.storage.from("files").getPublicUrl(path).data.publicUrl;
    }
    if (await rpc("add_item", { n: r.name, k: r.kind, p: folder, c: +r.cost, u: url })) refresh();
  }
};

document.addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return;
  const d = b.dataset;
  if (d.tab) { tab = d.tab; render(); }
  else if (d.a) actions[d.a]();
  else if (d.open) {
    const item = items.find(i => i.id === +d.open);
    const url = await rpc("open_item", { i: item.id });
    if (!url) return;
    if (item.kind === "folder") { folder = item.id; $("#search").value = ""; }
    else await ask(esc(item.name), `<p><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">Open ${item.kind}</a></p>`, []);
    refresh();
  } else if (d.del && (await ask("Delete this and everything inside?", "", [["yes", "Delete"]]))) {
    await db.from("items").delete().eq("id", +d.del); refresh();
  }
});

async function loadVideos() {
  const KEY = CONFIG.YOUTUBE_API_KEY; if (!KEY) return;
  try {
    const c = JSON.parse(localStorage.getItem("yt"));
    if (c && Date.now() - c.at < 9e5) { videos = c.videos; return render(); }
  } catch {}
  const get = async (path, p) => {
    const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams({ ...p, key: KEY })}`);
    if (!r.ok) throw Error(); return r.json();
  };
  try {
    const ch = await get("channels", { part: "contentDetails", ...(CONFIG.YOUTUBE_CHANNEL_ID ? { id: CONFIG.YOUTUBE_CHANNEL_ID } : { forHandle: CONFIG.YOUTUBE_HANDLE }) });
    const playlistId = ch.items[0].contentDetails.relatedPlaylists.uploads;
    let pageToken = "", out = [];
    for (let n = 0; n < 4; n++) {
      const list = await get("playlistItems", { part: "contentDetails", playlistId, maxResults: 50, pageToken });
      const info = await get("videos", { part: "snippet,contentDetails,liveStreamingDetails", id: list.items.map(x => x.contentDetails.videoId).join() });
      for (const v of info.items) {
        const m = v.contentDetails.duration?.match(/^PT(?:(\d+)M)?(?:(\d+)S)?$/);
        const secs = m ? (+m[1] || 0) * 60 + (+m[2] || 0) : 9999;
        out.push({ id: v.id, title: v.snippet.title, img: v.snippet.thumbnails.medium.url,
          type: v.liveStreamingDetails ? "lives" : secs <= 180 ? "shorts" : "videos" });
      }
      if (!(pageToken = list.nextPageToken)) break;
    }
    videos = out; render();
    try { localStorage.setItem("yt", JSON.stringify({ at: Date.now(), videos })); } catch {}
  } catch { say("Could not load YouTube videos. Check the API key and handle."); }
}

$("#discord").href = CONFIG.DISCORD;
$("#search").oninput = render;
db?.auth.onAuthStateChange(() => setTimeout(refresh));
refresh(); loadVideos();
