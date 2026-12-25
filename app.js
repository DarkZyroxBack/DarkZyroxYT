const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const db = CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY
  ? supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY)
  : null;

let tab = "videos", folder = null, items = [], videos = [], loading = true;
let me = null, staff = false, owner = false, ytApiPromise = null;

function say(message) {
  const el = $("#msg");
  if (!el) return;
  el.textContent = String(message ?? "");
  clearTimeout(say.timer);
  say.timer = setTimeout(() => { el.textContent = ""; }, 5500);
}

async function rpc(name, args = {}) {
  if (!db) { say("Supabase is not connected. Follow the README setup first."); return null; }
  const { data, error } = await db.rpc(name, args);
  if (error) { say(error.message); return null; }
  return data ?? true;
}

function absoluteRedirectUrl() { return `${location.origin}${location.pathname}`; }

async function refresh() {
  if (db) {
    const { data: sessionData } = await db.auth.getSession();
    const user = sessionData?.session?.user ?? null;
    me = null; owner = false; staff = false;
    if (user) {
      const { data: profile, error } = await db.from("profiles")
        .select("id,name,avatar,coins,role").eq("id", user.id).maybeSingle();
      if (profile) me = { ...profile, email: user.email };
      else if (error) say(`Profile setup issue: ${error.message}. Run setup.sql in Supabase.`);
      const { data: isOwner } = await db.rpc("is_owner");
      owner = isOwner === true;
      staff = owner || me?.role === "admin";
    }
    const { data: resourceItems } = await db.from("items").select("id,name,kind,parent,cost").order("name");
    items = resourceItems || [];
    const { data: ranks, error: rankError } = await db.rpc("coin_leaderboard");
    renderLeaderboard(rankError ? [] : (ranks || []));
  } else {
    me = null; staff = false; owner = false; items = [];
    renderLeaderboard([]);
  }
  account(); render();
}

function renderLeaderboard(rows) {
  const el = $("#leaderboard");
  if (!el) return;
  el.innerHTML = `<div class="leaderboard-head"><b>🏆 Coin Leaderboard</b><span>Top players</span></div>` +
    (rows.length ? `<div class="leaderboard-list">${rows.map((u, i) => `
      <div class="leaderboard-user"><b class="rank">#${i + 1}</b>
      <span class="rank-avatar">${esc(u.avatar || "🎮")}</span>
      <span class="rank-name">${esc(u.username || "Player")}</span>
      <b class="rank-coins">🪙 ${Number(u.coins) || 0}</b></div>`).join("")}</div>`
      : `<p class="leaderboard-empty">${db ? "No players yet. Register to join the leaderboard!" : "Connect Supabase to show player coins."}</p>`);
}

function account() {
  const el = $("#account");
  if (!el) return;
  if (!me) {
    el.innerHTML = `<button data-a="login">Log in / Register</button>`;
    return;
  }
  el.innerHTML = `
    <div class="account-profile"><span class="avatar">${esc(me.avatar || "🎮")}</span>
      <span><b>${esc(me.name || "Player")}</b><small>🪙 ${Number(me.coins) || 0} Coins</small></span></div>
    <button data-a="profile">Edit profile</button>
    <button data-a="daily">Daily +10</button>
    <button data-a="shareSite">Share site +50</button>
    <button data-a="discord">Discord visit +100</button>
    <button data-a="code">Redeem code</button>
    ${owner ? '<button data-a="admin">Admins</button><button data-a="newcode">New code</button>' : ""}
    <button data-a="out">Log out</button>`;
}

