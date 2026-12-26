# PES 2018 Revived Web

Portal statis Astro. Jalankan `npm ci`, lalu `npm run dev`. Untuk hosting, jalankan `npm run build` dan unggah isi `dist/`.

Rute Inggris tersedia di `/`, `/launcher/`, `/modes/`, `/guide/`, `/download/`, dan `/changelog/`. Tambahkan awalan `/id` untuk bahasa Indonesia.

Saat `npm run dev`, Astro meneruskan permintaan status, metadata launcher, dan changelog ke server Python lokal di `127.0.0.1:8080`. Untuk hosting statis dengan konfigurasi default, atur reverse proxy hosting agar meneruskan `/api/web/v1/` ke server game.

Home mengambil metadata launcher saat halaman dibuka dan memperbarui status server setiap 30 detik selama tab terlihat.

Atur `apiBaseUrl` di `public/config.json` atau di `config.json` hasil deploy. Nilai default `/api/web/v1` memakai origin situs. Untuk server terpisah, isi URL lengkap hingga `/api/web/v1` dan izinkan origin situs pada konfigurasi CORS server. Browser mengambil konfigurasi saat membuka halaman. Kontrak ada di [docs/API_CONTRACT.md](docs/API_CONTRACT.md).

Fotografi stadion: [Siarhei Nester](https://www.pexels.com/photo/illuminated-soccer-stadium-at-night-28827841/) dan [Valeriy Pelts](https://www.pexels.com/photo/empty-football-stadium-interior-with-seating-29282860/).

URL installer berasal dari `release.download_url` di API. Gunakan URL rilis yang dapat dijangkau pemain. Server game tidak melayani rute `/releases/`.

Kredit foto musim 2017/18 ada di [public/photos.txt](public/photos.txt). Screenshot diambil dari antarmuka WebView Revived Connect 1.3.0 dalam dua bahasa. Data pada gambar bersifat statis.
