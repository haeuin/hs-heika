/* Heika Tools — halaman pengunjung. Login wajib. Menu: Home, Tools, Chat, Profil. */
(function () {
  "use strict";
  var API = window.HeikaAPI, U = window.HeikaUI, TOOLS = window.HEIKA_TOOLS, CFG = window.HEIKA_CONFIG;
  var h = U.h, add = U.add, clear = U.clear, icon = U.icon, fmtBytes = U.fmtBytes, fmtNum = U.fmtNum, fmtUptime = U.fmtUptime;
  var root = document.getElementById("root");
  var toolById = {};
  TOOLS.forEach(function (t) { toolById[t.id] = t; });

  /* ── state ── */
  var me = null, view = null, nav = null, current = "", currentTool = null, skew = 0, cools = {}, readyDots = {}, coolTimer = null, coolIsland = null, successShow = null, cleanups = [], unread = 0, lastNotifId = null, syncTimer = null, chat = null, pendingFocus = null, mounted = false;
  var stats = null;
  try { stats = JSON.parse(localStorage.getItem("heika-stats") || "null"); } catch (e) {}
  function setStats(s) {
    stats = Object.assign({}, stats || {}, s);
    try { localStorage.setItem("heika-stats", JSON.stringify(stats)); } catch (e) {}
  }
  function loadStats() { return API.get("/api/stats", { timeout: 12000 }).then(function (s) { setStats(s); return s; }); }
  function vid() {
    var v = "";
    try { v = localStorage.getItem("heika-vid") || ""; } catch (e) {}
    if (!/^[A-Za-z0-9_-]{12,64}$/.test(v)) {
      var a = new Uint8Array(18); crypto.getRandomValues(a);
      v = Array.prototype.map.call(a, function (x) { return x.toString(36).padStart(2, "0"); }).join("").slice(0, 32);
      try { localStorage.setItem("heika-vid", v); } catch (e) {}
    }
    return v;
  }
  var visited = false;
  function registerVisit() {
    if (visited) return; visited = true;
    API.post("/api/visit", { vid: vid() }, { timeout: 12000 }).then(function (r) { setStats({ visitors: r.visitors }); if (current === "home") paintHome(); }, function () { visited = false; });
  }
  function maintBanner() { return null; }
  function onLeave(fn) { cleanups.push(fn); }

  /* ── layar penuh: login / maintenance / diblokir ── */
  function stopApp() {
    mounted = false; clearTimeout(syncTimer); lastNotifId = null; unread = 0; me = null;
    cleanups.forEach(function (f) { try { f(); } catch (e) {} }); cleanups = [];
    if (chat) { chat.destroy(); chat = null; }
  }
  function showAuth(notice) {
    stopApp(); clear(root);
    window.HeikaAuth.mount(root, { notice: notice, onDone: function (user) { enter(user); } });
  }
  function fullScreen(iconName, title, text, extra) {
    stopApp(); clear(root);
    root.appendChild(h("div", { class: "auth-wrap" }, h("div", { class: "auth-card center" },
      h("div", { class: "state-ic" }, icon(iconName, 40)), h("h1", { class: "auth-h", text: title }), h("p", { class: "desc", text: text }), extra)));
  }
  var maintTimer = null;
  function showMaintenance() {
    fullScreen("wrench", "Server Maintenance", "Kami sedang melakukan perbaikan. Halaman ini akan terbuka otomatis saat selesai.");
    clearInterval(maintTimer);
    maintTimer = setInterval(function () {
      loadStats().then(function (s) { if (!s.maintenance) { clearInterval(maintTimer); boot(); } }, function () {});
    }, 8000);
  }
  function showBanned(msg) {
    fullScreen("ban", "Akun diblokir", msg || "Akun kamu diblokir oleh developer.",
      h("button", { class: "btn ghost", text: "Keluar", onclick: function () { API.setToken(""); showAuth(); } }));
  }
  window.addEventListener("heika:auth", function () { if (mounted || me) showAuth("Sesi berakhir. Silakan login lagi."); });
  window.addEventListener("heika:banned", function (e) { showBanned(e.detail); });
  window.addEventListener("heika:maintenance", function () { if (mounted) showMaintenance(); });

  /* ── mulai: cek maintenance, cek sesi tersimpan ── */
  function boot() {
    clear(root);
    root.appendChild(h("div", { class: "auth-wrap" }, h("div", { class: "spin big" })));
    var token = API.getToken();
    Promise.all([
      loadStats().catch(function () { return null; }),
      token ? API.post("/api/auth/me", {}, { timeout: 12000 }).catch(function (e) { return { err: e }; }) : Promise.resolve(null)
    ]).then(function (r) {
      var st = r[0], who = r[1];
      if (who && who.err) {
        if (who.err.code === "banned") return showBanned(who.err.message);
        if (who.err.code === "maintenance") return showMaintenance();
        if (who.err.status === 0) return fullScreen("warning", "Terjadi error", "Coba lagi sebentar.", h("button", { class: "btn", text: "Coba lagi", onclick: boot }));
        who = null;
      }
      if (st && st.maintenance && !(who && who.user && who.user.role === "owner")) return showMaintenance();
      if (who && who.user) return enter(who.user);
      showAuth();
    });
  }

  /* ── masuk aplikasi ── */
  function enter(user) {
    me = user; mounted = true;
    clear(root);
    view = h("main", { class: "wrap" });
    nav = h("nav", { class: "navbar" });
    [["home", "Home"], ["tools", "Tools"], ["chat", "Chat"], ["profile", "Profil"]].forEach(function (n) {
      var a = h("a", { href: "#/" + n[0], "data-k": n[0] }, icon(n[0] === "profile" ? "user" : n[0], 22), n[1]);
      nav.appendChild(a);
    });
    root.appendChild(view); root.appendChild(nav);
    if (!location.hash || location.hash === "#/stats") location.hash = "#/home";
    route();
    registerVisit();
    sync();
    setTimeout(function () { U.island({ icon: "user", title: "Terima kasih telah berkunjung", text: "@" + me.username + " " + U.greeting(), duration: 4000 }); }, 600);
  }
  window.addEventListener("hashchange", function () { if (mounted) route(); });

  /* ── bel notifikasi + sinkronisasi (notifikasi baru, dynamic island) ── */
  var KIND_ICON = { update: "megaphone", warning: "warning", info: "info", role: "shield", reply: "reply", contact: "mail" };
  function header(title) {
    var bell = h("button", { class: "bell", "aria-label": "Notifikasi", onclick: openNotifs }, icon("bell", 22), h("span", { class: "bell-badge", hidden: !unread, text: unread > 9 ? "9+" : String(unread) }));
    return h("div", { class: "top" }, h("div", { class: "logo", text: "H" }), h("div", { style: "flex:1;min-width:0" }, h("div", { class: "eyebrow", text: "Heika Tools" }), h("h1", { text: title })), bell);
  }
  function paintBell() {
    Array.prototype.forEach.call(document.querySelectorAll(".bell-badge"), function (b) { b.hidden = !unread; b.textContent = unread > 9 ? "9+" : String(unread); });
  }
  function openNotifs() {
    var body = h("div", { class: "notif-list" }, h("div", { class: "empty", text: "Memuat..." }));
    U.modal({ title: "Notifikasi", body: body, sheet: true });
    API.post("/api/me/notifs", { markRead: true }).then(function (r) {
      unread = 0; paintBell(); clear(body);
      if (!r.notifs.length) return body.appendChild(h("div", { class: "empty", text: "Belum ada notifikasi." }));
      r.notifs.forEach(function (n) {
        body.appendChild(h("div", { class: "notif k-" + n.kind }, h("div", { class: "nic" }, icon(KIND_ICON[n.kind] || "bell", 18)),
          h("div", { class: "nbody" }, h("b", { text: n.title }), n.body ? h("p", { text: n.body }) : null, h("small", { text: U.ago(n.createdAt) }))));
      });
    }, function (e) { clear(body); body.appendChild(h("div", { class: "err", text: e.message })); });
  }
  function onNotif(n) {
    if (n.kind === "reply") {
      if (current === "chat") return;
      U.island({ icon: "reply", title: n.title, text: n.body, onClick: function () { pendingFocus = n.data && n.data.msgId; location.hash = "#/chat"; } });
    } else {
      U.island({ icon: KIND_ICON[n.kind] || "bell", title: n.title, text: n.body, onClick: openNotifs });
    }
  }
  function sync() {
    if (!mounted) return;
    API.post("/api/me/sync", { notifAfter: lastNotifId }, { timeout: 10000 }).then(function (r) {
      if (!mounted) return;
      if (r.now) skew = r.now - Date.now();
      me = Object.assign(me, r.user); unread = r.unread; paintBell();
      applyCooldowns(r.cooldowns);
      if (lastNotifId === null) lastNotifId = r.lastNotifId;
      else if (r.notifs.length) { r.notifs.forEach(onNotif); lastNotifId = r.notifs[r.notifs.length - 1].id; }
    }, function () {}).then(function () {
      if (mounted) syncTimer = setTimeout(sync, document.hidden ? 20000 : 6000);
    });
  }

  /* ── premium ── */
  function isPremium(id) { return !!((stats && stats.premium && stats.premium.indexOf(id) >= 0) || (toolById[id] && toolById[id].premium)); }
  function canPremium() { return !!me && (me.role === "vip" || me.role === "moderator" || me.role === "owner"); }
  function premiumPopup() {
    U.modal({ title: "Tools Premium", body: h("div", { class: "popup-c" },
      h("div", { class: "state-ic sm gold" }, icon("crown", 30, { fill: "currentColor" })),
      h("h3", { class: "pop-h", text: "Tools ini khusus Premium" }),
      h("p", { class: "desc", style: "margin:0 0 4px", text: "Upgrade akun anda ke premium." }),
      h("p", { class: "desc", style: "margin:0 0 14px", text: "Klik tombol di bawah untuk upgrade premium." }),
      h("a", { class: "btn gold", href: "https://" + CFG.TELEGRAM, target: "_blank", rel: "noopener" }, icon("crown", 18, { fill: "currentColor" }), " Upgrade")) });
  }

  /* ── jeda pemakaian (tools hasil ke WhatsApp): island progres, sukses, dot ── */
  var cool = {
    left: function (id) { var c = cools[id]; return c && !c.finished ? Math.max(0, c.until - Date.now()) : 0; },
    set: function (id, serverUntil) {
      var until = serverUntil - skew, total = Math.max(1000, until - Date.now());
      cools[id] = { until: until, total: Math.max(total, 30000), finished: false };
      coolTick();
    }
  };
  function applyCooldowns(map) {
    Object.keys(map || {}).forEach(function (id) {
      var until = map[id] - skew;
      if (until > Date.now() && (!cools[id] || Math.abs(cools[id].until - until) > 1500)) cools[id] = { until: until, total: 95000, finished: false };
    });
    coolTick();
  }
  function paintDots() {
    var any = Object.keys(readyDots).length > 0;
    var t = nav && nav.querySelector('[data-k="tools"]');
    if (t) t.classList.toggle("dot", any);
    Array.prototype.forEach.call(document.querySelectorAll(".tile[data-id]"), function (el) { el.classList.toggle("dot", !!readyDots[el.getAttribute("data-id")]); });
  }
  function ensureCoolIsland() {
    if (coolIsland) return coolIsland;
    var name = h("div", { class: "island-t1" }), sub = h("div", { class: "island-t2" }), fill = h("i");
    var ic = h("div", { class: "island-ic" });
    var el = h("div", { class: "island prog" }, ic, h("div", { class: "island-tx" }, name, sub, h("div", { class: "island-bar" }, fill)));
    document.body.appendChild(el);
    coolIsland = { el: el, name: name, sub: sub, fill: fill, ic: ic, mode: "" };
    return coolIsland;
  }
  function updateCoolIsland() {
    var now = Date.now(), best = null;
    Object.keys(cools).forEach(function (id) {
      var c = cools[id];
      if (c.finished || id === currentTool || c.until <= now) return;
      if (!best || c.until > cools[best].until) best = id;
    });
    var isl = ensureCoolIsland();
    if (best) {
      var c = cools[best], left = Math.max(0, c.until - now);
      if (isl.mode !== "run") { isl.mode = "run"; clear(isl.ic); isl.ic.appendChild(icon("clock", 18)); isl.el.classList.remove("ok"); }
      isl.name.textContent = toolById[best].name;
      isl.sub.textContent = "Jeda " + Math.ceil(left / 1000) + " detik sebelum bisa dipakai lagi";
      isl.fill.style.width = Math.max(2, Math.min(100, 100 - (left / c.total) * 100)) + "%";
      isl.el.classList.add("show");
    } else if (successShow && successShow.until > now) {
      if (isl.mode !== "ok") { isl.mode = "ok"; clear(isl.ic); isl.ic.appendChild(icon("check", 20)); isl.el.classList.add("ok"); }
      isl.name.textContent = toolById[successShow.id].name;
      isl.sub.textContent = "Sudah bisa digunakan lagi";
      isl.fill.style.width = "100%";
      isl.el.classList.add("show");
    } else { isl.el.classList.remove("show"); isl.mode = ""; }
  }
  function coolTick() {
    var now = Date.now(), active = false;
    Object.keys(cools).forEach(function (id) {
      var c = cools[id];
      if (c.finished) return;
      if (c.until <= now) {
        c.finished = true;
        if (id !== currentTool) { readyDots[id] = true; successShow = { id: id, until: now + 4000 }; paintDots(); }
      } else active = true;
    });
    updateCoolIsland();
    if ((active || (successShow && successShow.until > now)) && !coolTimer) coolTimer = setInterval(coolTick, 250);
    else if (!active && !(successShow && successShow.until > now) && coolTimer) { clearInterval(coolTimer); coolTimer = null; }
  }

  /* ── router ── */
  function route() {
    cleanups.forEach(function (f) { try { f(); } catch (e) {} }); cleanups = [];
    if (chat) { chat.destroy(); chat = null; }
    var parts = (location.hash.replace(/^#\/?/, "") || "home").split("/");
    var key = parts[0];
    currentTool = key === "tool" ? parts[1] : null;
    nav.classList.toggle("away", key === "chat");
    document.body.classList.toggle("in-chat", key === "chat");
    if (key === "tool" && toolById[parts[1]]) { current = "tool"; setNav("tools"); renderTool(toolById[parts[1]]); }
    else if (key === "tools") { current = "tools"; setNav("tools"); renderTools(); }
    else if (key === "chat") { current = "chat"; setNav("chat"); renderChat(); }
    else if (key === "profile") { current = "profile"; setNav("profile"); renderProfile(parts[1]); }
    else { current = "home"; setNav("home"); renderHome(); }
    window.scrollTo(0, 0);
    paintDots(); coolTick();
  }
  function setNav(k) { Array.prototype.forEach.call(nav.children, function (a) { a.classList.toggle("on", a.getAttribute("data-k") === k); }); }

  /* ── HOME: pengunjung, total tools dipakai, grafik, lalu info perangkat ── */
  var homeBox, shownVisitors = 0, shownTotal = 0;
  function renderHome() {
    clear(view);
    view.appendChild(header("Beranda"));
    betaCountdown(view);
    homeBox = h("div"); view.appendChild(homeBox);
    paintHome();
    var devBox = h("div"); view.appendChild(devBox);
    buildDevice(devBox);
    var refresh = function () { loadStats().then(function () { if (current === "home") paintHome(); }, function () {}); };
    refresh();
    var t = setInterval(refresh, 30000);
    onLeave(function () { clearInterval(t); });
  }
  // Akun beta: hitung mundur sebelum terhapus otomatis (juga tampil di Profil)
  function betaCountdown(parent) {
    if (!me || !me.expiresAt) return;
    var num = h("div", { class: "beta-cd" });
    parent.appendChild(h("div", { class: "card beta-card" }, h("div", { class: "row", style: "justify-content:flex-start;gap:12px" }, h("div", { class: "ibox sm" }, icon("clock", 20)), h("div", null, h("b", { text: "Akun beta" }), h("div", { class: "hint", style: "margin:0", text: "Terhapus otomatis dalam" }))), num));
    var upd = function () {
      var left = Math.max(0, me.expiresAt - Date.now()), hh = Math.floor(left / 3600000), mm = Math.floor((left % 3600000) / 60000), ss = Math.floor((left % 60000) / 1000);
      num.textContent = String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0") + ":" + String(ss).padStart(2, "0");
    };
    upd(); var t = setInterval(upd, 1000); onLeave(function () { clearInterval(t); });
  }
  function bigCard(label) {
    var num = h("div", { class: "big" + (stats ? "" : " sk"), text: stats ? "0" : "0000" });
    return { el: h("div", { class: "card" }, num, h("div", { class: "big-l", text: label })), num: num };
  }
  function paintHome() {
    if (!homeBox) return;
    clear(homeBox);
    var v = bigCard("Pengunjung"), t = bigCard("Tools dipakai");
    homeBox.appendChild(h("div", { class: "grid2" }, v.el, t.el));
    if (stats && typeof stats.visitors === "number") { countUp(v.num, shownVisitors, stats.visitors, function (x) { shownVisitors = x; }); }
    if (stats && typeof stats.totalUsage === "number") { countUp(t.num, shownTotal, stats.totalUsage, function (x) { shownTotal = x; }); }
    var card = h("div", { class: "card" }, h("h2", { text: "Tools paling sering dipakai" }));
    if (!stats) card.appendChild(h("div", { class: "bars" }, [1, 2, 3].map(function () { return h("div", { class: "bar sk" }); })));
    else {
      var rows = (stats.usage || []).filter(function (u) { return toolById[u.id]; }).sort(function (a, b) { return b.count - a.count; });
      var max = Math.max.apply(null, rows.map(function (r) { return r.count; }).concat([1]));
      if (!rows.some(function (r) { return r.count > 0; })) card.appendChild(h("div", { class: "empty", text: "Belum ada data." }));
      else {
        var bars = h("div", { class: "bars" });
        rows.forEach(function (r, i) {
          var fill = h("i"); fill.style.width = "0";
          bars.appendChild(h("div", { class: "bar-row" }, h("div", { class: "meta" }, h("span", { text: (i + 1) + ". " + toolById[r.id].name }), h("span", { text: fmtNum(r.count) + "x" })), h("div", { class: "bar" }, fill)));
          requestAnimationFrame(function () { requestAnimationFrame(function () { fill.style.width = Math.max(r.count ? 4 : 0, Math.round((r.count / max) * 100)) + "%"; }); });
        });
        card.appendChild(bars);
      }
    }
    homeBox.appendChild(card);
  }
  function countUp(el, from, to, done) {
    if (from === to) { el.textContent = fmtNum(to); return; }
    var t0 = performance.now(), dur = 500;
    (function step(now) {
      var p = Math.min(1, (now - t0) / dur);
      el.textContent = fmtNum(Math.round(from + (to - from) * p));
      if (p < 1) requestAnimationFrame(step); else done(to);
    })(t0);
  }

  /* ── TOOLS: daftar (ikon + nama; kanan atas: Free atau mahkota emas untuk premium) ── */
  function renderTools() {
    clear(view);
    view.appendChild(header("Tools"));
    var list = h("div", { class: "tiles" });
    TOOLS.forEach(function (t) {
      var off = stats && stats.tools && stats.tools[t.id] === false;
      var prem = isPremium(t.id);
      var badge = prem ? h("span", { class: "badge prem", "aria-label": "Premium" }, icon("crown", 20, { fill: "currentColor" })) : h("span", { class: "badge free", text: "Free" });
      list.appendChild(h("button", { class: "tile" + (off ? " off" : ""), "data-id": t.id, onclick: function () {
        if (prem && !canPremium()) return premiumPopup();
        location.hash = "#/tool/" + t.id;
      } }, h("div", { class: "tile-top" }, h("div", { class: "ibox" }, icon(t.id, 26)), badge),
        h("div", { class: "tile-name", text: t.name }), off ? h("div", { class: "tile-off", text: "Dimatikan" }) : null));
    });
    view.appendChild(list);
    paintDots();
  }

  function renderTool(tool) {
    if (isPremium(tool.id) && !canPremium()) { premiumPopup(); location.hash = "#/tools"; return; }
    delete readyDots[tool.id]; paintDots();
    window.HeikaToolUI.render(tool, view, { stats: stats, onLeave: onLeave, cool: cool, isPremium: isPremium });
    coolTick();
  }

  /* ── CHAT ── */
  function renderChat() {
    clear(view);
    chat = window.HeikaChat.mount(view, { onBack: function () { location.hash = "#/home"; } });
    if (pendingFocus) {
      var id = pendingFocus; pendingFocus = null;
      chat.ready.then(function () { if (!chat.focusMessage(id)) U.toast("Chat tidak ditemukan atau sudah di-refresh.", "err"); });
    }
  }


  /* ── STATISTIK: info perangkat pengguna + status server ── */
  var BRANDS = [
    [/^(SM-|GT-|SAMSUNG)/i, "Samsung"], [/^(Redmi|POCO|Mi |MI |Xiaomi|M\d{4}[A-Z0-9]+|2\d{6}[A-Z0-9]*|23\d{6}[A-Z0-9]*)/i, "Xiaomi / Redmi / POCO"],
    [/^(CPH|OPPO|PH[A-Z]M)/i, "OPPO"], [/^(RMX|realme)/i, "realme"], [/^(V\d{4}|vivo|PD\d{4})/i, "vivo"], [/^(Infinix|X\d{3,4}[A-Z]?$)/i, "Infinix"],
    [/^TECNO|^(K[A-Z]\d|C[A-Z]\d{1,2})$/i, "TECNO"], [/^(ONEPLUS|[A-Z]{2}\d{4}$)/i, "OnePlus"], [/^Pixel/i, "Google"], [/^(HUAWEI|[A-Z]{3}-[A-Z]{1,2}\d+)/i, "Huawei"],
    [/^(ASUS|ZS\d+|AI\d{4})/i, "ASUS"], [/^(moto|XT\d{4})/i, "Motorola"], [/^(SO-|XQ-)/i, "Sony"], [/^Nokia/i, "Nokia"], [/^iPhone|^iPad/i, "Apple"]
  ];
  function brandOf(model, ua) {
    if (/iPhone|iPad/.test(ua)) return "Apple";
    if (/Macintosh/.test(ua)) return "Apple";
    for (var i = 0; i < BRANDS.length; i++) if (BRANDS[i][0].test(model)) return BRANDS[i][1];
    return "";
  }
  function parseUA() {
    var ua = navigator.userAgent, r = { os: "-", browser: "-", model: "" };
    var m;
    if ((m = /Android ([\d.]+)/.exec(ua))) r.os = "Android " + m[1];
    else if ((m = /iPhone OS ([\d_]+)/.exec(ua))) r.os = "iOS " + m[1].replace(/_/g, ".");
    else if ((m = /Windows NT ([\d.]+)/.exec(ua))) r.os = "Windows " + ({ "10.0": "10/11", "6.3": "8.1", "6.2": "8", "6.1": "7" }[m[1]] || m[1]);
    else if (/Mac OS X/.test(ua)) r.os = "macOS";
    else if (/Linux/.test(ua)) r.os = "Linux";
    if ((m = /(Edg|OPR|SamsungBrowser|Firefox|FxiOS|CriOS|Chrome|Version)\/([\d.]+)/.exec(ua))) {
      var n = { Edg: "Edge", OPR: "Opera", FxiOS: "Firefox", CriOS: "Chrome", Version: "Safari" }[m[1]] || m[1];
      r.browser = n + " " + m[2].split(".")[0];
    }
    if ((m = /Android[^;]*;\s*([^;)]+?)(?:\sBuild|\))/.exec(ua)) && m[1] && m[1] !== "K") r.model = m[1].trim();
    if (/iPhone/.test(ua)) r.model = "iPhone"; else if (/iPad/.test(ua)) r.model = "iPad";
    return r;
  }
  function tzLabel(tz) {
    var wib = ["Asia/Jakarta", "Asia/Pontianak"], wita = ["Asia/Makassar"], wit = ["Asia/Jayapura"];
    var abbr = wib.indexOf(tz) >= 0 ? "WIB" : wita.indexOf(tz) >= 0 ? "WITA" : wit.indexOf(tz) >= 0 ? "WIT" : "";
    var gmt = ""; try { gmt = new Intl.DateTimeFormat("en", { timeZone: tz, timeZoneName: "short" }).formatToParts(new Date()).filter(function (p) { return p.type === "timeZoneName"; })[0].value; } catch (e) {}
    return tz + (abbr ? " (" + abbr + ")" : "") + (gmt ? " · " + gmt : "");
  }
  function buildDevice(box) {
    var tz = "-"; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "-"; } catch (e) {}
    var clock = h("div", { class: "clock", text: "--:--:--" }), day = h("div", { class: "hint", style: "font-size:14px;margin-top:6px", text: "" });
    box.appendChild(h("div", { class: "card" }, h("h2", { text: "Waktu di areamu" }), h("p", { class: "sub", text: tzLabel(tz) }), clock, day));
    function tick() {
      var d = new Date();
      clock.textContent = d.toLocaleTimeString("id-ID", { hour12: false }).replace(/\./g, ":");
      day.textContent = d.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    }
    tick(); var t = setInterval(tick, 1000); onLeave(function () { clearInterval(t); });

    function section(title, rows) {
      var s = h("div", { class: "stat" });
      var card = h("div", { class: "card" }, h("h2", { style: "margin-bottom:6px", text: title }), s);
      box.appendChild(card);
      var api = { rows: {} };
      rows.forEach(function (r) {
        var val = h("span", { text: r[1] });
        s.appendChild(h("div", { class: "r" }, h("span", { text: r[0] }), val));
        api.rows[r[0]] = val;
      });
      return api;
    }
    var ua = parseUA();
    var dev = section("Perangkat", [["Merek", "..."], ["Model", ua.model || "..."], ["Sistem", ua.os], ["Browser", ua.browser], ["Bahasa", navigator.language || "-"], ["Layar sentuh", (navigator.maxTouchPoints > 0) ? "Ya" : "Tidak"]]);
    var batt = section("Baterai", [["Level", "..."], ["Pengisian", "..."]]);
    var scr = section("Layar & performa", [
      ["Resolusi layar", screen.width + " × " + screen.height], ["Area tampilan", innerWidth + " × " + innerHeight], ["Pixel ratio", String(window.devicePixelRatio || 1)],
      ["Prosesor (thread)", navigator.hardwareConcurrency ? String(navigator.hardwareConcurrency) : "Tidak diketahui"], ["RAM perkiraan", navigator.deviceMemory ? "≥ " + navigator.deviceMemory + " GB" : "Tidak diketahui"],
      ["Tema", matchMedia("(prefers-color-scheme: dark)").matches ? "Gelap" : "Terang"]]);
    var net = section("Jaringan", [["Status", navigator.onLine ? "Online" : "Offline"], ["Tipe", "..."], ["Kecepatan unduh", "..."], ["Latensi", "..."]]);
    var srv = section("Server Heika Tools", [["Bot WhatsApp", "..."], ["Aktif sejak", "..."], ["Tools aktif", "..."]]);

    // Merek & model (butuh Client Hints di Chrome/Android)
    function setDev(model) {
      var brand = brandOf(model || ua.model, navigator.userAgent);
      dev.rows["Merek"].textContent = brand || "Tidak terdeteksi";
      dev.rows["Model"].textContent = model || ua.model || "Tidak terdeteksi (disembunyikan browser)";
    }
    setDev("");
    if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) {
      navigator.userAgentData.getHighEntropyValues(["model", "platformVersion"]).then(function (v) {
        if (v.model) setDev(v.model);
        if (v.platformVersion && /Android/.test(ua.os)) dev.rows["Sistem"].textContent = "Android " + v.platformVersion.split(".")[0];
      }, function () {});
    }
    // Baterai (hanya Chrome/Edge/Android; Safari & Firefox tidak mendukung)
    if (navigator.getBattery) {
      navigator.getBattery().then(function (b) {
        function up() { batt.rows["Level"].textContent = Math.round(b.level * 100) + "%"; batt.rows["Pengisian"].textContent = b.charging ? "Sedang diisi" : "Tidak diisi"; }
        up(); ["levelchange", "chargingchange"].forEach(function (e) { b.addEventListener(e, up); });
      }, function () { batt.rows["Level"].textContent = "Tidak tersedia"; batt.rows["Pengisian"].textContent = "-"; });
    } else { batt.rows["Level"].textContent = "Tidak didukung browser ini"; batt.rows["Pengisian"].textContent = "-"; }
    // Jaringan
    var c = navigator.connection;
    if (c) {
      net.rows["Tipe"].textContent = (c.effectiveType || "-").toUpperCase() + (c.type ? " · " + c.type : "");
      net.rows["Kecepatan unduh"].textContent = c.downlink ? c.downlink + " Mbps" : "-";
      net.rows["Latensi"].textContent = c.rtt != null ? c.rtt + " ms" : "-";
    } else { net.rows["Tipe"].textContent = "Tidak didukung browser ini"; net.rows["Kecepatan unduh"].textContent = "-"; net.rows["Latensi"].textContent = "-"; }
    // Server
    loadStats().then(function (s) {
      srv.rows["Bot WhatsApp"].textContent = s.bot ? "Online" : "Offline";
      srv.rows["Aktif sejak"].textContent = fmtUptime(s.uptime || 0) + " lalu";
      var on = Object.keys(s.tools || {}).filter(function (k) { return s.tools[k]; }).length;
      srv.rows["Tools aktif"].textContent = on + " dari " + TOOLS.length;
    }, function () { srv.rows["Bot WhatsApp"].textContent = "Tidak terhubung"; srv.rows["Aktif sejak"].textContent = "-"; srv.rows["Tools aktif"].textContent = "-"; });
  }


  /* ── PROFIL ── */
  function copyText(text) {
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { U.toast("Tersalin"); }, function () { U.toast("Gagal menyalin", "err"); });
    else { var t = h("textarea", { style: "position:fixed;opacity:0" }); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); U.toast("Tersalin"); } catch (e) {} t.remove(); }
  }
  function subHeader(title) {
    return h("div", { class: "sub-head" }, h("a", { class: "back", href: "#/profile" }, icon("back", 18), "Profil"), h("h2", { text: title }));
  }
  function menuItem(ic, label, hash) {
    return h("a", { class: "menu-item", href: hash }, h("div", { class: "ibox" }, icon(ic, 22)), h("b", { text: label }), h("span", { class: "go" }, icon("arrow", 20)));
  }
  function renderProfile(sub) {
    clear(view);
    if (sub === "history") return pageHistory();
    if (sub === "settings") return pageSettings();
    if (sub === "contact") return pageContact();
    view.appendChild(header("Profil"));
    var card = h("div", { class: "card profile" }, U.avatar(me, 104), h("div", { class: "pname", text: me.username }), U.tag(me.role, 14),
      h("div", { class: "pmail" }, icon("mail", 16), h("span", { text: me.email })), me.playerNo ? h("div", { class: "pid", text: "#" + me.playerNo }) : null);
    view.appendChild(card);
    betaCountdown(view);
    view.appendChild(h("div", { class: "menu" }, menuItem("clock", "Riwayat", "#/profile/history"), menuItem("sliders", "Setting", "#/profile/settings"), menuItem("mail", "Contact Dev", "#/profile/contact")));
  }

  function kvBox(obj) {
    var kv = h("div", { class: "kv", style: "margin-top:10px" });
    Object.keys(obj || {}).forEach(function (k) { kv.appendChild(h("div", null, h("span", { text: k }), h("span", { text: String(obj[k]) }))); });
    return kv;
  }
  function historyCard(it) {
    var t = toolById[it.tool] || { name: it.tool };
    var body = h("div", { class: "hbody" });
    if (it.tool === "sticker-audio" || it.tool === "swhd") body.appendChild(h("p", { class: "hsum", text: "Hasil dikirim ke WhatsApp." }));
    else {
      body.appendChild(h("p", { class: "hsum", text: it.summary }));
      var d = it.data || {};
      if (it.tool === "tourl" && d.url) {
        body.appendChild(h("div", { class: "linkbox" }, h("input", { class: "in", readonly: true, value: d.url }), h("button", { class: "icon-btn sq", "aria-label": "Salin", onclick: function () { copyText(d.url); } }, icon("copy", 18))));
        body.appendChild(h("a", { class: "btn sm ghost", style: "margin-top:8px", href: d.url, target: "_blank", rel: "noopener", text: "Buka link" }));
      } else if (it.tool === "stalker-sosmed" && d.data) body.appendChild(kvBox(d.data));
      else if (it.tool === "aio-downloader") {
        (d.files || []).forEach(function (f) { body.appendChild(h("div", { class: "hfile", text: f })); });
        if (d.link) body.appendChild(h("button", { class: "btn sm ghost", style: "margin-top:8px", onclick: function () { copyText(d.link); } }, "Salin link asal"));
      } else if (it.tool === "wink-upscale") body.appendChild(h("p", { class: "hint", text: "Gambar hasil hanya tersedia sebentar setelah proses." }));
    }
    return h("div", { class: "card hist" }, h("div", { class: "hhead" }, h("div", { class: "ibox sm" }, icon(it.tool, 20)), h("div", null, h("b", { text: t.name }), h("small", { text: U.ago(it.createdAt) }))), body);
  }
  function pageHistory() {
    view.appendChild(subHeader("Riwayat"));
    var box = h("div"); view.appendChild(box);
    box.appendChild(h("div", { class: "empty", text: "Memuat..." }));
    API.post("/api/me/history", {}).then(function (r) {
      clear(box);
      if (!r.items.length) return box.appendChild(h("div", { class: "card empty", text: "Belum ada riwayat. Pakai salah satu tools dulu." }));
      r.items.forEach(function (it) { box.appendChild(historyCard(it)); });
    }, function (e) { clear(box); box.appendChild(h("div", { class: "err", text: e.message })); });
  }

  // Foto profil: dipotong persegi 192px lalu dikompres supaya ringan disimpan di panel
  function fileToAvatar(file) {
    return new Promise(function (resolve, reject) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var s = Math.min(img.width, img.height), c = document.createElement("canvas");
        c.width = c.height = 192;
        c.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 192, 192);
        URL.revokeObjectURL(url); resolve(c.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("File bukan gambar yang valid.")); };
      img.src = url;
    });
  }
  function pageSettings() {
    view.appendChild(subHeader("Setting"));
    var newAvatar, preview = h("div", { class: "av-slot" });
    function paintAvatar() { clear(preview); preview.appendChild(U.avatar({ username: name.value || me.username, role: me.role, avatar: newAvatar === undefined ? me.avatar : newAvatar }, 96)); }
    var name = h("input", { class: "in", value: me.username, maxlength: "20", autocapitalize: "none" });
    var file = h("input", { type: "file", accept: "image/*", style: "display:none" });
    file.addEventListener("change", function () {
      if (!file.files[0]) return;
      fileToAvatar(file.files[0]).then(function (d) { newAvatar = d; paintAvatar(); }, function (e) { U.toast(e.message, "err"); });
    });
    var err = h("div", { class: "err", hidden: true });
    var save = h("button", { class: "btn", text: "Simpan perubahan" });
    save.addEventListener("click", function () {
      err.hidden = true; save.disabled = true;
      var body = { username: name.value };
      if (newAvatar !== undefined) body.avatar = newAvatar;
      API.post("/api/me/profile", body, { timeout: 30000 }).then(function (r) { me = Object.assign(me, r.user); newAvatar = undefined; paintAvatar(); U.toast("Perubahan disimpan."); },
        function (e) { err.textContent = e.message; err.hidden = false; }).then(function () { save.disabled = false; });
    });
    paintAvatar();
    if (me.kind === "beta") {
      view.appendChild(h("div", { class: "card" }, h("div", { class: "row", style: "justify-content:flex-start;gap:12px" }, U.avatar(me, 56), h("div", null, h("h2", { style: "margin:0", text: me.username }), U.tag(me.role, 12))),
        h("div", { class: "note", style: "margin-top:14px", text: "Akun beta tidak bisa mengganti username dan foto profil." })));
    } else     view.appendChild(h("div", { class: "card" }, h("h2", { text: "Profil" }),
      h("div", { class: "av-row" }, preview, h("div", { class: "av-btns" },
        h("button", { class: "btn sm ghost", onclick: function () { file.click(); } }, icon("camera", 16), " Ganti foto"),
        h("button", { class: "btn sm ghost", onclick: function () { newAvatar = ""; paintAvatar(); } }, icon("trash", 16), " Hapus foto"), file)),
      h("label", { class: "f", text: "Nama pengguna" }), name, save, err))
    view.appendChild(h("div", { class: "card" }, h("h2", { text: "Akun" }), h("div", { class: "stat" },
      (me.playerNo ? h("div", { class: "r" }, h("span", { text: "ID akun" }), h("span", { text: "#" + me.playerNo })) : null), h("div", { class: "r" }, h("span", { text: "Gmail" }), h("span", { text: me.email })))));
    view.appendChild(h("button", { class: "btn ghost", onclick: function () {
      API.post("/api/auth/logout", {}).then(function () {}, function () {}).then(function () { API.setToken(""); showAuth(); });
    } }, icon("logout", 18), " Keluar"));
    view.appendChild(h("div", { class: "card danger" }, h("h2", { text: "Zona bahaya" }), h("p", { class: "desc", style: "margin:6px 0 0", text: "Hapus akun akan menghapus semua data akunmu secara permanen." }),
      h("button", { class: "btn danger", onclick: function () {
        var inp = h("input", { class: "in", placeholder: "Ketik HAPUS", autocapitalize: "characters" });
        U.modal({ title: "Hapus akun permanen?", body: h("div", null, h("p", { class: "desc", style: "margin:0 0 6px", text: "Tindakan ini tidak bisa dibatalkan. Ketik HAPUS untuk konfirmasi." }), inp),
          actions: [{ label: "Batal", kind: "ghost" }, { label: "Hapus akun", kind: "danger", close: false, onClick: function (close) {
            API.post("/api/me/delete", { confirm: inp.value }).then(function () { close(); API.setToken(""); showAuth("Akunmu sudah dihapus."); }, function (e) { U.toast(e.message, "err"); });
            return false;
          } }] });
      } }, icon("trash", 18), " Hapus akun permanen")));
  }

  var wordCount = function (s) { return (String(s).trim().match(/\S+/g) || []).length; };
  function pageContact() {
    view.appendChild(subHeader("Contact Dev"));
    var MAX = 250;
    var ta = h("textarea", { class: "in", rows: "6", placeholder: "Tulis laporan atau request untuk developer..." });
    var cnt = h("span", { class: "cnt", text: "0/" + MAX + " kata" });
    var err = h("div", { class: "err", hidden: true });
    var send = h("button", { class: "btn", text: "Kirim ke developer" });
    var listBox = h("div");
    ta.addEventListener("input", function () { var n = wordCount(ta.value); cnt.textContent = n + "/" + MAX + " kata"; cnt.classList.toggle("over", n > MAX); });
    send.addEventListener("click", function () {
      err.hidden = true;
      if (wordCount(ta.value) > MAX) { err.textContent = "Maksimal " + MAX + " kata."; err.hidden = false; return; }
      send.disabled = true;
      API.post("/api/me/contact", { text: ta.value }).then(function (r) { ta.value = ""; cnt.textContent = "0/" + MAX + " kata"; U.toast("Pesan terkirim ke developer."); paintList(r.items); },
        function (e) { err.textContent = e.message; err.hidden = false; }).then(function () { send.disabled = false; });
    });
    view.appendChild(h("div", { class: "card" }, ta, h("div", { class: "row", style: "margin-top:8px" }, cnt),
      h("div", { class: "sender" }, h("small", { text: "Dikirim sebagai" }), h("b", { text: "@" + me.username + " · " + me.email + (me.playerNo ? " · #" + me.playerNo : "") })),
      h("div", { class: "fast" }, h("small", { text: "Opsional, jika ingin dibalas/respon cepat:" }), h("a", { href: "https://" + CFG.TELEGRAM, target: "_blank", rel: "noopener", text: CFG.TELEGRAM })),
      send, err));
    view.appendChild(listBox);
    function paintList(items) {
      clear(listBox);
      if (!items.length) return;
      listBox.appendChild(h("h2", { class: "list-h", text: "Pesan kamu" }));
      items.forEach(function (c) {
        var card = h("div", { class: "card cmsg" }, h("p", { class: "ctext", text: c.text }), h("small", { text: U.ago(c.createdAt) }));
        c.replies.forEach(function (r) { card.appendChild(h("div", { class: "creply" }, h("div", { class: "cr-h" }, U.tag("owner", 12), h("small", { text: U.ago(r.createdAt) })), h("p", { text: r.text }))); });
        listBox.appendChild(card);
      });
    }
    API.post("/api/me/contacts", {}).then(function (r) { paintList(r.items); }, function () {});
  }

  /* ── mulai ── */
  boot();
})();