function render() {
  const tabs = $("#tabs");
  if (!tabs) return;
  tabs.innerHTML = ["videos", "shorts", "lives", "resources"]
    .map((t) => `<button data-tab="${t}" class="${t === tab ? "on" : ""}">${t[0].toUpperCase() + t.slice(1)}</button>`).join("");
  const query = $("#search")?.value.trim().toLowerCase() || "";

  if (tab !== "resources") {
    $("#tools").innerHTML = `<p class="reward-hint">${tab === "lives" ? "Live streams are available to watch." : "Enjoy watching! Coins are earned from website-only activities, not YouTube views or engagement."}</p>`;
    const found = videos.filter((v) => v.type === tab && String(v.title || "").toLowerCase().includes(query));
    const cards = found.length ? `<div class="grid ${tab === "shorts" ? "shorts-grid" : ""}">${found.map((v) => `
      <button class="video-card ${tab === "shorts" ? "short-card" : ""}" data-watch="${esc(v.id)}">
        <img src="${esc(v.img)}" alt="" loading="lazy">
        <span>${esc(v.title || (tab === "shorts" ? "Watch Short" : "Watch video"))}</span>
      </button>`).join("")}</div>` : `<p class="empty">${query ? "Nothing found." : loading ? "Loading videos..." : "No videos to show here yet."}</p>`;
    $("#list").dataset.html = cards;
    $("#list").innerHTML = cards;
    return;
  }

  $("#tools").innerHTML = (folder ? '<button data-a="back">Back</button>' : "") +
    (staff ? '<button data-a="add">Add folder, file or link</button>' : "");
  const shown = items.filter((item) => query ? item.name.toLowerCase().includes(query) : item.parent === folder);
  $("#list").innerHTML = shown.map((item) => `
    <div class="row"><span>${esc(item.kind)}: ${esc(item.name)}</span>
    <button data-open="${item.id}">${item.cost ? `Unlock / open (${item.cost} coins)` : "Open"}</button>
    ${staff ? `<button data-del="${item.id}">Delete</button>` : ""}</div>`).join("") || '<p class="empty">Nothing found.</p>';
}

function ask(title, fields, buttons) {
  const dialog = $("#box");
  dialog.innerHTML = `<form method="dialog"><h3>${title}</h3>${fields}${buttons.map((b) =>
    `<button value="${esc(b[0])}">${esc(b[1])}</button>`).join("")}<button value="" formnovalidate>Close</button></form>`;
  dialog.returnValue = ""; dialog.showModal();
  return new Promise((resolve) => {
    dialog.onclose = () => resolve(dialog.returnValue && {
      action: dialog.returnValue,
      ...Object.fromEntries(new FormData(dialog.querySelector("form"))),
      file: dialog.querySelector('[type="file"]')?.files[0],
    });
  });
}

async function login() {
  if (!db) return say("Setup not finished: add your Supabase URL and anon key to config.js, then run setup.sql.");
  const result = await ask("Welcome to DarkZyroxYT", `
    <p class="form-note">Use your email and password. Create an account once, then log in any time.</p>
    <label>Email address</label><input name="email" type="email" placeholder="you@example.com" autocomplete="email" required>
    <label>Password</label><input name="password" type="password" minlength="8" placeholder="At least 8 characters" autocomplete="current-password">
    <p class="form-note">Verify your email to receive the one-time +500 coin welcome bonus.</p>`, [
      ["in", "Log in"], ["up", "Create account"], ["reset", "Forgot password"],
      ["google", "Continue with Google"], ["discord", "Continue with Discord"],
    ]);
  if (!result) return;
  const email = String(result.email || "").trim().toLowerCase();
  const password = String(result.password || "");
  if (result.action === "google" || result.action === "discord") {
    const { error } = await db.auth.signInWithOAuth({ provider: result.action, options: { redirectTo: absoluteRedirectUrl() } });
    if (error) say(error.message);
    return;
  }
  if (!email) return say("Enter your email address.");
  if (result.action === "reset") {
    const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: absoluteRedirectUrl() });
    if (error) say(error.message); else say("Password reset link sent. Check your email inbox.");
    return;
  }
  if (password.length < 8) return say("Password must be at least 8 characters.");
  const response = result.action === "in"
    ? await db.auth.signInWithPassword({ email, password })
    : await db.auth.signUp({ email, password, options: { emailRedirectTo: absoluteRedirectUrl(), data: { full_name: email.split("@")[0] } } });
  if (response.error) return say(response.error.message);
  if (result.action === "up" && !response.data.session) {
    say("Account created! Confirm your email to receive +500 coins, then log in.");
  } else {
    say(result.action === "up" ? "Account created! +500 email-verification coins may be added." : "Logged in successfully!");
    await refresh();
  }
}

