/* Heika Tools — konfigurasi frontend.
   API_BASE = link API backend (Cloudflare Tunnel ke panel Pterodactyl). Bisa diganti tanpa deploy ulang lewat panel developer
   (Setting > Link API) atau dengan membuka halaman memakai ?api=https://link-api-baru
   BOT_NUMBER = nomor bot WhatsApp; tombol "Cek hasilnya" membuka chat ke nomor ini. */
(function () {
  var remote = "http://us4.nodaroo.fun:26889";
  var host = "";
  try { host = location.hostname; } catch (e) {}
  var local = host === "localhost" || host === "127.0.0.1";
  var override = "";
  try {
    var q = new URLSearchParams(location.search).get("api");
    if (q && /^https?:\/\/[^\s]+$/.test(q)) { localStorage.setItem("heika-api-base", q.replace(/\/+$/, "")); }
    override = localStorage.getItem("heika-api-base") || "";
  } catch (e) {}
  var defaults = {
    API_BASE: override || (local ? location.origin : remote),
    API_DEFAULT: local ? location.origin : remote,
    BOT_NUMBER: "12494025524",
    ADMIN_LOGIN: "haeuin",
    TELEGRAM: "t.me/heikaeunl"
  };
  window.HEIKA_CONFIG = Object.assign(defaults, window.HEIKA_CONFIG || {});
  try {
    var l = document.createElement("link");
    l.rel = "preconnect"; l.href = window.HEIKA_CONFIG.API_BASE; l.crossOrigin = "anonymous";
    document.head.appendChild(l);
  } catch (e) {}
})();
