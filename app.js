const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const db = CONFIG.SUPABASE_URL ? supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY) : null;
let tab = "videos", folder = null, items = [], videos = [], loading = true, me = null, staff = false, owner = false;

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
    const { data: ranks, error: rankError } = await db.rpc("coin_leaderboard");
    renderLeaderboard(rankError ? [] : (ranks || []));
  } else {
    renderLeaderboard([]);
  }
  account(); render();
}

function renderLeaderboard(rows) {
  const el = $("#leaderboard");
  if (!el) return;
  el.innerHTML = `<div class="leaderboard-head"><b>🏆 Coin Leaderboard</b><span>Top players</span></div>` +
    (rows.length ? `<div class="leaderboard-list">${rows.map((u,i) => `<div class="leaderboard-user"><b class="rank">#${i+1}</b><span class="rank-avatar">${esc(u.avatar || "🎮")}</span><span class="rank-name">${esc(u.username || "Player")}</span><b class="rank-coins">🪙 ${Number(u.coins)||0}</b></div>`).join("")}</div>`
    : `<p class="leaderboard-empty">${db ? "No players yet. Register to join the leaderboard!" : "Connect Supabase to show player coins."}</p>`);
}

function account() {
  $("#account").innerHTML = me
    ? `<div class="account-profile"><span class="avatar">${esc(me.avatar || "🎮")}</span><span><b>${esc(me.name || "Player")}</b><small>🪙 ${Number(me.coins)||0} Coins</small></span></div>
       <button data-a="profile">Edit profile</button><button data-a="daily">Daily 10</button><button data-a="share">Share site 50</button><button data-a="join">Discord 100</button><button data-a="code">Use code</button>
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
    const html = v.length ? `<div class="grid ${tab === "shorts" ? "shorts-grid" : ""}">${v.map(x => `<button class="video-card ${tab === "shorts" ? "short-card" : ""}" data-watch="${x.id}"><img src="${x.img}" alt="" loading="lazy"><span>${esc(x.title || (tab === "shorts" ? "Watch Short" : "Watch video"))}</span></button>`).join("")}</div>`
      : `<p>${q ? "Nothing found." : loading ? "Loading videos..." : "No videos to show here yet."}</p>`;
    const id = CONFIG.YOUTUBE_CHANNEL_ID.trim().slice(2);
    const pl = { videos: "UULF", shorts: "UUSH", lives: "UULV" }[tab] + id;
    const out = !v.length && !loading && !q && id
      ? `<iframe class="player" src="https://www.youtube.com/embed/videoseries?list=${pl}" title="${tab}" allow="encrypted-media; fullscreen" allowfullscreen></iframe>` : html;
    if ($("#list").dataset.html !== out) $("#list").innerHTML = $("#list").dataset.html = out;
    return;
  }
  $("#list").dataset.html = "";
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
  if (!db) return say("Supabase is not connected. Add Project URL and anon key in config.js.");
  const r = await ask("Login / Create account",
    '<label>Email</label><input name="email" type="email" placeholder="you@example.com" autocomplete="email" required><label>Password</label><input name="password" type="password" minlength="8" placeholder="At least 8 characters" autocomplete="current-password" required>',
    [["in", "Log in"], ["up", "Create account"], ["google", "Continue with Google"], ["discord", "Continue with Discord"]]);
  if (!r) return;
  const back = location.origin + location.pathname;
  if (r.action === "google" || r.action === "discord") {
    const { error } = await db.auth.signInWithOAuth({ provider: r.action, options: { redirectTo: back } });
    if (error) say(error.message);
    return;
  }
  if (!r.email || !r.password) return say("Enter your email and password.");
  let result;
  if (r.action === "in") {
    result = await db.auth.signInWithPassword({ email: r.email.trim(), password: r.password });
  } else {
    result = await db.auth.signUp({ email: r.email.trim(), password: r.password, options: { emailRedirectTo: back, data: { full_name: r.email.split("@")[0] } } });
  }
  if (result.error) return say(result.error.message);
  if (r.action === "up" && !result.data.session) {
    say("Account created! Check your email and confirm before logging in.");
  } else {
    say(r.action === "up" ? "Account created and logged in!" : "Logged in successfully!");
  }
  await refresh();
}

const actions = {
  login,
  profile: async () => {
    if (!me) return login();
    const icons = ["🎮","👑","🐱","🐺","🦊","🐼","👾","🔥","⚡","🌙","⭐","💎","🚀","🎧","🧊","🦁"];
    const options = icons.map(x => `<option value="${x}" ${x === (me.avatar || "🎮") ? "selected" : ""}>${x}</option>`).join("");
    const r = await ask("Edit your profile", `<label>Username</label><input name="name" maxlength="24" minlength="2" value="${esc(me.name || "Player")}" required><label>Profile icon</label><select name="avatar">${options}</select>`, [["save", "Save profile"]]);
    if (!r) return;
    const name = r.name.trim();
    if (name.length < 2) return say("Username must be at least 2 characters");
    const { error } = await db.from("profiles").update({ name, avatar: r.avatar }).eq("id", me.id);
    if (error) return say(error.message);
    say("Profile updated"); await refresh();
  },
  back: () => { folder = items.find(i => i.id === folder)?.parent ?? null; render(); },
  out: async () => { await db.auth.signOut(); refresh(); },
  daily: async () => { if (await rpc("daily")) { say("+10 coins"); refresh(); } },
  join: async () => { window.open(CONFIG.DISCORD, "_blank"); if (await rpc("claim_discord")) { say("+100 coins"); refresh(); } },
  share: async () => {
    const url = location.origin + location.pathname;
    try { if (navigator.share) await navigator.share({ title: "DarkZyroxYT", url }); else { await navigator.clipboard.writeText(url); say("Link copied"); } } catch { return; }
    if (await rpc("claim_share")) { say("+50 coins"); refresh(); }
  },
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
  else if (d.watch) {
    // sign-in is required once Supabase is set up
    if (db && !me) { say("Sign in to watch"); return login(); }
    const v = videos.find(x => x.id === d.watch);
    await ask(esc(v.title || "Video"), `<iframe class="player ${v.type === "shorts" ? "short-player" : ""}" src="https://www.youtube.com/embed/${v.id}?autoplay=1" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe>`, []);
    $("#box").innerHTML = "";
  }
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
  const KEY = CONFIG.YOUTUBE_API_KEY; if (!KEY) return loadWithoutKey();
  try {
    const c = JSON.parse(localStorage.getItem("yt"));
    if (c && Date.now() - c.at < 3e5) { videos = c.videos; loading = false; return render(); }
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
        const live = v.snippet.liveBroadcastContent === "live";
        out.push({ id: v.id, live, title: (live ? "LIVE: " : "") + v.snippet.title, img: v.snippet.thumbnails.medium.url,
          type: v.liveStreamingDetails ? "lives" : secs <= 180 ? "shorts" : "videos" });
      }
      if (!(pageToken = list.nextPageToken)) break;
    }
    videos = out.sort((a, b) => b.live - a.live); loading = false; render();
    try { localStorage.setItem("yt", JSON.stringify({ at: Date.now(), videos })); } catch {}
  } catch { await loadWithoutKey(); }
}

function playlistIds(list) {
  return new Promise(done => {
    const el = document.body.appendChild(document.createElement("div"));
    el.style.cssText = "position:fixed;left:-999px";
    const slot = el.appendChild(document.createElement("div"));
    let timer, player;
    const finish = ids => { clearInterval(timer); clearTimeout(limit); player?.destroy(); el.remove(); done(ids); };
    const limit = setTimeout(() => finish([]), 15000);
    player = new YT.Player(slot, { playerVars: { listType: "playlist", list }, events: { onReady: () => {
      timer = setInterval(() => { const ids = player.getPlaylist(); if (ids?.length) finish(ids); }, 500);
    } } });
  });
}

async function loadWithoutKey() {
  const id = CONFIG.YOUTUBE_CHANNEL_ID.trim().slice(2);
  await new Promise(ready => {
    window.onYouTubeIframeAPIReady = ready;
    document.head.appendChild(document.createElement("script")).src = "https://www.youtube.com/iframe_api";
  });
  videos = [];
  for (const [type, prefix] of [["videos", "UULF"], ["shorts", "UUSH"], ["lives", "UULV"]]) {
    const ids = await playlistIds(prefix + id);
    videos.push(...ids.map(v => ({ id: v, type, title: "", img: `https://i.ytimg.com/vi/${v}/mqdefault.jpg` })));
    render();
  }
  loading = false; render();
  for (let n = 0; n < videos.length; n += 8) {
    await Promise.all(videos.slice(n, n + 8).map(async v => {
      try { v.title = (await (await fetch(`https://noembed.com/embed?url=https://www.youtube.com/watch?v=${v.id}`)).json()).title || ""; } catch {}
    }));
    render();
  }
}

$("#discord").href = CONFIG.DISCORD;
$("#search").oninput = render;
db?.auth.onAuthStateChange(() => setTimeout(refresh));
refresh(); loadVideos();
