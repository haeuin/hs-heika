/* Heika Tools — halaman semua tools. Dipanggil dari app.js: HeikaToolUI.render(tool, view, ctx). */
(function () {
  "use strict";
  var API = window.HeikaAPI, U = window.HeikaUI, CFG = window.HEIKA_CONFIG;
  var h = U.h, add = U.add, clear = U.clear, icon = U.icon, fmtBytes = U.fmtBytes;
  var MB = 1048576;

  /* ── komponen bersama ── */
  function field(label, input) { return [h("label", { class: "f", text: label }), input]; }
  function filePicker(opt) {
    var input = h("input", { type: "file", accept: opt.accept });
    var nameEl = h("div", { class: "fn", text: opt.label }), sizeEl = h("div", { class: "fs", text: "" });
    var box = h("label", { class: "file" }, h("span", { class: "fi" }, icon(opt.icon || "file", 24)), h("div", null, nameEl, sizeEl), input);
    var api = { el: box, file: null };
    input.addEventListener("change", function () {
      api.file = input.files && input.files[0] || null;
      box.classList.toggle("has", !!api.file);
      nameEl.textContent = api.file ? api.file.name : opt.label;
      sizeEl.textContent = api.file ? fmtBytes(api.file.size) : "";
      if (opt.onChange) opt.onChange(api.file);
    });
    return api;
  }
  function segmented(options, onChange) {
    var value = options[0][0], wrap = h("div", { class: "seg" });
    options.forEach(function (o) {
      var b = h("button", { type: "button", class: o[0] === value ? "on" : "", text: o[1], onclick: function () {
        value = o[0]; Array.prototype.forEach.call(wrap.children, function (c) { c.classList.remove("on"); }); b.classList.add("on"); onChange(value);
      } });
      wrap.appendChild(b);
    });
    return { el: wrap, get: function () { return value; } };
  }
  function progressUi(steps) {
    var msg = h("span", { text: "" }), pct = h("span", { text: "" }), fill = h("i");
    var stepEls = (steps || []).map(function (s) { return h("div", { text: s.label }); });
    var list = steps ? h("div", { class: "steps" }, stepEls) : null;
    var spin = h("div", { class: "spin" });
    var el = h("div", { class: "prog", hidden: true }, h("div", { class: "pm" }, h("div", { class: "l" }, spin, msg), pct), h("div", { class: "bar" }, fill), list);
    return {
      el: el,
      set: function (p, m) {
        if (el.hidden) setTimeout(function () { try { el.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) {} }, 50);
        el.hidden = false; spin.style.display = p >= 100 ? "none" : "";
        fill.style.width = Math.max(2, Math.min(100, p)) + "%"; pct.textContent = Math.round(p) + "%"; if (m) msg.textContent = m;
        if (steps) {
          var idx = 0; steps.forEach(function (s, i) { if (p >= s.at) idx = i; });
          stepEls.forEach(function (e, i) { e.className = p >= 100 || i < idx ? "done" : i === idx ? "now" : ""; });
        }
      },
      hide: function () { el.hidden = true; }
    };
  }
  var WA_STEPS = [{ at: 0, label: "Mengunggah ke server" }, { at: 32, label: "Mengantre & bot memproses" }, { at: 89, label: "Bot mengirim ke WhatsApp kamu" }];
  var JOB_STEPS = [{ at: 0, label: "Mengirim permintaan" }, { at: 20, label: "Memproses" }, { at: 90, label: "Menyiapkan hasil" }];
  function resultBox() { return h("div", { class: "res", hidden: true }); }
  function copyText(text) {
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { U.toast("Tersalin"); }, function () { U.toast("Gagal menyalin", "err"); });
    else { var t = h("textarea", { style: "position:fixed;opacity:0" }); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); U.toast("Tersalin"); } catch (e) {} t.remove(); }
  }
  function readDuration(file) {
    return new Promise(function (resolve) {
      var v = document.createElement("video"), u = URL.createObjectURL(file), done = false;
      var fin = function (d) { if (done) return; done = true; URL.revokeObjectURL(u); resolve(d); };
      v.preload = "metadata"; v.muted = true;
      v.onloadedmetadata = function () { fin(isFinite(v.duration) ? v.duration : 0); };
      v.onerror = function () { fin(0); };
      setTimeout(function () { fin(0); }, 4000);
      v.src = u;
    });
  }
  function waInput() {
    var saved = ""; try { saved = localStorage.getItem("heika-wa") || ""; } catch (e) {}
    var i = h("input", { class: "in", type: "tel", inputmode: "numeric", placeholder: "628123456789", value: saved, autocomplete: "tel" });
    i.addEventListener("change", function () { try { localStorage.setItem("heika-wa", i.value); } catch (e) {} });
    return i;
  }
  function kvBox(obj) {
    var kv = h("div", { class: "kv" });
    Object.keys(obj || {}).forEach(function (k) { kv.appendChild(h("div", null, h("span", { text: k }), h("span", { text: String(obj[k]) }))); });
    return kv;
  }

  /* ── tombol aksi: error, jeda (cooldown) tools WhatsApp ── */
  function actionButton(label, run, ui, ctx, opt) {
    opt = opt || {};
    var labelOf = typeof label === "function" ? label : function () { return label; };
    var btn = h("button", { class: "btn", text: labelOf() });
    var errBox = h("div", { class: "err", hidden: true });
    var timer = null, busy = false;
    var coolOn = function () { return opt.cool ? (typeof opt.cool === "function" ? opt.cool() : true) : false; };
    var left = function () { return coolOn() ? ctx.cool.left(opt.toolId) : 0; };
    function paint() {
      if (busy) return;
      var l = left();
      btn.classList.toggle("cooling", l > 0);
      btn.textContent = l > 0 ? "Tunggu " + Math.ceil(l / 1000) + " detik" : labelOf();
    }
    paint();
    timer = setInterval(paint, 500);
    ctx.onLeave(function () { clearInterval(timer); });
    function coolPopup() {
      var l = Math.max(1, Math.ceil(left() / 1000));
      U.modal({ title: "Mohon tunggu", body: h("div", { class: "popup-c" }, h("div", { class: "state-ic sm" }, icon("clock", 28)), h("p", { class: "desc", style: "margin:0", text: "Mohon tunggu beberapa saat sampai fitur ini bisa digunakan kembali (sekitar " + l + " detik)." })) });
    }
    btn.addEventListener("click", function () {
      if (left() > 0) return coolPopup();
      errBox.hidden = true; ui.result.hidden = true;
      busy = true; btn.disabled = true; btn.classList.remove("cooling"); btn.textContent = "Memproses...";
      Promise.resolve().then(run).then(function (r) {
        if (r && r.cooldownUntil && opt.cool) ctx.cool.set(opt.toolId, r.cooldownUntil);
      }, function (e) {
        ui.progress.hide();
        if (e && e.code === "cooldown" && e.body && e.body.until) { ctx.cool.set(opt.toolId, e.body.until); coolPopup(); return; }
        errBox.textContent = e && e.message ? e.message : "Terjadi error."; errBox.hidden = false;
      }).then(function () { busy = false; btn.disabled = false; paint(); });
    });
    return { btn: btn, err: errBox };
  }
  function uploadJob(path, form, ui) {
    ui.progress.set(1, "Mengunggah...");
    return API.upload(path, form, function (p) { ui.progress.set(p * 0.3, "Mengunggah " + p + "%"); }).then(function (job) {
      ui.progress.set(32, "Menunggu giliran...");
      return API.waitJob(job, function (j) { ui.progress.set(32 + (j.progress || 0) * 0.68, j.message || "Memproses..."); });
    });
  }
  function postJob(path, body, ui) {
    ui.progress.set(5, "Mengirim permintaan...");
    return API.post(path, body, { timeout: 30000 }).then(function (job) {
      return API.waitJob(job, function (j) { ui.progress.set(Math.max(10, j.progress || 0), j.message || "Memproses..."); });
    });
  }
  function waDone(box, r, extra) {
    clear(box); box.hidden = false;
    box.appendChild(h("div", { class: "err ok", text: (r.message || "Berhasil dikirim.") + " Tujuan: " + (r.target || "") }));
    if (extra) box.appendChild(h("div", { class: "note", text: extra }));
    box.appendChild(h("a", { class: "btn green", href: r.waLink || ("https://wa.me/" + CFG.BOT_NUMBER), target: "_blank", rel: "noopener", text: "Cek hasilnya" }));
  }
  // tampilkan gambar hasil (diambil sebagai blob karena link langsung tertahan tunnel)
  function showImage(box, r, opt) {
    opt = opt || {};
    return API.blob(r.url).then(function (blob) {
      var u = URL.createObjectURL(blob);
      clear(box); box.hidden = false;
      if (opt.title) box.appendChild(h("div", { class: "err ok", text: opt.title }));
      box.appendChild(h("img", { class: "preview" + (opt.checker ? " checker" : ""), src: u, alt: "Hasil" }));
      box.appendChild(h("button", { class: "btn", onclick: function () { API.saveBlob(blob, r.name || "heika.png"); } }, icon("download", 18), " Unduh hasil"));
      return blob;
    });
  }
  function imagePicker(label, previewTarget) {
    var prev = h("img", { class: "preview", hidden: true, alt: "Pratinjau" });
    var p = filePicker({ accept: "image/*", icon: "image", label: label || "Pilih foto", onChange: function (f) { prev.hidden = !f; if (f) prev.src = URL.createObjectURL(f); } });
    p.preview = prev;
    return p;
  }

  /* ── 1. Stiker Audio ── */
  function stickerAudio(card, ctx) {
    var info = h("div", { class: "note", hidden: true });
    var picker = filePicker({ accept: "video/*", icon: "video", label: "Pilih video", onChange: function (f) {
      info.hidden = true;
      if (f && f.size > 50 * MB) { info.hidden = false; info.className = "err"; info.textContent = "Video terlalu besar (" + fmtBytes(f.size) + "). Maksimal 50 MB."; return; }
      if (f) readDuration(f).then(function (d) { if (d > 15.3) { info.hidden = false; info.className = "note"; info.textContent = "Video " + Math.round(d) + " detik akan dipotong jadi 15 detik."; } });
    } });
    var wa = waInput(), wm = h("input", { class: "in", value: "Heika", maxlength: "30" }), au = h("input", { class: "in", value: "Heika Tools", maxlength: "30" });
    var ui = { progress: progressUi(WA_STEPS), result: resultBox() };
    var act = actionButton("Buat stiker audio", function () {
      var f = picker.file;
      if (!f) throw new Error("Pilih video terlebih dahulu.");
      if (f.size > 50 * MB) throw new Error("Video maksimal 50 MB.");
      if (!wa.value.trim()) throw new Error("Isi nomor WhatsApp tujuan.");
      var fd = new FormData(); fd.append("video", f); fd.append("target", wa.value.trim()); fd.append("wm", wm.value); fd.append("author", au.value);
      return uploadJob("/api/stickeraudio", fd, ui).then(function (r) {
        ui.progress.set(100, "Selesai"); waDone(ui.result, r, r.trimmed ? "Video " + r.originalSeconds + " detik dipotong jadi " + r.seconds + " detik." : null); return r;
      });
    }, ui, ctx, { cool: true, toolId: "sticker-audio" });
    [field("Video", picker.el), info, field("Nomor WhatsApp", wa), h("div", { class: "grid2" }, h("div", null, field("Nama pack", wm)), h("div", null, field("Pembuat", au))), act.btn, act.err, ui.progress.el, ui.result].forEach(function (x) { add(card, x); });
  }

  /* ── 2. Brat Stiker (Gambar → web, Video → WhatsApp) ── */
  function brat(card, ctx) {
    var mode = "image";
    var seg = segmented([["image", "Gambar (di web)"], ["video", "Video (ke WhatsApp)"]], function (v) { mode = v; waWrap.hidden = v !== "video"; ta.maxLength = v === "video" ? 60 : 200; });
    var ta = h("textarea", { class: "in", rows: "3", maxlength: "200", placeholder: "Teks brat..." });
    var theme = h("select", { class: "in" }, [["white", "Putih"], ["black", "Hitam"], ["green", "Hijau"]].map(function (t) { return h("option", { value: t[0], text: t[1] }); }));
    var blur = h("select", { class: "in" }, [0, 1, 2, 3].map(function (n) { return h("option", { value: n, text: n === 0 ? "Tanpa blur" : "Blur " + n }); }));
    var wa = waInput(), waWrap = h("div", { hidden: true }, field("Nomor WhatsApp", wa));
    var ui = { progress: progressUi(JOB_STEPS), result: resultBox() };
    var act = actionButton(function () { return mode === "video" ? "Buat stiker brat video" : "Buat gambar brat"; }, function () {
      if (!ta.value.trim()) throw new Error("Tulis teks terlebih dahulu.");
      if (mode === "video" && !wa.value.trim()) throw new Error("Isi nomor WhatsApp tujuan.");
      var body = { text: ta.value.trim(), theme: theme.value, blur: Number(blur.value), mode: mode, target: wa.value.trim() };
      return postJob("/api/brat", body, ui).then(function (r) {
        ui.progress.set(100, "Selesai");
        if (mode === "video") { waDone(ui.result, r); return r; }
        return showImage(ui.result, r, { title: "Gambar brat siap." }).then(function () { return r; });
      });
    }, ui, ctx, { cool: function () { return mode === "video"; }, toolId: "brat" });
    [field("Kategori", seg.el), field("Teks", ta), h("div", { class: "grid2" }, h("div", null, field("Tema", theme)), h("div", null, field("Blur", blur))), waWrap, act.btn, act.err, ui.progress.el, ui.result].forEach(function (x) { add(card, x); });
  }

  /* ── 3. SW HD ── */
  function swhd(card, ctx) {
    var info = h("div", { class: "note", hidden: true }), tooLong = false;
    var picker = filePicker({ accept: "video/*,image/*", icon: "video", label: "Pilih video atau foto", onChange: function (f) {
      info.hidden = true; tooLong = false;
      if (!f) return;
      if (f.size > 80 * MB) { info.hidden = false; info.className = "err"; info.textContent = "File terlalu besar (" + fmtBytes(f.size) + "). Maksimal 80 MB."; return; }
      if (/^video\//.test(f.type)) readDuration(f).then(function (d) { if (d > 30.5) { tooLong = true; info.hidden = false; info.className = "err"; info.textContent = "Durasi " + Math.round(d) + " detik. Maksimal 30 detik."; } });
    } });
    var wa = waInput();
    var ui = { progress: progressUi(WA_STEPS), result: resultBox() };
    var act = actionButton("Proses SW HD", function () {
      var f = picker.file;
      if (!f) throw new Error("Pilih file terlebih dahulu.");
      if (f.size > 80 * MB) throw new Error("File maksimal 80 MB.");
      if (tooLong) throw new Error("Durasi video maksimal 30 detik.");
      if (!wa.value.trim()) throw new Error("Isi nomor WhatsApp tujuan.");
      var fd = new FormData(); fd.append("file", f); fd.append("target", wa.value.trim());
      return uploadJob("/api/swhd", fd, ui).then(function (r) { ui.progress.set(100, "Selesai"); waDone(ui.result, r); return r; });
    }, ui, ctx, { cool: true, toolId: "swhd" });
    [field("File", picker.el), info, field("Nomor WhatsApp", wa), act.btn, act.err, ui.progress.el, ui.result].forEach(function (x) { add(card, x); });
  }

  /* ── 4. AIO Downloader (+ MediaFire, Spotify) ── */
  function aio(card) {
    var url = h("input", { class: "in", type: "url", placeholder: "Tempel link TikTok / YouTube / MediaFire / Spotify ...", inputmode: "url" });
    var ui = { progress: progressUi(JOB_STEPS), result: resultBox() };
    var act = actionButton("Ambil media", function () {
      if (!url.value.trim()) throw new Error("Tempel link terlebih dahulu.");
      return postJob("/api/aio-downloader", { url: url.value.trim() }, ui).then(function (r) {
        ui.progress.hide(); clear(ui.result); ui.result.hidden = false;
        ui.result.appendChild(h("div", { class: "err ok", text: (r.title || "Media") + " siap diunduh." }));
        (r.rows || []).length && ui.result.appendChild(h("div", { style: "margin-top:10px" }, kvBox(Object.fromEntries(r.rows))));
        (r.files || []).forEach(function (f) {
          var b = h("button", { class: "btn sm", text: "Unduh" });
          b.addEventListener("click", function () {
            b.disabled = true; b.textContent = "Mengunduh...";
            API.blob(f.url).then(function (blob) { API.saveBlob(blob, f.name); }).then(function () {}, function (e) { U.toast(e.message, "err"); }).then(function () { b.disabled = false; b.textContent = "Unduh"; });
          });
          ui.result.appendChild(h("div", { class: "dl" }, h("div", null, f.name, h("small", { text: (f.type || "file") + " · " + fmtBytes(f.size) })), b));
        });
        (r.links || []).forEach(function (l) {
          ui.result.appendChild(h("div", { class: "dl" }, h("div", null, l.name, h("small", { text: "File besar" + (l.size ? " · " + l.size : "") + " · unduh langsung" })), h("a", { class: "btn sm", href: l.url, target: "_blank", rel: "noopener", text: "Buka" })));
        });
      });
    }, ui, { onLeave: function () {} });
    [field("Link media", url), act.btn, act.err, ui.progress.el, ui.result].forEach(function (x) { add(card, x); });
  }

  /* ── 5-7. Upscale, Remove Background, Meledak (foto → gambar) ── */
  function photoTool(opts) {
    return function (card, ctx) {
      var picker = imagePicker("Pilih foto");
      var ui = { progress: progressUi(JOB_STEPS), result: resultBox() };
      var act = actionButton(opts.label, function () {
        var f = picker.file;
        if (!f) throw new Error("Pilih foto terlebih dahulu.");
        if (f.size > 16 * MB) throw new Error("Foto maksimal 16 MB.");
        var fd = new FormData(); fd.append("file", f);
        return uploadJob(opts.path, fd, ui).then(function (r) {
          ui.progress.set(100, "Mengambil hasil...");
          var title = opts.info ? opts.info(r) : opts.done;
          return showImage(ui.result, r, { title: title, checker: opts.checker }).then(function () { ui.progress.hide(); });
        });
      }, ui, ctx);
      [field("Foto", picker.el), picker.preview, act.btn, act.err, ui.progress.el, ui.result].forEach(function (x) { add(card, x); });
    };
  }
  var upscale = photoTool({ path: "/api/upscale", label: "Jadikan HD", info: function (r) { return "Selesai: " + r.from.w + "×" + r.from.h + " → " + r.to.w + "×" + r.to.h; } });
  var removeBg = photoTool({ path: "/api/removebg", label: "Hapus background", done: "Background dihapus.", checker: true });
  var meledak = photoTool({ path: "/api/meledak", label: "Buat foto meledak", done: "Foto meledak siap." });

  /* ── 8-9. QC & IQC (teks → gambar) ── */
  function textMaker(path, label, ph) {
    return function (card, ctx) {
      var ta = h("textarea", { class: "in", rows: "4", maxlength: "400", placeholder: ph });
      var name = h("input", { class: "in", maxlength: "30", placeholder: "Nama pengirim (opsional)" });
      var cnt = h("span", { class: "cnt", text: "0/400" });
      ta.addEventListener("input", function () { cnt.textContent = ta.value.length + "/400"; });
      var ui = { progress: progressUi(JOB_STEPS), result: resultBox() };
      var act = actionButton(label, function () {
        if (!ta.value.trim()) throw new Error("Tulis teks terlebih dahulu.");
        return postJob(path, { text: ta.value.trim(), name: name.value.trim() }, ui).then(function (r) {
          return showImage(ui.result, r, { title: "Gambar siap." }).then(function () { ui.progress.hide(); });
        });
      }, ui, ctx);
      [field("Teks", ta), h("div", { class: "row", style: "margin-top:6px" }, cnt), field("Nama", name), act.btn, act.err, ui.progress.el, ui.result].forEach(function (x) { add(card, x); });
    };
  }
  var qc = textMaker("/api/qc", "Buat QC", "Tulis teks atau emoji...");
  var iqc = textMaker("/api/iqc", "Buat IQC", "Tulis pesan...");

  /* ── 10. Foto Live ── */
  function fotoLive(card, ctx) {
    var picker = filePicker({ accept: "video/*", icon: "video", label: "Pilih video" });
    var ui = { progress: progressUi(JOB_STEPS), result: resultBox() };
    var act = actionButton("Buat foto live", function () {
      var f = picker.file;
      if (!f) throw new Error("Pilih video terlebih dahulu.");
      if (f.size > 50 * MB) throw new Error("Video maksimal 50 MB.");
      var fd = new FormData(); fd.append("file", f);
      return uploadJob("/api/photolive", fd, ui).then(function (r) {
        ui.progress.set(100, "Mengambil hasil...");
        return Promise.all([API.blob(r.video.url), API.blob(r.cover.url)]).then(function (bl) {
          ui.progress.hide(); clear(ui.result); ui.result.hidden = false;
          ui.result.appendChild(h("div", { class: "err ok", text: "Klip " + r.seconds + " detik siap." }));
          ui.result.appendChild(h("video", { class: "preview", src: URL.createObjectURL(bl[0]), controls: true, playsinline: true, loop: true, poster: URL.createObjectURL(bl[1]) }));
          ui.result.appendChild(h("button", { class: "btn", onclick: function () { API.saveBlob(bl[0], r.video.name); } }, icon("download", 18), " Unduh video"));
          ui.result.appendChild(h("button", { class: "btn ghost", onclick: function () { API.saveBlob(bl[1], r.cover.name); } }, icon("image", 18), " Unduh sampul"));
        });
      });
    }, ui, ctx);
    [field("Video", picker.el), act.btn, act.err, ui.progress.el, ui.result].forEach(function (x) { add(card, x); });
  }

  /* ── 11-12. Foto/Video ke QRIS ── */
  var BG_PRESETS = ["#ffffff", "#fff7e0", "#e6f0ff", "#ffe3ec", "#e7ffe9", "#f1e6ff"];
  var FG_PRESETS = ["#000000", "#1b2a6b", "#6b1b3a", "#0b5d2a", "#7a2e00", "#4a1b8f"];
  function colorField(label, presets, def) {
    var input = h("input", { type: "color", class: "color-in", value: def });
    var row = h("div", { class: "swatches" });
    presets.forEach(function (c) { var b = h("button", { type: "button", class: "sw", "aria-label": c, onclick: function () { input.value = c; } }); b.style.background = c; row.appendChild(b); });
    return { el: h("div", null, h("label", { class: "f", text: label }), h("div", { class: "color-row" }, input, row)), get: function () { return input.value; } };
  }
  function qris(kind) {
    var isVid = kind === "video";
    return function (card, ctx) {
      var info = h("div", { class: "note", hidden: true }), tooLong = false;
      var picker = filePicker({ accept: isVid ? "video/*" : "image/*", icon: isVid ? "video" : "image", label: isVid ? "Pilih video" : "Pilih foto", onChange: function (f) {
        info.hidden = true; tooLong = false;
        if (!f) return;
        var max = isVid ? 80 * MB : 16 * MB;
        if (f.size > max) { info.hidden = false; info.className = "err"; info.textContent = "File terlalu besar (" + fmtBytes(f.size) + "). Maksimal " + (isVid ? "80" : "16") + " MB."; return; }
        if (isVid) readDuration(f).then(function (d) { if (d > 60.5) { tooLong = true; info.hidden = false; info.className = "err"; info.textContent = "Durasi " + Math.round(d) + " detik. Maksimal 1 menit."; } });
      } });
      var bg = colorField("Warna background", BG_PRESETS, "#ffffff"), fg = colorField("Warna QRIS", FG_PRESETS, "#000000");
      var ui = { progress: progressUi(JOB_STEPS), result: resultBox() };
      var act = actionButton(isVid ? "Buat QRIS video" : "Buat QRIS foto", function () {
        var f = picker.file;
        if (!f) throw new Error(isVid ? "Pilih video terlebih dahulu." : "Pilih foto terlebih dahulu.");
        if (f.size > (isVid ? 80 : 16) * MB) throw new Error("File terlalu besar.");
        if (tooLong) throw new Error("Durasi video maksimal 1 menit.");
        var fd = new FormData(); fd.append("file", f); fd.append("bg", bg.get()); fd.append("fg", fg.get());
        return uploadJob(isVid ? "/api/videoqris" : "/api/imgqris", fd, ui).then(function (r) {
          ui.progress.set(100, "Mengambil hasil...");
          return showImage(ui.result, r, { title: "QRIS siap. Scan untuk melihat " + (isVid ? "video." : "foto.") }).then(function () {
            ui.progress.hide();
            ui.result.appendChild(h("div", { class: "linkbox" }, h("input", { class: "in", readonly: true, value: r.link }), h("button", { class: "icon-btn sq", "aria-label": "Salin", onclick: function () { copyText(r.link); } }, icon("copy", 18))));
          });
        });
      }, ui, ctx);
      [field(isVid ? "Video" : "Foto", picker.el), info, h("div", { class: "grid2" }, bg.el, fg.el), act.btn, act.err, ui.progress.el, ui.result].forEach(function (x) { add(card, x); });
    };
  }

  /* ── 13. Cek ID ── */
  function cekId(card, ctx) {
    var type = "number";
    var seg = segmented([["number", "Nomor WhatsApp"], ["channel", "Link Channel"]], function (v) { type = v; q.placeholder = v === "number" ? "628123456789" : "https://whatsapp.com/channel/xxxx"; lab.textContent = v === "number" ? "Nomor WhatsApp" : "Link channel"; });
    var lab = h("label", { class: "f", text: "Nomor WhatsApp" });
    var q = h("input", { class: "in", placeholder: "628123456789", autocapitalize: "none", autocomplete: "off" });
    var ui = { progress: progressUi(null), result: resultBox() };
    var act = actionButton("Cek ID", function () {
      if (!q.value.trim()) throw new Error("Isi nomor atau link terlebih dahulu.");
      ui.progress.set(30, "Mengecek...");
      return API.post("/api/cekid", { type: type, value: q.value.trim() }, { timeout: 40000 }).then(function (r) {
        ui.progress.hide(); clear(ui.result); ui.result.hidden = false;
        if (r.avatar) ui.result.appendChild(h("img", { class: "avatar", src: r.avatar, alt: "", referrerpolicy: "no-referrer", onerror: function () { this.remove(); } }));
        ui.result.appendChild(h("h2", { style: "margin:0 0 10px;font-size:16px", text: r.title }));
        var kv = kvBox(r.data); ui.result.appendChild(kv);
        var idKey = r.data["ID Channel"] || r.data["ID (JID)"];
        if (idKey) ui.result.appendChild(h("button", { class: "btn ghost", onclick: function () { copyText(idKey); } }, icon("copy", 18), " Salin ID"));
      });
    }, ui, ctx);
    [field("Kategori", seg.el), lab, q, act.btn, act.err, ui.progress.el, ui.result].forEach(function (x) { add(card, x); });
  }

  /* ── 14. Stalker Sosmed ── */
  var PLATFORMS = [
    ["Free Fire", "ID Free Fire", "123456789"], ["Mobile Legends", "ID Mobile Legends", "12345678"], ["TikTok", "Username TikTok", "username"],
    ["Roblox", "Username Roblox", "username"], ["WhatsApp", "Nomor / link saluran / link grup", "628123456789"], ["Pinterest", "Username Pinterest", "username"]
  ];
  function stalker(card, ctx) {
    var sel = h("select", { class: "in" }, PLATFORMS.map(function (p) { return h("option", { value: p[0], text: p[0] }); }));
    var q = h("input", { class: "in", placeholder: PLATFORMS[0][2], autocapitalize: "none", autocomplete: "off" });
    var zone = h("input", { class: "in", placeholder: "Zone ID", inputmode: "numeric" });
    var zoneWrap = h("div", { hidden: true }, field("Zone ID", zone));
    var qLabel = h("label", { class: "f", text: PLATFORMS[0][1] });
    sel.addEventListener("change", function () {
      var p = PLATFORMS.filter(function (x) { return x[0] === sel.value; })[0];
      qLabel.textContent = p[1]; q.placeholder = p[2]; zoneWrap.hidden = sel.value !== "Mobile Legends";
    });
    var ui = { progress: progressUi(null), result: resultBox() };
    var act = actionButton("Cari", function () {
      if (!q.value.trim()) throw new Error("Isi ID atau username terlebih dahulu.");
      if (sel.value === "Mobile Legends" && !zone.value.trim()) throw new Error("Isi Zone ID.");
      ui.progress.set(30, "Mencari data...");
      return API.post("/api/stalker", { platform: sel.value, query: q.value.trim(), zone: zone.value.trim() }, { timeout: 40000 }).then(function (r) {
        ui.progress.hide(); clear(ui.result); ui.result.hidden = false;
        if (r.avatar) ui.result.appendChild(h("img", { class: "avatar", src: r.avatar, alt: "", referrerpolicy: "no-referrer", onerror: function () { this.remove(); } }));
        ui.result.appendChild(h("h2", { style: "margin:0 0 10px;font-size:16px", text: r.title || sel.value }));
        ui.result.appendChild(kvBox(r.data));
      });
    }, ui, ctx);
    [field("Platform", sel), qLabel, q, zoneWrap, act.btn, act.err, ui.progress.el, ui.result].forEach(function (x) { add(card, x); });
  }

  /* ── 15. Tourl ── */
  function tourl(card, ctx) {
    var picker = filePicker({ accept: "*/*", icon: "file", label: "Pilih file" });
    var ui = { progress: progressUi(JOB_STEPS), result: resultBox() };
    var act = actionButton("Buat link", function () {
      var f = picker.file;
      if (!f) throw new Error("Pilih file terlebih dahulu.");
      if (f.size > 50 * MB) throw new Error("File maksimal 50 MB.");
      var fd = new FormData(); fd.append("file", f);
      return uploadJob("/api/tourl", fd, ui).then(function (r) {
        ui.progress.hide(); clear(ui.result); ui.result.hidden = false;
        ui.result.appendChild(h("div", { class: "err ok", text: "Link siap dipakai." }));
        ui.result.appendChild(h("div", { class: "linkbox" }, h("input", { class: "in", readonly: true, value: r.url }), h("button", { class: "btn sm", onclick: function () { copyText(r.url); } }, "Salin")));
        ui.result.appendChild(h("a", { class: "btn ghost", href: r.url, target: "_blank", rel: "noopener", text: "Buka link" }));
        ui.result.appendChild(h("div", { style: "margin-top:12px" }, kvBox({ Server: r.host, Ukuran: fmtBytes(r.size), "Masa aktif": r.retention || "-" })));
      });
    }, ui, ctx);
    [field("File", picker.el), act.btn, act.err, ui.progress.el, ui.result].forEach(function (x) { add(card, x); });
  }

  /* ── 16-17. Reaction Channel & Vote Polling (premium) ── */
  var seg3 = (function () { try { var s = new Intl.Segmenter("en", { granularity: "grapheme" }); return function (t) { return Array.from(s.segment(t), function (x) { return x.segment; }); }; } catch (e) { return function (t) { return Array.from(t); }; } })();
  function channelTool(isVote) {
    return function (card, ctx) {
      var link = h("input", { class: "in", type: "url", placeholder: "https://whatsapp.com/channel/xxxx/123", inputmode: "url" });
      var count = h("input", { class: "in", type: "number", min: "1", max: isVote ? "50" : "100", inputmode: "numeric", placeholder: isVote ? "Maks 50" : "Maks 100" });
      var emoji = h("input", { class: "in", placeholder: "Contoh: 🔥❤️ (maks 3 emoji)", maxlength: "30" });
      var opt = h("input", { class: "in", type: "number", min: "1", max: "12", inputmode: "numeric", placeholder: "Contoh: 2" });
      var poolInfo = h("div", { class: "hint", text: "" });
      API.post("/api/tools/pool", {}).then(function (r) { poolInfo.textContent = "Akun bot tersedia: " + r.pool + ". Jumlah yang terkirim paling banyak sejumlah akun yang tersedia."; }, function () {});
      var ui = { progress: progressUi(JOB_STEPS), result: resultBox() };
      var act = actionButton(isVote ? "Kirim vote" : "Kirim reaction", function () {
        if (!/whatsapp\.com\/channel\/[\w-]+\/\d+/i.test(link.value)) throw new Error("Link postingan tidak valid. Contoh: https://whatsapp.com/channel/xxxx/123");
        var n = Number(count.value), max = isVote ? 50 : 100;
        if (!(n >= 1 && n <= max)) throw new Error("Jumlah harus 1-" + max + ".");
        var body = { link: link.value.trim(), count: n };
        if (isVote) { var o = Number(opt.value); if (!(o >= 1)) throw new Error("Isi urutan pilihan vote."); body.option = o; }
        else {
          var list = seg3(emoji.value.replace(/\s+/g, ""));
          if (!list.length) throw new Error("Isi emoji untuk reaction.");
          if (list.length > 3) throw new Error("Maksimal 3 emoji.");
          if (list.some(function (g) { return !/\p{Extended_Pictographic}|^[#*0-9]\uFE0F?\u20E3$|^\p{Regional_Indicator}{2}$/u.test(g); })) throw new Error("Hanya emoji yang diperbolehkan.");
          body.emojis = list.join("");
        }
        return postJob(isVote ? "/api/votepoll" : "/api/reaction", body, ui).then(function (r) {
          ui.progress.set(100, "Selesai"); clear(ui.result); ui.result.hidden = false;
          ui.result.appendChild(h("div", { class: "err ok", text: (isVote ? "Vote" : "Reaction") + " terkirim: " + r.delivered + " dari " + r.requested + "." }));
          if (r.delivered < r.requested) ui.result.appendChild(h("div", { class: "note", text: "Hanya " + r.available + " akun bot yang tersedia, jadi jumlah terkirim lebih sedikit dari permintaan." }));
          var rows = { Channel: r.channel, Postingan: r.post, Terkirim: r.delivered + "/" + r.requested };
          if (isVote) rows["Pilihan"] = r.option; else rows["Emoji"] = r.emojis.join(" ");
          ui.result.appendChild(h("div", { style: "margin-top:10px" }, kvBox(rows)));
          ui.result.appendChild(h("p", { class: "hint", text: "Link yang sama baru bisa diproses lagi setelah 30 menit." }));
        });
      }, ui, ctx);
      var fields = [field("Link postingan", link), h("div", { class: "grid2" }, h("div", null, field(isVote ? "Jumlah vote" : "Jumlah", count)), h("div", null, isVote ? field("Pilihan ke-", opt) : field("Emoji", emoji))), poolInfo, act.btn, act.err, ui.progress.el, ui.result];
      fields.forEach(function (x) { add(card, x); });
    };
  }

  var RENDER = {
    "sticker-audio": stickerAudio, brat: brat, swhd: swhd, "aio-downloader": aio, "wink-upscale": upscale, "remove-bg": removeBg, meledak: meledak,
    qc: qc, iqc: iqc, "foto-live": fotoLive, "img-qris": qris("image"), "video-qris": qris("video"), "cek-id": cekId, "stalker-sosmed": stalker, tourl: tourl,
    "react-channel": channelTool(false), "vote-poll": channelTool(true)
  };

  // ctx: { stats, onLeave(fn), cool:{left,set} }
  function render(tool, view, ctx) {
    var off = ctx.stats && ctx.stats.tools && ctx.stats.tools[tool.id] === false;
    clear(view);
    view.appendChild(h("a", { class: "back", href: "#/tools" }, icon("back", 18), "Tools"));
    var ib = h("div", { class: "ibox lg" }, icon(tool.id, 30));
    var isPrem = ctx.isPremium(tool.id);
    view.appendChild(h("div", { class: "card" },
      h("div", { class: "row", style: "justify-content:flex-start;gap:14px" }, ib, h("h2", { class: "tool-h", text: tool.name })),
      h("p", { class: "desc", text: tool.desc }),
      h("div", { class: "tags" }, tool.tags.map(function (x) { return h("span", { class: "tag" + (/WhatsApp/.test(x) ? " wa" : "") + (x === "Premium" ? " prem" : ""), text: x }); }))));
    if (off) { view.appendChild(h("div", { class: "err", text: "Tool ini sedang dimatikan oleh developer." })); return; }
    var card = h("div", { class: "card" });
    view.appendChild(card);
    void isPrem;
    RENDER[tool.id](card, ctx);
  }

  window.HeikaToolUI = { render: render };
})();