async function profile() {
  if (!me) return login();
  const icons = ["🎮", "👑", "🐱", "🐺", "🦊", "🐼", "👾", "🔥", "⚡", "🌙", "⭐", "💎", "🚀", "🎧", "🧊", "🦁"];
  const options = icons.map((icon) => `<option value="${icon}" ${icon === (me.avatar || "🎮") ? "selected" : ""}>${icon}</option>`).join("");
  const result = await ask("Edit your profile", `
    <label>Username</label><input name="name" maxlength="24" minlength="2" value="${esc(me.name || "Player")}" required>
    <label>Profile icon</label><select name="avatar">${options}</select>`, [["save", "Save profile"]]);
  if (!result) return;
  const name = String(result.name || "").trim();
  if (name.length < 2) return say("Username must be at least 2 characters.");
  const { error } = await db.from("profiles").update({ name, avatar: result.avatar }).eq("id", me.id);
  if (error) return say(error.message);
  const { data: bonus } = await db.rpc("claim_profile_bonus");
  say(bonus ? `Profile updated! +${bonus} one-time profile bonus.` : "Profile updated!");
  await refresh();
}

function ensureYouTubePlayerApi() {
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    const timer = setTimeout(() => reject(new Error("YouTube player did not load. Reload and try again.")), 18000);
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timer);
      if (typeof previous === "function") previous();
      resolve();
    };
    if (!document.querySelector('script[data-youtube-iframe-api="true"]')) {
      const script = document.createElement("script");
      script.dataset.youtubeIframeApi = "true";
      script.src = "https://www.youtube.com/iframe_api";
      script.onerror = () => { clearTimeout(timer); reject(new Error("Could not load YouTube player API.")); };
      document.head.appendChild(script);
    }
  });
  return ytApiPromise;
}

async function loadMediaInfo(video) {
  if (!db) return;
  const [{ data: statRows }, { data: commentRows }] = await Promise.all([
    db.rpc("site_media_stats", { p_media_id: video.id, p_media_type: video.type }),
    db.rpc("list_site_comments", { p_media_id: video.id, p_media_type: video.type }),
  ]);
  const stats = Array.isArray(statRows) ? statRows[0] : statRows;
  const likes = $("#watch-likes");
  const comments = $("#watch-comments-count");
  if (likes) likes.textContent = `♥ Website likes: ${Number(stats?.likes_count) || 0}${stats?.viewer_liked ? " · You liked this" : ""}`;
  if (comments) comments.textContent = `Website comments: ${Number(stats?.comments_count) || 0}`;
  const list = $("#comment-list");
  if (list) list.innerHTML = (commentRows || []).map((c) => `
    <div class="comment-row"><b>${esc(c.avatar || "🎮")} ${esc(c.username || "Player")}</b>
      <p>${esc(c.content)}</p><small>${new Date(c.created_at).toLocaleString()}</small></div>`).join("") || '<p class="form-note">No website comments yet.</p>';
}

