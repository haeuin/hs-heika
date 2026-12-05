/* Heika Tools — layar login: Masuk, Daftar, Akun Beta. Dipakai pengunjung dan panel developer. */
(function () {
  "use strict";
  var U = window.HeikaUI, API = window.HeikaAPI, h = U.h, icon = U.icon;

  // opt: { ownerOnly, onDone(user), notice }
  function mount(root, opt) {
    opt = opt || {};
    U.clear(root);
    var tab = "login";
    var card = h("div", { class: "auth-card" });
    root.appendChild(h("div", { class: "auth-wrap" }, card));

    function field(label, input) { return [h("label", { class: "f", text: label }), input]; }
    function done(res) { API.setToken(res.token); opt.onDone(res.user); }
    function submitter(btn, errBox, fn) {
      return function (e) {
        e.preventDefault();
        errBox.hidden = true; btn.disabled = true; var old = btn.textContent; btn.textContent = "Memproses...";
        Promise.resolve().then(fn).then(function () {}, function (x) { errBox.textContent = x.message; errBox.hidden = false; })
          .then(function () { btn.disabled = false; btn.textContent = old; });
      };
    }

    function paint() {
      U.clear(card);
      card.appendChild(h("div", { class: "logo", text: "H" }));
      card.appendChild(h("div", { class: "eyebrow", style: "margin-top:16px", text: "Heika Tools" }));
      card.appendChild(h("h1", { class: "auth-h", text: opt.ownerOnly ? "Developer" : "Selamat datang" }));
      if (opt.notice) card.appendChild(h("div", { class: "note", style: "margin-bottom:12px", text: opt.notice }));
      if (!opt.ownerOnly) {
        var tabs = h("div", { class: "tabs3" });
        [["login", "Masuk"], ["register", "Daftar"], ["beta", "Akun Beta"]].forEach(function (t) {
          tabs.appendChild(h("button", { type: "button", class: tab === t[0] ? "on" : "", text: t[1], onclick: function () { tab = t[0]; paint(); } }));
        });
        card.appendChild(tabs);
      }
      var err = h("div", { class: "err", hidden: true });
      var btn, form;
      if (tab === "login") {
        var who = h("input", { class: "in", autocomplete: "username", placeholder: "Username atau gmail", autocapitalize: "none" });
        var pw = h("input", { class: "in", type: "password", autocomplete: "current-password", placeholder: "Password" });
        btn = h("button", { class: "btn", type: "submit", text: "Masuk" });
        form = h("form", null, field("Username / Gmail", who), field("Password", pw), btn, err);
        form.addEventListener("submit", submitter(btn, err, function () {
          return API.post("/api/auth/login", { login: who.value, password: pw.value }).then(function (r) {
            if (opt.ownerOnly && r.user.role !== "owner") {
              return API.post("/api/auth/logout", {}, { token: r.token }).then(function () {}, function () {}).then(function () { throw new Error("Akun ini bukan Developer."); });
            }
            done(r);
          });
        }));
      } else if (tab === "register") {
        var u = h("input", { class: "in", autocomplete: "username", placeholder: "3-20 huruf/angka", maxlength: "20", autocapitalize: "none" });
        var p = h("input", { class: "in", type: "password", autocomplete: "new-password", placeholder: "Minimal 6 karakter" });
        var em = h("input", { class: "in", type: "email", autocomplete: "email", placeholder: "nama@gmail.com (opsional)" });
        btn = h("button", { class: "btn", type: "submit", text: "Buat akun" });
        form = h("form", null, field("Username", u), field("Password", p), field("Gmail (opsional)", em), btn, err);
        form.addEventListener("submit", submitter(btn, err, function () {
          return API.post("/api/auth/register", { username: u.value, password: p.value, email: em.value }).then(done);
        }));
      } else {
        var n = h("input", { class: "in", placeholder: "Nama kamu", maxlength: "20", autocapitalize: "none" });
        btn = h("button", { class: "btn", type: "submit", text: "Masuk sebagai beta" });
        form = h("form", null, field("Nama", n), h("p", { class: "hint", text: "Gmail dan password dibuat otomatis. Akun beta terhapus otomatis setelah 24 jam." }), btn, err);
        form.addEventListener("submit", submitter(btn, err, function () {
          return API.post("/api/auth/beta", { name: n.value }).then(function (r) { showCreds(r); });
        }));
      }
      card.appendChild(form);
    }

    function showCreds(r) {
      var finished = false;
      API.setToken(r.token);
      function row(label, value) {
        var inp = h("input", { class: "in", readonly: true, value: value, style: "margin:0" });
        var cp = h("button", { class: "icon-btn sq", "aria-label": "Salin", onclick: function () {
          if (navigator.clipboard) navigator.clipboard.writeText(value).then(function () { U.toast("Tersalin"); }, function () {});
          else { inp.select(); document.execCommand("copy"); U.toast("Tersalin"); }
        } }, icon("copy", 18));
        return [h("label", { class: "f", text: label }), h("div", { class: "linkbox" }, inp, cp)];
      }
      U.modal({ title: "Akun beta dibuat", body: h("div", null,
        h("p", { class: "desc", style: "margin:0 0 4px", text: "Simpan data ini kalau mau masuk lagi dari perangkat lain. Akun terhapus otomatis dalam 24 jam." }),
        row("Username", r.user.username), row("Gmail", r.user.email), row("Password", r.password)),
        actions: [{ label: "Lanjut", close: true }], onClose: function () { if (!finished) { finished = true; opt.onDone(r.user); } } });
    }
    paint();
  }
  window.HeikaAuth = { mount: mount };
})();
