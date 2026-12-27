# PES 2018 Revived Web

Portal statis Astro. Jalankan `npm ci`, lalu `npm run dev`. Untuk hosting, jalankan `npm run build` dan unggah isi `dist/`.

Rute Inggris tersedia di `/`, `/launcher/`, `/modes/`, `/guide/`, `/download/`, `/changelog/`, dan `/account/`. Tambahkan awalan `/id` untuk bahasa Indonesia.

Saat `npm run dev`, Astro meneruskan permintaan status, metadata launcher, changelog, dan akun pemain ke server Python lokal di `127.0.0.1:8080`. Untuk hosting statis dengan konfigurasi default, atur reverse proxy hosting agar meneruskan `/api/web/v1/` ke server game.

Home mengambil metadata launcher saat halaman dibuka dan memperbarui status server setiap 30 detik selama tab terlihat.

Atur `apiBaseUrl` di `public/config.json` atau di `config.json` hasil deploy. Nilai default `/api/web/v1` memakai origin situs. Untuk server terpisah, isi URL lengkap hingga `/api/web/v1` dan izinkan origin situs pada konfigurasi CORS server. Browser mengambil konfigurasi saat membuka halaman. Kontrak ada di [docs/API_CONTRACT.md](docs/API_CONTRACT.md).

Fotografi stadion: [Siarhei Nester](https://www.pexels.com/photo/illuminated-soccer-stadium-at-night-28827841/) dan [Valeriy Pelts](https://www.pexels.com/photo/empty-football-stadium-interior-with-seating-29282860/).

URL installer berasal dari `release.download_url` di API. Gunakan URL rilis yang dapat dijangkau pemain. Server game tidak melayani rute `/releases/`.

Kredit foto musim 2017/18 ada di [public/photos.txt](public/photos.txt). Screenshot diambil dari antarmuka WebView Revived Connect 1.3.0 dalam dua bahasa. Data pada gambar bersifat statis.

## My Account

Launcher meminta kode sekali pakai ke `POST /auth/code`, lalu membuka `/account#code=…` atau `/id/account#code=…` sesuai bahasa. Situs menghapus fragmen dan menukar kode melalui `POST /auth/exchange`. Token hanya disimpan di `sessionStorage` pada tab tersebut. Jangan arahkan tombol Profil ke halaman tanpa kode untuk memulai sesi baru.

Gunakan HTTPS di luar loopback dan daftarkan origin web yang digunakan pada `server.web_cors_origins`, termasuk skema dan port. Misalnya, `http://localhost:4321` dan `http://127.0.0.1:4321` adalah dua origin berbeda. Ikuti kebijakan penerbitan kode di [bagian 4 kontrak API](docs/API_CONTRACT.md) sebelum membuka akses publik.

### Uji integrasi opsional

Jalankan `npm run build` lalu `python -B tests/account.py`. Pengujian memerlukan Playwright Python, Edge, dan dependensi pengujian server. Default kode server berada di `../pes18_revived`. Variabel lingkungan `PES18_SERVER` dan `TEST_BROWSER` dapat mengganti direktori server dan kanal browser. Uji memakai database temporer dari server, meminta kode seperti launcher, lalu memeriksa profil, hasil laga, ganti nama, pergantian bahasa, logout, dan penolakan kode yang sudah dipakai.
