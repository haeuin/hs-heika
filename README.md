# Heika Tools — Dark Neo-Brutalism

Frontend statis untuk GitHub Pages (domain: haeuin.my.id, file `CNAME`). Backend: Heika-Bots di Pterodactyl lewat Cloudflare Tunnel (https://api.haeuin.my.id).

## Alamat
- Pengunjung: `https://haeuin.my.id`
- Developer: `https://haeuin.my.id/?devloper=heikaeunl` (tetap wajib login akun Developer)

## Struktur
- `index.html` — satu halaman untuk pengunjung dan developer (panel dev hanya dimuat bila ada `?devloper=heikaeunl`).
- `assets/config.js` — `API_BASE` (https://api.haeuin.my.id) dan `BOT_NUMBER`.
- `assets/api.js` klien API · `ui.js` helper, ikon SVG, nametag, dynamic island · `auth.js` login/daftar/beta
- `assets/app.js` aplikasi pengunjung · `tools-ui.js` semua halaman tools · `chat-ui.js` chat global · `dev.js` panel developer
- `assets/fonts/` OageYoung (judul & username), OafedoChill (teks & chat), KiwiSoda (nametag Developer), QA Reports (teks Heika Tools)

## Menu pengunjung
Home (pengunjung, total tools dipakai, grafik, info perangkat) · Tools · Chat · Profil. Login wajib; sesi tersimpan di browser.

## Deploy
Upload seluruh isi ZIP ke root repository GitHub Pages (termasuk `CNAME`) lalu commit. Hapus file lama (`devlop/`, `toolsdev/`, `assets/extra.js`).
