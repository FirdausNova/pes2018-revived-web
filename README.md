# PES 2018 Revived Web

Portal statis Astro. Jalankan `npm ci`, lalu `npm run dev`. Untuk hosting, jalankan `npm run build` dan unggah isi `dist/`.

Home dan Download tersedia di `/`, `/download/`, `/id/` dan `/id/download/`.

Saat `npm run dev`, Astro meneruskan permintaan data Home, logo klub, dan metadata launcher ke server Python lokal di `127.0.0.1:8080`. Untuk hosting statis dengan konfigurasi default, atur reverse proxy hosting agar meneruskan `/api/web/v1/` ke server game.

Home mengambil enam respons JSON setiap 30 detik selama tab terlihat. Pergantian kategori pemain menggunakan data yang sudah dimuat. Logo klub mengikuti origin API.

Atur `apiBaseUrl` di `public/config.json` atau di `config.json` hasil deploy. Nilai default `/api/web/v1` memakai origin situs. Untuk server terpisah, isi URL lengkap hingga `/api/web/v1` dan izinkan origin situs pada konfigurasi CORS server. Browser mengambil konfigurasi saat membuka halaman. Kontrak ada di [docs/API_CONTRACT.md](docs/API_CONTRACT.md).

Fotografi stadion: [Siarhei Nester](https://www.pexels.com/photo/illuminated-soccer-stadium-at-night-28827841/) dan [Valeriy Pelts](https://www.pexels.com/photo/empty-football-stadium-interior-with-seating-29282860/).