async function openWatch(video) {
  const dialog = $("#box");
  const hasWebsiteDiscussion = ["videos", "shorts"].includes(video.type);
  dialog.innerHTML = `
    <div class="watch-modal">
      <div class="watch-title"><h3>${esc(video.title || "Watch video")}</h3><button type="button" class="ghost" data-close-watch>✕ Close</button></div>
      <p class="form-note">Enjoy watching! Coins are not awarded for YouTube views, likes, comments or subscriptions.</p>
      <div id="player-wrap" class="${video.type === "shorts" ? "short-player-wrap" : ""}"><div id="yt-player"></div></div>
      ${hasWebsiteDiscussion ? `
      <section class="comment-section">
        <h3>DarkZyroxYT Website Discussion</h3>
        <p class="form-note">These are website-only comments and likes. They are not posted to YouTube. Earn +20 for one website Like and +10 for each accepted website comment (30-second cooldown).</p>
        <div class="watch-actions"><button type="button" id="watch-likes">♥ Website Like · +20</button><span id="watch-comments-count" class="form-note">Website comments</span></div>
        <label for="site-comment">Write a website comment</label>
        <textarea id="site-comment" maxlength="1000" rows="3" placeholder="Share your thoughts here..."></textarea>
        <button type="button" id="post-site-comment">Post website comment · +10</button>
        <div id="comment-list"></div>
      </section>` : '<p class="form-note">Website discussions are available on regular videos and Shorts.</p>'}
    </div>`;
  dialog.showModal();
  let player = null;
  dialog.querySelector("[data-close-watch]").addEventListener("click", () => dialog.close());
  const likeButton = dialog.querySelector("#watch-likes");
  if (likeButton) likeButton.addEventListener("click", async () => {
    if (!me) {
      dialog.close();
      say("Log in to earn website coins.");
      await login();
      if (me) return openWatch(video);
      return;
    }
    const amount = await rpc("like_site_media", { p_media_id: video.id, p_media_type: video.type });
    if (amount) { say(`Website Like: +${amount} coins.`); await refresh(); await loadMediaInfo(video); }
  });
  const commentButton = dialog.querySelector("#post-site-comment");
  if (commentButton) commentButton.addEventListener("click", async () => {
    if (!me) {
      dialog.close();
      say("Log in to earn website comment coins.");
      await login();
      if (me) return openWatch(video);
      return;
    }
    const field = dialog.querySelector("#site-comment");
    const content = field.value.trim();
    if (content.length < 2) return say("Write a comment first.");
    const amount = await rpc("add_site_comment", { p_media_id: video.id, p_media_type: video.type, p_content: content });
    if (amount) { field.value = ""; say(`Website comment posted: +${amount} coins.`); await refresh(); await loadMediaInfo(video); }
  });
  dialog.addEventListener("close", () => { try { player?.destroy(); } catch { /* player may not be ready */ } }, { once: true });
  if (hasWebsiteDiscussion) loadMediaInfo(video).catch(() => {});
  try {
    await ensureYouTubePlayerApi();
    if (!dialog.open) return;
    player = new YT.Player("yt-player", {
      videoId: video.id,
      playerVars: { autoplay: 1, playsinline: 1, rel: 0, origin: location.origin },
      events: {
        onReady: (event) => event.target.playVideo(),
        onError: (event) => say(`YouTube player error (${event.data}). Try opening the video on YouTube.`),
      },
    });
  } catch (error) { say(error.message); }
}

