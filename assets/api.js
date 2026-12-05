/* Klien API Heika Tools (dipakai halaman pengunjung dan developer). */
(function () {
  var C = window.HEIKA_CONFIG;
  var BASE = String(C.API_BASE).replace(/\/+$/, "");
  var NEED_BYPASS = /loca\.lt/.test(BASE); // header khusus hanya untuk loca.lt (menghindari preflight CORS tambahan di domain sendiri)

  var TOKEN_KEY = "heika-token";
  function getToken() { try { return localStorage.getItem(TOKEN_KEY) || ""; } catch (e) { return ""; } }
  function setToken(t) { try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch (e) {} }
  function fail(message, status, body) {
    var e = new Error(message || "Permintaan gagal.");
    e.status = status; e.body = body; e.code = body && body.code;
    return e;
  }
  function emit(name, detail) { try { window.dispatchEvent(new CustomEvent(name, { detail: detail })); } catch (e) {} }
  // 401/403/503 dari server → beri tahu aplikasi (login ulang, akun diblokir, maintenance)
  function notify(e) {
    if (e.code === "auth") { setToken(""); emit("heika:auth"); }
    else if (e.code === "banned") emit("heika:banned", e.message);
    else if (e.code === "maintenance") emit("heika:maintenance");
    return e;
  }
  function headers(token, json) {
    var h = NEED_BYPASS ? { "bypass-tunnel-reminder": "true" } : {};
    if (json) h["content-type"] = "application/json";
    token = token === undefined ? getToken() : token;
    if (token) h.Authorization = "Bearer " + token;
    return h;
  }
  function request(path, opt) {
    opt = opt || {};
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, opt.timeout || 20000);
    var init = { method: opt.method || "GET", headers: headers(opt.token, opt.body !== undefined), signal: ctl.signal };
    if (opt.body !== undefined) init.body = JSON.stringify(opt.body);
    return fetch(BASE + path, init).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok || data.ok === false) throw notify(fail(data.error || ("Permintaan gagal (" + res.status + ")."), res.status, data));
        return data;
      });
    }, function (e) {
      if (e && e.status !== undefined) throw e;
      throw fail("Terjadi error. Coba lagi.", 0);
    }).finally(function () { clearTimeout(timer); });
  }
  var get = function (path, opt) { return request(path, opt); };
  var post = function (path, body, opt) { return request(path, Object.assign({ method: "POST", body: body || {} }, opt || {})); };

  // Upload multipart dengan progres (0-100) → JSON respons
  function upload(path, form, onProgress, token) {
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open("POST", BASE + path);
      if (NEED_BYPASS) xhr.setRequestHeader("bypass-tunnel-reminder", "true");
      token = token === undefined ? getToken() : token;
      if (token) xhr.setRequestHeader("Authorization", "Bearer " + token);
      xhr.timeout = 20 * 60 * 1000;
      xhr.upload.onprogress = function (e) { if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100)); };
      xhr.onload = function () {
        var data = {};
        try { data = JSON.parse(xhr.responseText); } catch (e) {}
        if (xhr.status >= 200 && xhr.status < 300 && data.ok !== false) resolve(data);
        else reject(notify(fail(data.error || ("Upload gagal (" + xhr.status + ")."), xhr.status, data)));
      };
      xhr.onerror = function () { reject(fail("Terjadi error saat mengunggah. Coba lagi.", 0)); };
      xhr.ontimeout = function () { reject(fail("Upload terlalu lama. Coba file yang lebih kecil.", 0)); };
      xhr.send(form);
    });
  }

  // Pantau job sampai selesai. onUpdate({status, progress, message, position})
  function waitJob(first, onUpdate) {
    var id = first.id, misses = 0;
    return new Promise(function (resolve, reject) {
      function tick(job) {
        if (onUpdate) onUpdate(job);
        if (job.status === "done") return resolve(job.result || {});
        if (job.status === "error") return reject(fail(job.error || "Proses gagal."));
        setTimeout(poll, job.status === "queued" ? 1200 : 700);
      }
      function poll() {
        get("/api/job/" + id, { timeout: 12000 }).then(function (job) { misses = 0; tick(job); }, function (e) {
          if (e.status === 404) return reject(fail("Proses tidak ditemukan atau sudah kedaluwarsa."));
          if (++misses >= 6) return reject(e);
          setTimeout(poll, 1500);
        });
      }
      tick(first);
    });
  }

  // Unduh hasil sebagai blob (link langsung ke tunnel akan tertahan halaman peringatan loca.lt)
  function blob(pathOrUrl) {
    var url = /^https?:/.test(pathOrUrl) ? pathOrUrl : BASE + pathOrUrl;
    return fetch(url, { headers: headers() }).then(function (res) {
      if (!res.ok) throw fail(res.status === 404 ? "Hasil sudah kedaluwarsa. Jalankan proses lagi." : "Gagal mengunduh hasil.", res.status);
      return res.blob();
    });
  }
  function saveBlob(b, name) {
    var a = document.createElement("a");
    var u = URL.createObjectURL(b);
    a.href = u; a.download = name || "heika-file";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 30000);
  }

  window.HeikaAPI = { BASE: BASE, getToken: getToken, setToken: setToken, get: get, post: post, upload: upload, waitJob: waitJob, blob: blob, saveBlob: saveBlob };
})();
