/* Heika Tools — helper UI bersama (halaman pengunjung & panel developer). Semua ikon = SVG. */
(function () {
  "use strict";
  var SVGNS = "http://www.w3.org/2000/svg";

  function h(tag, attrs) {
    var el = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === false || v == null) return;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) return c.forEach(function (x) { add(el, x); });
    el.appendChild(typeof c === "object" ? c : document.createTextNode(String(c)));
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

  function icon(name, size, opt) {
    opt = opt || {};
    var s = document.createElementNS(SVGNS, "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("width", size || 24); s.setAttribute("height", size || 24);
    s.setAttribute("fill", opt.fill || "none"); s.setAttribute("stroke", "currentColor");
    s.setAttribute("stroke-width", opt.stroke || "2.4"); s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round");
    s.setAttribute("aria-hidden", "true");
    s.innerHTML = (window.HEIKA_ICONS || {})[name] || "";
    return s;
  }

  /* ── format ── */
  var fmtNum = function (n) { return Number(n || 0).toLocaleString("id-ID"); };
  function fmtBytes(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }
  function fmtUptime(s) { var d = Math.floor(s / 86400), hh = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60); return (d ? d + " hari " : "") + (hh ? hh + " jam " : "") + m + " menit"; }
  function ago(t) {
    var s = Math.max(0, Math.round((Date.now() - t) / 1000));
    if (s < 45) return "baru saja";
    if (s < 3600) return Math.round(s / 60) + " menit lalu";
    if (s < 86400) return Math.round(s / 3600) + " jam lalu";
    return Math.round(s / 86400) + " hari lalu";
  }
  function clock(t) { return new Date(t).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false }).replace(".", ":"); }
  function greeting() {
    var hr = new Date().getHours();
    return hr >= 4 && hr < 11 ? "selamat pagi" : hr >= 11 && hr < 15 ? "selamat siang" : hr >= 15 && hr < 18 ? "selamat sore" : "selamat malam";
  }

  /* ── nametag role ── */
  var ROLES = {
    owner: { label: "Developer", cls: "owner" },
    moderator: { label: "Moderator", cls: "moderator" },
    vip: { label: "Premium", cls: "vip" },
    verified: { label: "Verified", cls: "verified" },
    beta: { label: "Beta", cls: "beta" }
  };
  var TAG_ICON = {
    owner: '<path d="m8 7-5 5 5 5"/><path d="m16 7 5 5-5 5"/><path d="m14 4-4 16"/>',
    vip: '<path d="M2.5 8.5 7 12l5-7 5 7 4.5-3.5L19.5 19h-15z" fill="currentColor"/>',
    verified: '<path d="M12 2l2.5 2 3.2-.3 1 3 2.6 1.9-1 3.1 1 3.1-2.6 1.9-1 3-3.2-.3L12 22l-2.5-2-3.2.3-1-3L2.7 15.3l1-3.1-1-3.1 2.6-1.9 1-3 3.2.3z" fill="currentColor" stroke="none"/><path d="m8.2 12.3 2.6 2.6 5-5.2" stroke="#fff" stroke-width="2.6" fill="none"/>',
    beta: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>'
  };
  function rawSvg(markup, size, opt) {
    opt = opt || {};
    var s = document.createElementNS(SVGNS, "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("width", size); s.setAttribute("height", size);
    s.setAttribute("fill", opt.fill || "none"); s.setAttribute("stroke", "currentColor"); s.setAttribute("stroke-width", opt.stroke || "2.6");
    s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round"); s.setAttribute("aria-hidden", "true");
    if (opt.cls) s.setAttribute("class", opt.cls);
    s.innerHTML = markup;
    return s;
  }
  function tag(role, size) {
    var r = ROLES[role] || ROLES.beta, sz = size || 13, icons = window.HEIKA_ICONS || {};
    var main = rawSvg(role === "moderator" ? icons.mod : (TAG_ICON[role] || TAG_ICON.beta), sz);
    var el = h("span", { class: "nt nt-" + r.cls }, main, h("b", { text: r.label }));
    if (role === "owner") { // dekorasi bidak catur (SVG), neon hitam-putih
      el.appendChild(rawSvg(icons.pawn, sz, { fill: "currentColor", stroke: "1.6", cls: "cp" }));
      el.appendChild(rawSvg(icons.knight, sz + 1, { fill: "currentColor", stroke: "1.4", cls: "cp r" }));
    }
    return el;
  }

  /* ── avatar lingkaran ── */
  function avatar(user, size) {
    var el = h("div", { class: "avatar-c" + (user && user.role === "owner" ? " av-owner" : "") });
    el.style.width = el.style.height = (size || 40) + "px";
    el.style.fontSize = Math.round((size || 40) * 0.42) + "px";
    if (user && user.avatar) { var im = h("img", { src: user.avatar, alt: "" }); el.appendChild(im); }
    else el.textContent = ((user && user.username) || "?").charAt(0).toUpperCase();
    return el;
  }

  /* ── toast ── */
  var toastEl, toastTimer;
  function toast(msg, kind) {
    if (!toastEl) { toastEl = h("div", { class: "toast" }); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.className = "toast show" + (kind === "err" ? " err" : "");
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.className = "toast"; }, 2800);
  }

  /* ── modal ── */
  function modal(opt) {
    var back = h("div", { class: "modal-back" });
    var box = h("div", { class: "modal" + (opt.sheet ? " sheet" : "") });
    var head = h("div", { class: "modal-head" }, h("h2", { text: opt.title || "" }), h("button", { class: "icon-btn", "aria-label": "Tutup", onclick: close }, icon("x", 20)));
    var body = h("div", { class: "modal-body" }, opt.body);
    box.appendChild(head); box.appendChild(body);
    if (opt.actions && opt.actions.length) {
      var row = h("div", { class: "modal-actions" });
      opt.actions.forEach(function (a) {
        row.appendChild(h("button", { class: "btn sm " + (a.kind || ""), text: a.label, onclick: function () { if (a.onClick) { var r = a.onClick(close); if (r === false) return; } if (a.close !== false) close(); } }));
      });
      box.appendChild(row);
    }
    back.appendChild(box);
    back.addEventListener("click", function (e) { if (e.target === back) close(); });
    document.body.appendChild(back);
    requestAnimationFrame(function () { back.classList.add("show"); });
    function close() { back.classList.remove("show"); setTimeout(function () { back.remove(); if (opt.onClose) opt.onClose(); }, 200); }
    return { close: close, body: body, box: box };
  }
  function confirmBox(title, text, okLabel, onOk, kind) {
    return modal({ title: title, body: h("p", { class: "desc", style: "margin:0", text: text }), actions: [{ label: "Batal", kind: "ghost" }, { label: okLabel || "Ya", kind: kind || "", onClick: onOk }] });
  }

  /* ── dynamic island ── */
  var islandEl, islandTimer, islandQueue = [], islandBusy = false;
  function islandShow(opt) { islandQueue.push(opt); if (!islandBusy) islandNext(); }
  function islandNext() {
    var opt = islandQueue.shift();
    if (!opt) { islandBusy = false; return; }
    islandBusy = true;
    if (!islandEl) { islandEl = h("div", { class: "island", role: "status" }); document.body.appendChild(islandEl); }
    clear(islandEl);
    var closeBtn = h("button", { class: "island-x", "aria-label": "Tutup", onclick: function (e) { e.stopPropagation(); hide(); } }, icon("x", 16));
    islandEl.appendChild(h("div", { class: "island-ic" }, icon(opt.icon || "bell", 18)));
    islandEl.appendChild(h("div", { class: "island-tx" }, h("div", { class: "island-t1", text: opt.title || "" }), h("div", { class: "island-t2", text: opt.text || "" })));
    islandEl.appendChild(closeBtn);
    islandEl.style.cursor = opt.onClick ? "pointer" : "default";
    islandEl.onclick = function () { if (opt.onClick) { hide(); opt.onClick(); } };
    islandEl.classList.remove("show"); void islandEl.offsetWidth; islandEl.classList.add("show");
    clearTimeout(islandTimer);
    islandTimer = setTimeout(hide, opt.duration || 4000);
    function hide() {
      clearTimeout(islandTimer);
      islandEl.classList.remove("show");
      setTimeout(islandNext, 380);
    }
  }

  window.HeikaUI = { h: h, add: add, clear: clear, icon: icon, fmtNum: fmtNum, fmtBytes: fmtBytes, fmtUptime: fmtUptime, ago: ago, clock: clock, greeting: greeting,
    ROLES: ROLES, tag: tag, avatar: avatar, toast: toast, modal: modal, confirm: confirmBox, island: islandShow };
})();
