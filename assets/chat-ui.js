/* Heika Tools — chat global (dipakai halaman pengunjung dan panel developer). */
(function () {
  "use strict";
  var U = window.HeikaUI, API = window.HeikaAPI, h = U.h, icon = U.icon;

  // opt: { admin: bool, onBack: fn }  → { destroy(), focusMessage(id) → bool, ready: Promise }
  function mount(root, opt) {
    opt = opt || {};
    var after = 0, epoch = null, me = 0, skew = 0, nextReset = 0, online = 0;
    var msgs = {}, replyTo = null, dead = false, timer = null, tick = null, firstDone;
    var ready = new Promise(function (res) { firstDone = res; });

    var sub = h("span", { class: "chat-sub", text: "Menghubungkan..." });
    var head = h("div", { class: "chat-head" },
      opt.onBack ? h("button", { class: "chat-back", "aria-label": "Kembali", onclick: opt.onBack }, icon("back", 20), "Kembali") : null,
      h("div", { class: "chat-title" }, h("b", { text: "Chat Global" }), sub));
    var empty = h("div", { class: "chat-empty" }, icon("chat", 34), h("p", { text: "Belum ada chat. Mulai percakapan!" }));
    var inner = h("div", { class: "chat-inner" });
    var list = h("div", { class: "chat-list" }, empty, inner);
    var rText = h("span", { class: "rtext" });
    var rBar = h("div", { class: "reply-bar", hidden: true }, icon("reply", 16), h("div", { class: "rbody" }, rText), h("button", { class: "icon-btn", "aria-label": "Batal balas", onclick: function () { setReply(null); } }, icon("x", 16)));
    var input = h("input", { class: "chat-in", type: "text", maxlength: "300", placeholder: "Tulis pesan...", autocomplete: "off", enterkeyhint: "send" });
    var sendBtn = h("button", { class: "chat-send", "aria-label": "Kirim", onclick: send }, icon("send", 20));
    input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); send(); } });
    var screen = h("div", { class: "chat-screen" + (opt.admin ? " admin" : "") }, head, list, rBar, h("div", { class: "chat-compose" }, input, sendBtn));
    root.appendChild(screen);

    function nearBottom() { return list.scrollHeight - list.scrollTop - list.clientHeight < 90; }
    function toBottom() { list.scrollTop = list.scrollHeight; }

    function setReply(m) {
      replyTo = m;
      rBar.hidden = !m;
      if (m) { rText.textContent = ""; rText.appendChild(h("b", { text: "Membalas @" + m.username })); rText.appendChild(h("span", { text: m.text })); input.focus(); }
    }

    function actions(m) {
      if (m.uid === me) return;
      var mod;
      var body = h("div", null,
        h("div", { class: "act-preview" }, h("b", { text: "@" + m.username }), h("span", { text: m.text })),
        h("div", { class: "act-btns" },
          h("button", { class: "act-btn report", onclick: function () {
            mod.close();
            U.confirm("Laporkan chat ini?", "Chat ini akan dikirim ke developer untuk dicek, beserta isi chat di sekitarnya.", "Laporkan", function () {
              API.post("/api/chat/report", { messageId: m.id }).then(function () { U.toast("Laporan terkirim ke developer."); }, function (e) { U.toast(e.message, "err"); });
            }, "danger");
          } }, icon("flag", 22), h("span", { text: "Report" })),
          h("button", { class: "act-btn", onclick: function () { mod.close(); setReply(m); } }, icon("reply", 22), h("span", { text: "Reply" }))));
      mod = U.modal({ title: "Pesan", body: body, sheet: true });
    }
    function hold(node, m) {
      var t = null, sx = 0, sy = 0, fired = false;
      var stop = function () { if (t) { clearTimeout(t); t = null; } };
      node.addEventListener("pointerdown", function (e) {
        if (e.button > 0) return;
        fired = false; sx = e.clientX; sy = e.clientY;
        t = setTimeout(function () { t = null; fired = true; try { if (navigator.vibrate) navigator.vibrate(15); } catch (x) {} actions(m); }, 450);
      });
      node.addEventListener("pointermove", function (e) { if (t && (Math.abs(e.clientX - sx) > 10 || Math.abs(e.clientY - sy) > 10)) stop(); });
      ["pointerup", "pointercancel", "pointerleave"].forEach(function (ev) { node.addEventListener(ev, stop); });
      node.addEventListener("contextmenu", function (e) { e.preventDefault(); if (!fired) actions(m); });
    }

    function build(m) {
      var mine = m.uid === me;
      var meta = h("div", { class: "meta" }, h("span", { class: "nm", text: "@" + m.username }), U.tag(m.role, 12));
      var bub = h("div", { class: "bub" }, m.role === "owner" || m.role === "vip" ? h("i", { class: "shine" }) : null, meta,
        m.reply ? h("div", { class: "quote" }, h("b", { text: "@" + m.reply.username }), h("span", { text: m.reply.text })) : null,
        h("div", { class: "tx", text: m.text }), h("div", { class: "tm", text: U.clock(m.t) }));
      hold(bub, m);
      var el = h("div", { class: "msg r-" + m.role + (mine ? " mine" : ""), "data-id": m.id },
        mine ? null : U.avatar({ username: m.username, role: m.role }, 34), bub,
        mine ? null : h("button", { class: "rbtn", "aria-label": "Balas", onclick: function () { setReply(m); } }, icon("reply", 16)),
        opt.admin ? h("button", { class: "rbtn del", "aria-label": "Hapus", onclick: function () {
          API.post("/api/admin/chat/delete", { id: m.id }).then(function () { el.remove(); delete msgs[m.id]; refreshEmpty(); }, function (e) { U.toast(e.message, "err"); });
        } }, icon("trash", 16)) : null);
      return el;
    }
    function refreshEmpty() { empty.style.display = Object.keys(msgs).length ? "none" : ""; }
    function addMessages(arr) {
      var stick = nearBottom(), mineNew = false;
      arr.forEach(function (m) {
        if (msgs[m.id]) return;
        var el = build(m); el.__m = m; msgs[m.id] = el; inner.appendChild(el);
        if (m.uid === me) mineNew = true;
      });
      refreshEmpty();
      if (stick || mineNew) toBottom();
    }
    function resetUi() { Object.keys(msgs).forEach(function (k) { msgs[k].remove(); }); msgs = {}; setReply(null); refreshEmpty(); }

    function send() {
      var text = input.value.trim();
      if (!text || sendBtn.disabled) return;
      sendBtn.disabled = true;
      API.post("/api/chat/send", { text: text, replyTo: replyTo ? replyTo.id : undefined }).then(function (r) {
        input.value = ""; setReply(null); addMessages([r.message]); toBottom();
      }, function (e) { U.toast(e.message, "err"); }).then(function () { sendBtn.disabled = false; input.focus(); });
    }

    function paintSub() {
      var left = Math.max(0, nextReset - (Date.now() + skew));
      var mm = String(Math.floor(left / 60000)).padStart(2, "0"), ss = String(Math.floor((left % 60000) / 1000)).padStart(2, "0");
      sub.textContent = online + " online · chat dihapus dalam " + mm + ":" + ss;
    }
    function poll() {
      if (dead) return;
      API.post("/api/chat/list", { after: after }, { timeout: 10000 }).then(function (r) {
        if (dead) return;
        me = r.me; online = r.online; nextReset = r.nextReset; skew = r.now ? r.now - Date.now() : 0;
        if (epoch !== null && r.epoch !== epoch) { resetUi(); }
        epoch = r.epoch;
        if (r.messages.length) { addMessages(r.messages); after = Math.max(after, r.messages[r.messages.length - 1].id); }
        paintSub();
        if (firstDone) { firstDone(); firstDone = null; }
        timer = setTimeout(poll, document.hidden ? 6000 : 2000);
      }, function () { timer = setTimeout(poll, 4000); });
    }
    tick = setInterval(function () { if (epoch !== null) paintSub(); }, 1000);
    poll();

    return {
      ready: ready,
      destroy: function () { dead = true; clearTimeout(timer); clearInterval(tick); },
      focusMessage: function (id) {
        var el = msgs[id];
        if (!el) return false;
        el.scrollIntoView({ block: "center", behavior: "smooth" });
        el.classList.add("flash"); setTimeout(function () { el.classList.remove("flash"); }, 1800);
        if (el.__m && el.__m.uid !== me) setReply(el.__m);
        return true;
      }
    };
  }
  window.HeikaChat = { mount: mount };
})();