const actions = {
  login,
  profile,
  back: () => { folder = items.find((item) => item.id === folder)?.parent ?? null; render(); },
  out: async () => { if (!db) return; await db.auth.signOut(); say("Logged out."); await refresh(); },
  daily: async () => { const amount = await rpc("daily"); if (amount) { say(`Daily login reward: +${amount} coins.`); await refresh(); } },
  discord: async () => {
    window.open(CONFIG.DISCORD, "_blank", "noopener");
    const amount = await rpc("claim_discord");
    if (amount) { say(`Discord visit bonus: +${amount} coins.`); await refresh(); }
  },
  shareSite: async () => {
    try {
      if (navigator.share) await navigator.share({ title: "DarkZyroxYT", url: absoluteRedirectUrl() });
      else if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(absoluteRedirectUrl());
      else throw new Error("Sharing is not available in this browser.");
      const amount = await rpc("claim_share");
      if (amount) { say(`Website share bonus: +${amount} coins.`); await refresh(); }
    } catch (error) { if (error?.name !== "AbortError") say(error.message); }
  },
  code: async () => {
    const result = await ask("Redeem a coin code", '<label>Code</label><input name="c" required maxlength="40" placeholder="Enter your code">', [["ok", "Redeem"]]);
    if (result && await rpc("redeem", { c: result.c })) { say("Code redeemed!"); await refresh(); }
  },
  newcode: async () => {
    const result = await ask("Create a coin code", '<label>Code</label><input name="c" required><label>Coins</label><input name="n" type="number" min="1" required>', [["ok", "Create"]]);
    if (result && await rpc("add_code", { c: result.c, n: Number(result.n) })) say("Code created.");
  },
  admin: async () => {
    const result = await ask("Manage admins", '<label>Registered user email</label><input name="e" type="email" required>', [["add", "Make admin"], ["del", "Remove admin"]]);
    if (result && await rpc("set_admin", { e: result.e, make: result.action === "add" })) { say("Admin role updated."); await refresh(); }
  },
  add: async () => {
    const result = await ask("Add to resources", `
      <label>Type</label><select name="kind"><option value="folder">Folder</option><option value="file">File</option><option value="link">Link</option></select>
      <label>Name</label><input name="name" placeholder="Name" required>
      <label>Coin price</label><input name="cost" type="number" min="0" value="0">
      <label>Link (or upload a file)</label><input name="url" type="url" placeholder="https://..."><input type="file" aria-label="Upload file">`, [["ok", "Add"]]);
    if (!result) return;
    let url = result.url;
    if (result.file) {
      const path = `${crypto.randomUUID()}/${result.file.name.replace(/[^\w.-]/g, "_")}`;
      say("Uploading file...");
      const { error } = await db.storage.from("files").upload(path, result.file);
      if (error) return say(error.message);
      url = db.storage.from("files").getPublicUrl(path).data.publicUrl;
    }
    if (await rpc("add_item", { n: result.name, k: result.kind, p: folder, c: Number(result.cost) || 0, u: url })) await refresh();
  },
};

document.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const data = button.dataset;
  try {
    if (data.tab) { tab = data.tab; folder = null; render(); }
    else if (data.a && actions[data.a]) await actions[data.a]();
    else if (data.watch) {
      const video = videos.find((item) => item.id === data.watch);
      if (video) await openWatch(video);
    } else if (data.open) {
      const item = items.find((entry) => entry.id === Number(data.open));
      if (!item) return;
      const url = await rpc("open_item", { i: item.id });
      if (!url) return;
      if (item.kind === "folder") { folder = item.id; $("#search").value = ""; render(); }
      else await ask(esc(item.name), `<p><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">Open ${esc(item.kind)}</a></p>`, []);
      await refresh();
    } else if (data.del) {
      const confirm = await ask("Delete this item and everything inside?", "", [["yes", "Delete"]]);
      if (confirm) { const { error } = await db.from("items").delete().eq("id", Number(data.del)); if (error) say(error.message); await refresh(); }
    }
  } catch (error) { say(error.message || "Something went wrong."); }
});

