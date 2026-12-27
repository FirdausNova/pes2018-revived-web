<div align="center">
  <img src="public/brand/r18-avatar.png" width="80" alt="">
  <h1>PES 2018 Revived Web</h1>
  <p>Situs pemain <a href="https://github.com/FirdausNova/pes2018-revived">PES 2018 Revived</a> untuk PC.<br>
  Unduh Revived Connect, pelajari delapan mode online, dan lihat catatan pertandinganmu.</p>
  <p>
    <a href="README.md"><strong>English</strong></a> &nbsp; · &nbsp;
    <a href="#jalankan-di-pc">Mulai</a> &nbsp; · &nbsp;
    <a href="#masuk-lewat-launcher">Login</a> &nbsp; · &nbsp;
    <a href="docs/DEPLOYMENT.md">Panduan server</a> &nbsp; · &nbsp;
    <a href="docs/API_CONTRACT.md">Kontrak API</a>
  </p>
  <img src="docs/assets/home-id.jpg" width="100%" alt="Beranda Revived dengan tombol unduh launcher dan status server di depan stadion malam">
</div>

## Mulai dari mana?

**Untuk pemain**, siapkan PES 2018 PC milikmu dengan Patch 1.05 dan Data Pack 4.00. Buka **Unduh**, ambil launcher Windows, lalu ikuti **Panduan**. Untuk melihat statistik, buka **Setelan → Profil** di Revived Connect.

**Untuk pengelola server**, situs ini punya tujuh halaman dalam dua bahasa. Astro, TypeScript, dan CSS menghasilkan file statis. Data pemain dan rilis berasal dari server Python. Panduan dan penjelasan mode tetap bisa dibaca saat server game mati.

## Jalankan di PC

Siapkan Node.js minimal 22.23.4 dan npm minimal 9.6.5. Jalankan dari folder repo web.

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 4321
```

Buka [Bahasa Indonesia](http://127.0.0.1:4321/id/) atau [English](http://127.0.0.1:4321/). Untuk login lokal, isi `portal` launcher dengan `http://127.0.0.1:4321`. Saat pengembangan, [proxy Astro](astro.config.mjs) meneruskan permintaan API situs ke `127.0.0.1:8080`.

| Halaman | Indonesia | Inggris | Isi |
| --- | --- | --- | --- |
| Beranda | `/id/` | `/` | Status server, jumlah pemain online, dan versi game |
| Launcher | `/id/launcher/` | `/launcher/` | Delapan tampilan Revived Connect beserta cara pakainya |
| Mode | `/id/modes/` | `/modes/` | Delapan mode dari Quick Match sampai Team Play 11v11 |
| Panduan | `/id/guide/` | `/guide/` | Instalasi, perbaikan patch, dan pemulihan koneksi |
| Unduh | `/id/download/` | `/download/` | Versi, ukuran, persyaratan, dan SHA-256 launcher |
| Changelog | `/id/changelog/` | `/changelog/` | Catatan rilis dan pengumuman |
| Akun Saya | `/id/account/` | `/account/` | Profil, hasil laga, ganti nama, dan keluar |

## Masuk lewat launcher

1. Revived Connect meminta kode sekali pakai ke `POST /auth/code`. Kode berlaku 60 detik.
2. Launcher membuka `/id/account/#code=…` atau `/account/#code=…`. Situs segera menghapus kode dari alamat browser lalu menukarnya melalui `POST /auth/exchange`.
3. Browser menyimpan token Bearer di `sessionStorage` tab tersebut selama maksimal satu jam. Token dipakai untuk profil, statistik, ganti nama, dan logout.

Jika tab akun sudah terbuka, kode baru tetap diproses. Saat sesi habis atau API mengembalikan `401`, buka lagi Profil dari launcher. Gangguan jaringan, `429`, atau server mati tidak menghapus sesi yang masih valid.

## Pasang di server

**[Buka panduan konfigurasi server →](docs/DEPLOYMENT.md)**

Panduan mencakup pengaturan web, server Python, dan launcher untuk satu PC, LAN privat, atau domain publik. Ada contoh konfigurasi Nginx, lokasi file rilis, dan cara menguji koneksi dari PC pemain.

```sh
npm run check
npm run build
npm run preview
```

Unggah isi `dist/` ke root situs. Alamat API dibaca dari [config.json](public/config.json) saat halaman dibuka. Kamu bisa mengubah file hasil deploy tanpa build ulang.

> [!IMPORTANT]
> Gunakan HTTPS di luar loopback. Simpan token admin hanya di server. Baca [batasan login publik](docs/DEPLOYMENT.md#batasan-login-publik) sebelum mengaktifkan akun di internet.

## Uji integrasi

Setelah build, jalankan `python -B tests/account.py` dengan Playwright Python, Microsoft Edge, dan dependensi pengujian server. [Tes akun](tests/account.py) memakai database sementara untuk memeriksa login, penggunaan ulang kode, pergantian akun dalam tab yang sama, sesi kedaluwarsa, dan logout.

Gunakan variabel `PES18_SERVER` jika lokasi repo server berbeda dari `../pes18_revived`. Gunakan `TEST_BROWSER` untuk memilih kanal browser lain.

---

[Kredit foto dan lisensi](public/photos.txt) · [Barlow](https://github.com/jpt/barlow) · Screenshot launcher dari Revived Connect 1.3.0

Proyek penggemar tidak resmi. Repo ini tidak menyertakan file game PES 2018.
