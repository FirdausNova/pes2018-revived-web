# Menjalankan PES 2018 Revived di server

[README Indonesia](../README.id.md) · [English overview](../README.md) · [Kontrak API](API_CONTRACT.md)

Tentukan dulu siapa yang akan mengakses situs. Jika hanya ingin menerbitkan panduan dan unduhan, cukup pasang web statis dan hubungkan ke API publik yang sudah tersedia. Untuk bermain online, pemain juga perlu jalur koneksi ke server game.

| Skenario | Alamat situs contoh | API yang dipakai browser | Login |
| --- | --- | --- | --- |
| [Satu PC](#satu-pc) | `http://127.0.0.1:4321` | `/api/web/v1` lewat Astro | `localhost_only` |
| [LAN privat](#lan-privat) | `https://pes.lan.example.org` | `/api/web/v1` lewat proxy HTTPS | `active_session_ip` khusus pemain tepercaya |
| [Web publik](#web-publik) | `https://play.example.org` | `/api/web/v1` lewat proxy HTTPS | `disabled` untuk penerbitan kode baru |

Domain dan IP di bawah hanya contoh. Ganti dengan alamat milikmu. **Gabungkan kunci yang dicontohkan ke file yang ada.** Pertahankan pengaturan lain, termasuk lobi, lokasi database, dan konfigurasi game.

## File yang perlu diubah

| Lokasi | Pengaturan | Kapan perubahan berlaku |
| --- | --- | --- |
| Web · [`public/config.json`](../public/config.json) | `apiBaseUrl` untuk browser | Saat halaman dimuat ulang. Sesudah deploy, edit `config.json` di root situs. |
| Web · [`astro.config.mjs`](../astro.config.mjs) | `vite.server.proxy` jika port atau host API lokal berbeda | Mulai ulang `npm run dev`. Proxy ini tidak ikut dalam hasil build statis. |
| Server Python · `config.json` | Objek `server` mengatur jaringan, origin, keamanan, dan kebijakan login | Mulai ulang server Python saat aman bagi pemain. |
| Launcher · `Revived.json` di sebelah `Revived.Connect.exe` | IP game, port, URL portal, API, dan katalog | Tutup dan buka kembali launcher pada setiap PC pemain. |
| Server Python · `<dlc_dir>/launcher_version.json` | Metadata rilis dan alamat unduhan | Periksa respons `GET /api/web/v1/launcher` setelah memperbarui rilis. |
| Server web · konfigurasi HTTPS | Root file statis, sertifikat, dan penerusan API | Uji konfigurasi lalu muat ulang proxy. |

**Jangan salin `config.json` server Python ke folder web.** Semua isi `public/` dan hasil build bisa dibaca pengunjung. Simpan database, token admin, kunci penandatanganan, dan cadangan di luar root situs.

## Satu PC

1. Di repo server Python, pastikan bagian `server` memuat pengaturan berikut. Contoh ini menggunakan port API pengembangan `8080`.

   ```json
   {
     "server": {
       "public_host": "127.0.0.1",
       "http_port": 8080,
       "web_auth_code_policy": "localhost_only",
       "web_cors_origins": ["http://127.0.0.1:4321", "http://localhost:4321"],
       "admin_localhost_only": true
     }
   }
   ```

2. Jalankan `python run_server.py` dari repo server. Untuk server yang sudah berjalan, cek port yang tampil saat startup. Argumen `--http-port` bisa mengganti nilai di file.
3. Di repo web, pertahankan `{ "apiBaseUrl": "/api/web/v1" }`. Jalankan `npm ci` lalu `npm run dev -- --host 127.0.0.1 --port 4321`.
4. Di `Revived.json`, cocokkan pengaturan ini dengan proses lokal. Jika URL lain seperti `news` dan `launcherVersion` sudah diisi, cocokkan juga dengan API tersebut.

   ```json
   {
     "server": "127.0.0.1",
     "httpPort": 8080,
     "portal": "http://127.0.0.1:4321",
     "webApi": "http://127.0.0.1:8080/api/web/v1"
   }
   ```

5. Buka [status melalui web](http://127.0.0.1:4321/api/web/v1/status) dan [Beranda](http://127.0.0.1:4321/id/). Uji login melalui **Setelan → Profil** di launcher. Akun dan pemain yang sesuai harus sudah ada di server.

Jika server Python sudah menggunakan port lain, sesuaikan target proxy Astro dan URL launcher dengan port itu. Jangan mengganti port game yang sudah berfungsi hanya untuk mengikuti contoh web.

## LAN privat

Misalnya, server game tersedia di `192.168.1.50`. Buat nama DNS internal untuk situs, arahkan ke proxy HTTPS, dan gunakan sertifikat yang dipercaya PC pemain. Alamat `127.0.0.1` pada PC pemain menunjuk ke PC pemain itu sendiri.

Contoh bagian server untuk jaringan tepercaya dengan proxy pada mesin yang sama dan backend HTTP di port 8080:

```json
{
  "server": {
    "bind_host": "192.168.1.50",
    "public_host": "192.168.1.50",
    "http_port": 8080,
    "gate_tcp_port": 10000,
    "stun_udp_port": 3478,
    "gamerelay_udp_port": 15000,
    "web_cors_origins": ["https://pes.lan.example.org"],
    "web_require_https": true,
    "trusted_proxies": ["192.168.1.50"],
    "web_auth_code_policy": "active_session_ip",
    "admin_localhost_only": true
  }
}
```

Pada contoh ini, arahkan upstream proxy ke `192.168.1.50:8080`. Sesuaikan `trusted_proxies` dengan **IP sumber proxy yang benar-benar dilihat Python**. Jangan mempercayai seluruh subnet pemain. Batasi akses jaringan ke port yang diperlukan dan pisahkan akses admin dari trafik pemain.

### Pengaturan launcher pemain

Contoh ini mengasumsikan gateway game sudah melayani HTTP di port 80 dan menyediakan `/health`. Portal HTTPS melayani API dan meneruskan katalog patch yang diterbitkan pengelola.

```json
{
  "server": "192.168.1.50",
  "gatePort": 10000,
  "httpPort": 80,
  "stunPort": 3478,
  "relayPort": 15000,
  "portal": "https://pes.lan.example.org",
  "webApi": "https://pes.lan.example.org/api/web/v1",
  "community": "https://pes.lan.example.org/api/web/v1",
  "news": "https://pes.lan.example.org/api/web/v1/changelog",
  "launcherVersion": "https://pes.lan.example.org/api/web/v1/launcher",
  "manifest": "https://pes.lan.example.org/dlc/patch_manifest.json"
}
```

- `server` menerima alamat IPv4. Isi `portal` dengan root situs tanpa `/id/account/` karena launcher menambahkan rute itu sendiri.
- `webApi` harus berupa URL lengkap. Jika API punya domain sendiri, perbarui juga `community`, `news`, dan `launcherVersion` yang sudah diisi secara eksplisit.
- Alamat `manifest` harus benar-benar menyajikan katalog. Contoh Nginx web di bawah hanya menangani web dan API. Sediakan katalog lewat host file tersendiri atau rute khusus.
- Main dari PC kedua dan cek **Koneksi** di launcher. Untuk login dengan `active_session_ip`, login di game lebih dahulu. Server harus melihat IP yang sama pada koneksi game dan permintaan kode.

### Port game dan web

| Port contoh | Fungsi |
| --- | --- |
| TCP 443 | Portal web dan API HTTPS |
| TCP 80 | HTTP yang diakses klien PES 2018 |
| TCP 10000 | Gate dan lobi |
| UDP 3478 | STUN |
| UDP 15000 | GameRelay untuk Co-op dan Team Play |
| TCP 8080 | Contoh upstream Python untuk proxy. Tidak perlu dipublikasikan ke internet. |

Jika Python mendengarkan di 8080, pastikan gateway game yang dipakai pemain meneruskan rute HTTP game dari port 80 ke Python. Alternatifnya, gunakan port 80 langsung sesuai [panduan game](https://github.com/FirdausNova/pes2018-revived/blob/main/GUIDE.md) dan ubah upstream API agar cocok. Jangan meneruskan seluruh port backend ke internet atau mengalihkan semua rute HTTP game ke HTTPS.

## Web publik

### Batasan login publik

Kontrak saat ini mendukung penerbitan kode di PC lokal atau jaringan privat tepercaya. `active_session_ip` mengandalkan alamat IP dan sesi game. Pemain di balik NAT dapat berbagi alamat yang sama. Verifikasi identitas untuk login terbuka di internet belum tersedia menurut [bagian 4 kontrak](API_CONTRACT.md).

**Untuk VPS publik, gunakan `web_auth_code_policy: "disabled"` sampai verifikasi identitas publik tersedia.** Status, unduhan, panduan, dan catatan rilis tetap dapat diakses. Tombol Profil tidak akan mendapatkan kode baru. Pengaturan ini berlaku untuk seluruh instance Python, termasuk klien lokal yang memakai instance tersebut.

### Build dan alamat API

Jalankan dari repo web menggunakan Node.js 22.23.4+ dan npm 9.6.5+.

```sh
npm ci
npm run check
npm run build
```

Unggah **isi** `dist/` ke root situs, misalnya `/srv/revived-web/`. Pertahankan struktur direktori termasuk `id/` dan `_astro/`. Tidak perlu menjalankan Node.js di hosting statis.

| Susunan hosting | Isi `config.json` web |
| --- | --- |
| Web dan API satu domain | `{ "apiBaseUrl": "/api/web/v1" }` |
| API di domain terpisah | `{ "apiBaseUrl": "https://api.example.org/api/web/v1" }` |

Ganti `public/config.json` sebelum build atau `config.json` di server setelah upload. Deploy berikutnya bisa menimpa konfigurasi manual. Pastikan file ini tidak tertahan di cache CDN.

### Konfigurasi Python untuk web publik

Contoh ini hanya menerbitkan web dan API lewat proxy pada mesin yang sama. `bind_host` loopback membuat layanan game Python juga terbatas ke mesin lokal. Jika game sudah diakses dari LAN, pertahankan antarmuka game yang sesuai dan sesuaikan upstream serta firewall secara terpisah.

```json
{
  "server": {
    "bind_host": "127.0.0.1",
    "http_port": 8080,
    "web_cors_origins": ["https://play.example.org"],
    "web_require_https": true,
    "trusted_proxies": ["127.0.0.1"],
    "web_auth_code_policy": "disabled",
    "admin_localhost_only": true
  }
}
```

Di `web_cors_origins`, gunakan origin **web** tanpa path atau garis miring penutup. Contohnya tetap `https://play.example.org` saat API dipindah ke `https://api.example.org`. Jangan gunakan wildcard. Tetapkan token admin melalui `PES18_ADMIN_TOKEN` di lingkungan proses Python.

### Contoh Nginx

Masukkan potongan ini ke dalam blok `server` HTTPS untuk `play.example.org` yang sudah memiliki sertifikat. Contoh mengasumsikan satu proxy langsung di depan Python. Jika ada CDN atau proxy tambahan, sesuaikan penanganan IP klien dengan topologi sebenarnya.

```nginx
root /srv/revived-web;
index index.html;

location = /config.json {
    add_header Cache-Control "no-store";
    try_files $uri =404;
}

location ^~ /api/web/v1/ {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header Forwarded "";
    proxy_set_header CF-Connecting-IP "";
    proxy_set_header True-Client-IP "";
    proxy_cache off;
}

location / {
    try_files $uri $uri/ =404;
}
```

Pertahankan `/api/web/v1/` saat meneruskan URL. Hanya rute API tersebut yang diarahkan ke Python. Jangan tambahkan proxy umum untuk `/admin` atau `/api/`. Jika API berada di domain terpisah, tempatkan blok API pada host API tersebut. Uji dengan `nginx -t` sebelum memuat ulang Nginx.

Referensi Nginx untuk [proxy_pass dan header](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_pass) serta [try_files](https://nginx.org/en/docs/http/ngx_http_core_module.html#try_files).

## Unduhan dan changelog

- Terbitkan installer pada URL HTTPS yang dapat diakses pemain. Python tidak melayani `/releases/`. Hindari alamat unduhan localhost di metadata yang dipublikasikan.
- Perbarui `<dlc_dir>/launcher_version.json` atau file yang ditunjuk `server.launcher_version_path`. Gunakan metadata rilis yang sah dari proses rilis launcher. Periksa `minimum_version`, `latest_version`, `download_url`, `size` dalam byte, `sha256`, dan `signature`.
- Pada Windows, gunakan `Get-FileHash .\Revived.Connect.exe -Algorithm SHA256` dan `(Get-Item .\Revived.Connect.exe).Length` untuk membandingkan file hasil unduhan dengan metadata.
- Untuk catatan tambahan, gunakan `<dlc_dir>/changelog.json`. API juga membaca informasi rilis launcher dan pengumuman aktif. Lihat [format respons](API_CONTRACT.md).

## Verifikasi dari PC pemain

Ganti domain contoh. Jika alamat API terpisah, arahkan tiga perintah terakhir ke domain API.

```sh
curl -fsS https://play.example.org/config.json
curl -fsS https://play.example.org/api/web/v1/status
curl -fsS https://play.example.org/api/web/v1/launcher
curl -fsS https://play.example.org/api/web/v1/changelog
```

| Gejala | Yang perlu diperiksa |
| --- | --- |
| Respons API berupa HTML atau `404` | Periksa prefix `/api/web/v1`, target proxy, dan port Python. |
| `403 ORIGIN_NOT_ALLOWED` | Cocokkan skema, host, dan port web. `localhost` berbeda dari `127.0.0.1`. Restart Python setelah mengubah konfigurasi. |
| `403 HTTPS_REQUIRED` | Periksa TLS, `X-Forwarded-Proto`, dan IP sumber proxy dalam `trusted_proxies`. |
| Profil terbuka tanpa sesi | Di LAN privat, periksa kebijakan kode, login game, dan kecocokan ID pemain di launcher dengan akun game. Jangan kirim kode atau token ke log. |
| `401` saat login | Buka lagi Profil lewat launcher. Kode hanya berlaku sekali selama 60 detik. |
| `429` atau `503` | Tunggu sebelum mencoba kembali. Periksa layanan Python dan metadata rilis jika hanya unduhan yang gagal. |
| Beranda tampil tetapi rute lain gagal saat refresh | Pastikan `/id/account/` dan `/guide/` memuat `index.html` masing-masing. Jangan arahkan semua URL ke Beranda. |

Terakhir, uji tombol unduh, ganti bahasa, dan buka rute langsung dari PC kedua. Pada instalasi lokal atau LAN privat, periksa juga **Setelan → Profil**, statistik, dan logout melalui launcher. Jangan gunakan tautan login asli sebagai contoh dokumentasi.