async function youtubeApi(path, params) {
  const key = CONFIG.YOUTUBE_API_KEY;
  if (!key) throw new Error("YouTube Data API key missing");
  const response = await fetch(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams({ ...params, key })}`);
  if (!response.ok) throw new Error("YouTube data request failed");
  return response.json();
}

async function loadVideos() {
  if (!CONFIG.YOUTUBE_API_KEY) return loadWithoutKey();
  try {
    const cached = JSON.parse(localStorage.getItem("dzy_yt_cache") || "null");
    if (cached && Date.now() - cached.at < 300000 && Array.isArray(cached.videos)) {
      videos = cached.videos; loading = false; render(); return;
    }
  } catch { /* ignore invalid cache */ }
  try {
    const channel = await youtubeApi("channels", {
      part: "contentDetails",
      ...(CONFIG.YOUTUBE_CHANNEL_ID ? { id: CONFIG.YOUTUBE_CHANNEL_ID } : { forHandle: CONFIG.YOUTUBE_HANDLE }),
    });
    const uploads = channel.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
    if (!uploads) throw new Error("YouTube channel was not found. Check YOUTUBE_CHANNEL_ID in config.js.");
    let pageToken = "";
    const output = [];
    for (let page = 0; page < 4; page++) {
      const list = await youtubeApi("playlistItems", { part: "contentDetails", playlistId: uploads, maxResults: "50", ...(pageToken ? { pageToken } : {}) });
      const ids = (list.items || []).map((item) => item.contentDetails?.videoId).filter(Boolean);
      if (ids.length) {
        const detail = await youtubeApi("videos", { part: "snippet,contentDetails,liveStreamingDetails", id: ids.join(",") });
        for (const video of detail.items || []) {
          const match = video.contentDetails.duration?.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
          const seconds = match ? Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0) : 999999;
          const live = video.snippet.liveBroadcastContent === "live";
          output.push({
            id: video.id, live,
            title: `${live ? "LIVE: " : ""}${video.snippet.title}`,
            img: video.snippet.thumbnails?.medium?.url || `https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`,
            type: video.snippet.liveBroadcastContent === "live" || video.liveStreamingDetails ? "lives" : seconds <= 180 ? "shorts" : "videos",
          });
        }
      }
      pageToken = list.nextPageToken || "";
      if (!pageToken) break;
    }
    videos = output.sort((a, b) => Number(b.live) - Number(a.live));
    loading = false; render();
    try { localStorage.setItem("dzy_yt_cache", JSON.stringify({ at: Date.now(), videos })); } catch { /* storage may be disabled */ }
  } catch (error) {
    say(error.message || "Could not load videos. Trying the public playlist fallback.");
    await loadWithoutKey();
  }
}

function getPlaylistIds(playlistId) {
  return new Promise((resolve) => {
    const mount = document.createElement("div");
    mount.style.cssText = "position:fixed;left:-10000px;top:0;width:1px;height:1px;";
    document.body.appendChild(mount);
    const slot = document.createElement("div"); mount.appendChild(slot);
    let timer = null, player = null;
    const finish = (ids) => {
      clearInterval(timer); clearTimeout(limit);
      try { player?.destroy(); } catch { /* ignore */ }
      mount.remove(); resolve(ids || []);
    };
    const limit = setTimeout(() => finish([]), 15000);
    player = new YT.Player(slot, { playerVars: { listType: "playlist", list: playlistId }, events: {
      onReady: () => { timer = setInterval(() => { const ids = player.getPlaylist?.(); if (ids?.length) finish(ids); }, 400); },
    } });
  });
}

async function loadWithoutKey() {
  const channelId = String(CONFIG.YOUTUBE_CHANNEL_ID || "").trim();
  if (!channelId.startsWith("UC")) { loading = false; render(); return say("Add your YouTube channel ID (starts with UC) in config.js."); }
  try {
    await ensureYouTubePlayerApi();
    videos = [];
    const idPart = channelId.slice(2);
    for (const [type, prefix] of [["videos", "UULF"], ["shorts", "UUSH"], ["lives", "UULV"]]) {
      const ids = await getPlaylistIds(prefix + idPart);
      videos.push(...ids.map((id) => ({ id, type, title: "", img: `https://i.ytimg.com/vi/${id}/mqdefault.jpg` })));
      render();
    }
    loading = false; render();
    for (let index = 0; index < videos.length; index += 10) {
      await Promise.all(videos.slice(index, index + 10).map(async (video) => {
        try {
          const response = await fetch(`https://noembed.com/embed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${video.id}`)}`);
          const data = await response.json(); video.title = data.title || "";
        } catch { /* title optional */ }
      }));
      render();
    }
  } catch (error) { loading = false; render(); say(error.message || "Could not load the YouTube lists."); }
}

$("#discord").href = CONFIG.DISCORD;
$("#search").addEventListener("input", render);
if (db) db.auth.onAuthStateChange((event) => {
  setTimeout(refresh, 0);
  if (event === "PASSWORD_RECOVERY") {
    setTimeout(async () => {
      const result = await ask("Set a new password", '<label>New password</label><input name="password" type="password" minlength="8" required>', [["save", "Update password"]]);
      if (!result) return;
      const { error } = await db.auth.updateUser({ password: result.password });
      say(error ? error.message : "Password updated. You can now log in with it.");
    }, 350);
  }
});
refresh();
loadVideos();
