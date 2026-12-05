/* Heika Tools — panel developer (akun role Developer). Satu token login dibagi dengan halaman pengunjung. */
(function () {
  "use strict";
  var API = window.HeikaAPI, U = window.HeikaUI, TOOLS = window.HEIKA_TOOLS, CFG = window.HEIKA_CONFIG;
  var h = U.h, clear = U.clear, icon = U.icon, fmtNum = U.fmtNum;
  var root = document.getElementById("root");
  var names = {}; TOOLS.forEach(function (t) { names[t.id] = t; });
  var call = function (path, body) { return API.post(path, body || {}, { timeout: 30000 }); };
  var ROLE_OPTS = [["owner", "Developer"], ["moderator", "Moderator"], ["vip", "Premium"], ["verified", "Verified"], ["beta", "Beta"]];

  /* ── masuk ── */
  function boot() {
    clear(root);
    if (!API.getToken()) return login();
    API.post("/api/auth/me", {}).then(function (r) {
      if (r.user.role !== "owner") { API.setToken(""); return login("Akun ini bukan Developer."); }
      panel();
    }, function () { login(); });
  }
  function login(notice) {
    clear(root);
    window.HeikaAuth.mount(root, { ownerOnly: true, notice: notice, onDone: function () { panel(); } });
  }
  window.addEventListener("heika:auth", function () { login("Sesi habis, login lagi."); });

  /* ── kerangka panel ── */
  var tab = "dash", badges = { contacts: 0, reports: 0 }, body, tabsEl, stopFns = [];
  var TABS = [["dash", "Dashboard", "dash"], ["users", "Akun", "users"], ["chat", "Chat", "chat"], ["inbox", "Pesan", "mail"], ["reports", "Laporan", "flag"], ["notify", "Notif", "megaphone"], ["settings", "Setting", "sliders"]];
  function panel() {
    clear(root);
    var wrap = h("main", { class: "wrap dev" });
    var out = h("button", { class: "btn sm ghost", onclick: function () {
      API.post("/api/auth/logout", {}).then(function () {}, function () {}).then(function () { API.setToken(""); login(); });
    } }, icon("logout", 16), " Keluar");
    wrap.appendChild(h("div", { class: "top" }, h("div", { class: "logo", text: "H" }), h("div", { style: "flex:1;min-width:0" }, h("div", { class: "eyebrow", text: "Heika Tools" }), h("h1", { text: "Developer" })), out));
    tabsEl = h("div", { class: "dtabs" });
    wrap.appendChild(tabsEl);
    body = h("div"); wrap.appendChild(body);
    root.appendChild(wrap);
    paintTabs(); show(tab);
    refreshBadges(); var t = setInterval(refreshBadges, 20000); stopFns.push(function () { clearInterval(t); });
  }
  function paintTabs() {
    clear(tabsEl);
    TABS.forEach(function (t) {
      var n = t[0] === "inbox" ? badges.contacts : t[0] === "reports" ? badges.reports : 0;
      tabsEl.appendChild(h("button", { class: tab === t[0] ? "on" : "", onclick: function () { show(t[0]); } }, icon(t[2], 16), t[1], n ? h("span", { class: "cbadge", text: String(n) }) : null));
    });
  }
  function refreshBadges() {
    call("/api/admin/overview").then(function (d) { badges.contacts = d.unreadContacts; badges.reports = d.openReports; paintTabs(); }, function () {});
  }
  function show(t) {
    stopFns.forEach(function (f) { try { f(); } catch (e) {} }); stopFns = [];
    stopFns.push((function () { var tm = setInterval(refreshBadges, 20000); return function () { clearInterval(tm); }; })());
    tab = t; paintTabs(); clear(body);
    ({ dash: dash, users: users, chat: chatTab, inbox: inbox, reports: reports, notify: notify, settings: settings })[t]();
  }
  function err(box, e) { clear(box); box.appendChild(h("div", { class: "err", text: e.message })); }
  function loading(box) { clear(box); box.appendChild(h("div", { class: "empty", text: "Memuat..." })); }
  function chip(text, cls) { return h("span", { class: "chip " + (cls || ""), text: text }); }
  function idLabel(u) { return u.playerNo ? "#" + u.playerNo : "beta"; }

  /* ── Dashboard ── */
  function dash() {
    var box = h("div"); body.appendChild(box); loading(box);
    call("/api/admin/overview").then(function (d) {
      clear(box);
      var card = function (num, label, go) { var c = h("div", { class: "card statc" }, h("div", { class: "big", text: num }), h("div", { class: "big-l", text: label })); if (go) { c.style.cursor = "pointer"; c.addEventListener("click", function () { show(go); }); } return c; };
      box.appendChild(h("div", { class: "grid2" }, card(fmtNum(d.visitors), "Pengunjung (tampil)"), card(fmtNum(d.visitorsReal), "Pengunjung asli"), card(fmtNum(d.accounts), "Akun", "users"), card(fmtNum(d.online), "Online sekarang", "chat")));
      box.appendChild(h("div", { class: "grid2" }, card(fmtNum(d.unreadContacts), "Pesan baru", "inbox"), card(fmtNum(d.openReports), "Laporan terbuka", "reports")));
      var row = function (k, v) { return h("div", { class: "r" }, h("span", { text: k }), h("span", { text: v })); };
      box.appendChild(h("div", { class: "card" }, h("h2", { text: "Server" }), h("div", { class: "stat" },
        h("div", { class: "r" }, h("span", { text: "Bot WhatsApp" }), h("span", { class: "pill " + (d.bot ? "on" : "off"), text: d.bot ? "Online" : "Offline" })),
        row("Nomor bot", "+" + d.botNumber), row("Aktif sejak", U.fmtUptime(d.uptime || 0) + " lalu"), row("Link tunnel", d.tunnel || "tidak aktif"), row("Maintenance", d.maintenance ? "Aktif" : "Mati"))));
      var rows = (d.usage || []).slice().sort(function (a, b) { return b.count - a.count; });
      var max = Math.max.apply(null, rows.map(function (r) { return r.count; }).concat([1]));
      var bars = h("div", { class: "bars" });
      rows.forEach(function (r) {
        var fill = h("i"); fill.style.width = Math.max(r.count ? 4 : 0, Math.round(r.count / max * 100)) + "%";
        bars.appendChild(h("div", { class: "bar-row" }, h("div", { class: "meta" }, h("span", { text: names[r.id] ? names[r.id].name : r.id }), h("span", { text: fmtNum(r.count) + "x" })), h("div", { class: "bar" }, fill)));
      });
      box.appendChild(h("div", { class: "card" }, h("h2", { text: "Pemakaian tools" }), bars));
      var q = d.queues || {};
      box.appendChild(h("div", { class: "card" }, h("h2", { text: "Antrian proses" }), h("div", { class: "stat" }, Object.keys(q).map(function (k) { return row(k, q[k].running + " jalan · " + q[k].waiting + " antre"); }))));
      box.appendChild(h("button", { class: "btn ghost", onclick: function () { show("dash"); } }, icon("refresh", 18), " Segarkan"));
    }, function (e) { err(box, e); });
  }

  /* ── Akun ── */
  function users() {
    var q = h("input", { class: "in", placeholder: "Cari username / gmail / ID...", style: "margin-top:0" });
    var list = h("div", { style: "margin-top:14px" });
    body.appendChild(q); body.appendChild(list);
    var timer;
    function load() { loading(list); call("/api/admin/users", { q: q.value }).then(paint, function (e) { err(list, e); }); }
    function act(u, action, extra) {
      return call("/api/admin/user", Object.assign({ id: u.id, action: action, q: q.value }, extra || {})).then(function (r) { paint(r); U.toast("Tersimpan"); }, function (e) { U.toast(e.message, "err"); });
    }
    function paint(r) {
      clear(list);
      if (!r.users.length) return list.appendChild(h("div", { class: "empty", text: "Tidak ada akun." }));
      list.appendChild(h("div", { class: "hint", style: "margin:0 0 10px", text: r.users.length + " akun" }));
      r.users.forEach(function (u) {
        var isSelf = u.id === 1;
        var sel = h("select", { class: "in sm" }, ROLE_OPTS.map(function (o) { return h("option", { value: o[0], text: o[1], selected: o[0] === u.role }); }));
        sel.addEventListener("change", function () {
          var next = sel.value;
          if (next === "owner") return U.confirm("Jadikan Developer?", "@" + u.username + " akan punya akses penuh ke panel developer.", "Ya, jadikan", function () { act(u, "role", { role: next }); }, "danger");
          act(u, "role", { role: next });
        });
        var meta = h("div", { class: "uchips" }, chip(idLabel(u), "id"), u.banned ? chip("Diblokir", "bad") : null, u.expiresAt ? chip("Beta hingga " + new Date(u.expiresAt).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" }), "warn") : null, u.lastSeen ? chip("Aktif " + U.ago(u.lastSeen)) : null);
        var actions = isSelf ? h("div", { class: "hint", text: "Akun developer utama." }) : h("div", { class: "uact" }, sel,
          u.banned ? h("button", { class: "btn sm", onclick: function () { act(u, "unban"); } }, "Unban") : h("button", { class: "btn sm danger", onclick: function () {
            var reason = h("input", { class: "in", placeholder: "Alasan (opsional)" });
            U.modal({ title: "Blokir @" + u.username, body: reason, actions: [{ label: "Batal", kind: "ghost" }, { label: "Blokir", kind: "danger", onClick: function () { act(u, "ban", { reason: reason.value }); } }] });
          } }, "Ban"),
          h("button", { class: "btn sm ghost", onclick: function () { U.confirm("Hapus akun?", "@" + u.username + " dan semua datanya akan dihapus permanen.", "Hapus", function () { act(u, "delete"); }, "danger"); } }, icon("trash", 16)));
        list.appendChild(h("div", { class: "card ucard" }, h("div", { class: "uhead" }, U.avatar({ username: u.username, role: u.role }, 44),
          h("div", { style: "min-width:0;flex:1" }, h("div", { class: "uname" }, h("b", { text: "@" + u.username }), U.tag(u.role, 12)), h("div", { class: "hint", style: "margin:0;word-break:break-all", text: u.email }))), meta, actions));
      });
    }
    q.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(load, 300); });
    load();
  }

  /* ── Chat global (developer bisa kirim dan hapus pesan) ── */
  function chatTab() {
    var holder = h("div"); body.appendChild(holder);
    var c = window.HeikaChat.mount(holder, { admin: true });
    stopFns.push(function () { c.destroy(); });
  }

  /* ── Pesan dari Contact Dev ── */
  function inbox() {
    var box = h("div"); body.appendChild(box); loading(box);
    function paint(items) {
      clear(box);
      if (!items.length) return box.appendChild(h("div", { class: "card empty", text: "Belum ada pesan masuk." }));
      items.forEach(function (c) {
        var ta = h("textarea", { class: "in", rows: "2", placeholder: "Balas ke @" + c.username + "..." });
        var send = h("button", { class: "btn sm", text: "Kirim balasan", onclick: function () {
          if (!ta.value.trim()) return U.toast("Tulis balasan dulu.", "err");
          send.disabled = true;
          call("/api/admin/contact/reply", { id: c.id, text: ta.value }).then(function (r) { U.toast("Balasan terkirim ke akun target."); paint(r.items); refreshBadges(); }, function (e) { U.toast(e.message, "err"); send.disabled = false; });
        } });
        var card = h("div", { class: "card msgc" + (c.read ? "" : " unread") },
          h("div", { class: "uhead" }, U.avatar({ username: c.username, role: c.role }, 38), h("div", { style: "min-width:0;flex:1" }, h("div", { class: "uname" }, h("b", { text: "@" + c.username }), U.tag(c.role, 12), chip(c.playerNo ? "#" + c.playerNo : "beta", "id")), h("div", { class: "hint", style: "margin:0;word-break:break-all", text: c.email + " · " + U.ago(c.createdAt) }))),
          h("p", { class: "ctext", text: c.text }));
        c.replies.forEach(function (r) { card.appendChild(h("div", { class: "creply" }, h("div", { class: "cr-h" }, U.tag("owner", 12), h("small", { text: U.ago(r.createdAt) })), h("p", { text: r.text }))); });
        card.appendChild(ta); card.appendChild(h("div", { class: "uact", style: "margin-top:8px" }, send, c.read ? null : h("button", { class: "btn sm ghost", onclick: function () { call("/api/admin/contact/read", { id: c.id }).then(function () { show("inbox"); refreshBadges(); }); } }, "Tandai dibaca")));
        box.appendChild(card);
      });
    }
    call("/api/admin/contacts").then(function (r) { paint(r.items); }, function (e) { err(box, e); });
  }

  /* ── Laporan chat ── */
  function reports() {
    var box = h("div"); body.appendChild(box); loading(box);
    function paint(items) {
      clear(box);
      if (!items.length) return box.appendChild(h("div", { class: "card empty", text: "Belum ada laporan." }));
      items.forEach(function (r) {
        var ctx = h("div", { class: "rctx" }, r.context.map(function (m) { return h("div", null, h("b", { text: "@" + m.username + ": " }), m.text); }));
        box.appendChild(h("div", { class: "card rcard" + (r.status === "open" ? "" : " done") },
          h("div", { class: "row", style: "justify-content:space-between" }, h("div", { class: "uname" }, h("b", { text: "@" + r.reporter }), icon("arrow", 14), h("b", { class: "bad", text: "@" + r.target })), chip(r.status === "open" ? "Terbuka" : "Selesai", r.status === "open" ? "warn" : "")),
          h("p", { class: "ctext", text: r.text }), h("div", { class: "hint", style: "margin:0 0 6px", text: U.ago(r.createdAt) + " · chat di sekitarnya:" }), ctx,
          h("div", { class: "uact", style: "margin-top:10px" },
            h("button", { class: "btn sm danger", onclick: function () {
              U.confirm("Blokir @" + r.target + "?", "Akun akan diblokir dan laporan ditandai selesai.", "Blokir", function () {
                call("/api/admin/user", { id: r.targetId, action: "ban", reason: "Laporan chat" }).then(function () { return call("/api/admin/report/status", { id: r.id, status: "done" }); }).then(function (x) { paint(x.items); refreshBadges(); U.toast("Akun diblokir."); }, function (e) { U.toast(e.message, "err"); });
              }, "danger");
            } }, "Blokir target"),
            h("button", { class: "btn sm ghost", onclick: function () { call("/api/admin/report/status", { id: r.id, status: r.status === "open" ? "done" : "open" }).then(function (x) { paint(x.items); refreshBadges(); }); } }, r.status === "open" ? "Tandai selesai" : "Buka lagi"))));
      });
    }
    call("/api/admin/reports").then(function (r) { paint(r.items); }, function (e) { err(box, e); });
  }

  /* ── Kirim notifikasi ── */
  function notify() {
    var to = h("input", { class: "in", placeholder: "Kosongkan = semua akun. Atau username / gmail / #ID" });
    var kind = h("select", { class: "in" }, [["update", "Update"], ["warning", "Peringatan"], ["info", "Info"]].map(function (k) { return h("option", { value: k[0], text: k[1] }); }));
    var title = h("input", { class: "in", maxlength: "80", placeholder: "Judul" });
    var text = h("textarea", { class: "in", rows: "3", maxlength: "400", placeholder: "Isi notifikasi (opsional)" });
    var hist = h("div");
    var send = h("button", { class: "btn", text: "Kirim notifikasi", onclick: function () {
      send.disabled = true;
      call("/api/admin/notify", { to: to.value, kind: kind.value, title: title.value, body: text.value }).then(function (r) { U.toast("Notifikasi terkirim."); title.value = ""; text.value = ""; paintHist(r.items); }, function (e) { U.toast(e.message, "err"); }).then(function () { send.disabled = false; });
    } });
    body.appendChild(h("div", { class: "card" }, h("h2", { text: "Kirim notifikasi" }), h("label", { class: "f", text: "Tujuan" }), to, h("label", { class: "f", text: "Jenis" }), kind, h("label", { class: "f", text: "Judul" }), title, h("label", { class: "f", text: "Isi" }), text, send));
    body.appendChild(hist);
    function paintHist(items) {
      clear(hist);
      if (!items.length) return;
      hist.appendChild(h("h2", { class: "list-h", text: "Terkirim" }));
      items.forEach(function (n) { hist.appendChild(h("div", { class: "card" }, h("div", { class: "row", style: "justify-content:space-between" }, h("b", { text: n.title }), chip(n.to ? "@" + n.to : "Semua", n.to ? "" : "id")), n.body ? h("p", { class: "ctext", style: "margin:6px 0 0", text: n.body }) : null, h("small", { class: "hint", text: U.ago(n.createdAt) + " · " + n.kind }))); });
    }
    call("/api/admin/notifs").then(function (r) { paintHist(r.items); }, function () {});
  }

  /* ── Setting ── */
  function toggle(on, onChange) {
    var b = h("button", { class: "switch" + (on ? " on" : "") });
    b.addEventListener("click", function () { var next = !b.classList.contains("on"); b.disabled = true; onChange(next).then(function () { b.classList.toggle("on", next); }, function (e) { U.toast(e.message, "err"); }).then(function () { b.disabled = false; }); });
    return b;
  }
  function settings() {
    var box = h("div"); body.appendChild(box); loading(box);
    call("/api/admin/overview").then(function (d) {
      clear(box);
      var vis = h("input", { class: "in", type: "number", min: "0", inputmode: "numeric", value: String(d.visitors) });
      box.appendChild(h("div", { class: "card" }, h("h2", { text: "Jumlah pengunjung" }), h("p", { class: "sub", text: "Angka yang tampil di Home. Pengunjung baru tetap menambah +1 dari angka ini." }), vis,
        h("button", { class: "btn", onclick: function () { call("/api/admin/settings", { visitors: vis.value }).then(function (r) { vis.value = r.visitors; U.toast("Tersimpan: " + fmtNum(r.visitors)); }, function (e) { U.toast(e.message, "err"); }); } }, "Simpan jumlah pengunjung")));
      var inputs = {};
      var usageRows = h("div", { class: "tbl" });
      (d.usage || []).forEach(function (u) {
        var i = h("input", { class: "in sm num", type: "number", min: "0", inputmode: "numeric", value: String(u.count) });
        inputs[u.id] = i;
        usageRows.appendChild(h("div", { class: "row" }, h("b", { class: "tn", text: names[u.id] ? names[u.id].name : u.id }), i));
      });
      box.appendChild(h("div", { class: "card" }, h("h2", { text: "Jumlah tools dipakai" }), h("p", { class: "sub", text: "Mengatur angka di grafik Home dan total tools dipakai." }), usageRows,
        h("button", { class: "btn", onclick: function () {
          var usage = {}; Object.keys(inputs).forEach(function (k) { usage[k] = inputs[k].value; });
          call("/api/admin/settings", { usage: usage }).then(function () { U.toast("Jumlah tools tersimpan."); }, function (e) { U.toast(e.message, "err"); });
        } }, "Simpan jumlah tools")));
      box.appendChild(h("div", { class: "card" }, h("div", { class: "row" }, h("div", null, h("h2", { text: "Mode maintenance" }), h("p", { class: "sub", style: "margin:0", text: "Pengunjung hanya melihat halaman Server Maintenance." })),
        toggle(d.maintenance, function (v) { return call("/api/admin/settings", { maintenance: v }); }))));
      var list = h("div", { class: "tbl" });
      TOOLS.forEach(function (t) {
        list.appendChild(h("div", { class: "row" }, h("div", { class: "tn-row" }, h("div", { class: "ibox sm" }, icon(t.id, 18)), h("b", { text: t.name })),
          toggle(d.tools[t.id] !== false, function (v) { var o = {}; o[t.id] = v; return call("/api/tools/visibility", { tools: o }); })));
      });
      box.appendChild(h("div", { class: "card" }, h("h2", { text: "Tools aktif" }), h("p", { class: "sub", text: "Matikan tools yang sedang bermasalah." }), list));
      var sub = h("input", { class: "in", value: d.tunnelSubdomain || "", placeholder: "heika-tools", autocapitalize: "none" });
      var apiIn = h("input", { class: "in", value: API.BASE, placeholder: "https://api.haeuin.my.id", autocapitalize: "none" });
      box.appendChild(h("div", { class: "card" }, h("h2", { text: "Link API (tunnel)" }), h("p", { class: "sub", text: "Link saat ini: " + (d.tunnel || "tidak aktif") }),
        h("p", { class: "hint", style: "margin:0 0 6px", text: "Cloudflare Tunnel: hostname diatur di dashboard Cloudflare (Public Hostname). Subdomain di bawah hanya dipakai kalau memakai LocalTunnel." }),
        h("label", { class: "f", text: "Subdomain LocalTunnel (server)" }), sub,
        h("button", { class: "btn ghost", onclick: function () { call("/api/admin/settings", { tunnelSubdomain: sub.value }).then(function () { U.toast("Tersimpan. Tunnel disambung ulang, tunggu beberapa detik."); }, function (e) { U.toast(e.message, "err"); }); } }, "Simpan & sambung ulang"),
        h("label", { class: "f", text: "Link API untuk browser ini" }), apiIn,
        h("div", { class: "uact", style: "margin-top:10px" },
          h("button", { class: "btn sm", onclick: function () { try { localStorage.setItem("heika-api-base", apiIn.value.trim().replace(/\/+$/, "")); } catch (e) {} U.toast("Tersimpan. Memuat ulang..."); setTimeout(function () { location.reload(); }, 700); } }, "Pakai link ini"),
          h("button", { class: "btn sm ghost", onclick: function () { try { localStorage.removeItem("heika-api-base"); } catch (e) {} location.reload(); } }, "Kembali ke bawaan")),
        h("p", { class: "hint", text: "Link bawaan frontend ada di assets/config.js (" + CFG.API_DEFAULT + ")." })));
      var tags = h("div", { class: "tag-demo" });
      ROLE_OPTS.forEach(function (o) { tags.appendChild(h("div", { class: "row", style: "justify-content:flex-start;gap:12px;padding:6px 0" }, U.tag(o[0], 14), h("span", { class: "hint", style: "margin:0", text: o[1] }))); });
      box.appendChild(h("div", { class: "card" }, h("h2", { text: "Nametag role" }), tags));
    }, function (e) { err(box, e); });
  }

  boot();
})();
