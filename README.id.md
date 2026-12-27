# 🎤 LyricCam

[English](README.md) | **Bahasa Indonesia**

<div align="center">
  <img src="docs/screenshot.id.png" alt="LyricCam: pratinjau di kiri, pengaturan lagu, tema, tulisan, dan OBS di kanan" width="900">
</div>

## Apaan nih LyricCam?

LyricCam itu web app buat karaoke sederhana: kamera lu nyala, terus lirik lagu yang lagi lu pilih bakal nampil dengan efek karaoke di atas video lu — real-time, langsung dari browser, tanpa install apapun. Hasilnya bisa langsung lu rekam, lu download, atau lu share.

Project ini gw buat sebagai **project belajar** — bukan produk. Jadi jangan heran kalau fiturnya masih basic, itu memang disengaja. Konsepnya "kamera nyala + motion graphic lirik + sync lagu", di-execute seminimal mungkin tapi tetap beneran jalan.

**Live demo:** https://lyricam.agenticindonesia.run.place (catatan: demo live belum diupdate ke versi di bawah, jalanin lokal buat nyobain semua fitur baru)

## Yang baru (Desember 2026)

- **UI bahasa Inggris dan Indonesia:** ganti lewat **ID / EN** di kanan atas. Pertama kali dibuka ngikutin bahasa browser, habis itu pilihan lu diinget.
- **Ikon** di tab dan tombol utama, dari [Git Aset](https://gitaset.co/icon-set/).
- **7 tema lirik yang bisa diganti:** Kartu player (kayak "now playing" + cover album), Melayang 3D, Kartu kaca, Kata per kata, Neon glow, Subtitle, Lyrics wall. Gayanya ngikutin template lirik CapCut/TikTok.
- **Orang di depan lirik:** badan lu dipotong otomatis (MediaPipe selfie segmenter) terus ditaruh di depan tulisan, jadi efeknya kayak berdiri di depan kartu/lirik.
- **Cover album otomatis** dari iTunes Search API, dipakai buat kartu player dan background blur kalau kamera mati.
- **Deteksi lagu otomatis** dari Spotify desktop / YouTube lewat helper Windows. Lirik dicari sendiri dan jamnya ngikutin posisi pemutar. Cari lirik manual sekarang opsional.
- **Lagu dari Discord (beta, opsional):** judul dibaca dari pesan bot musik di Discord. Bisa dimatiin dan dinyalain, default mati. Masih beta: lagu dari share screen teman belum kebaca.
- **Perintah `lyricam`:** nyalain web + helper dari folder mana pun (Windows).
- **Pakai sebagai kamera di Discord/Zoom** lewat OBS Virtual Camera (halaman `?output`). Pengaturan di Chrome otomatis kesalin ke OBS, kamera NVIDIA Broadcast dipilih otomatis.
- **Format baru:** 9:16 TikTok, 16:9 Discord, 4:3.
- **Semua dalam satu layar:** preview, pengaturan, dan tombol utama selalu kelihatan tanpa scroll, di layar penuh atau setengah layar browser. Tema dipilih dari contoh kecil. Di HP pengaturannya masih bisa scroll sedikit.
- **UI dirombak:** panel kontrol baru, status jelas (loading / error / kosong), dukung reduced motion.
- **Bug yang dibenerin:** lirik dobel (DOM + canvas), loop kamera dobel, rekaman macet kalau gagal start, lirik polos nampilin baris terakhir, timestamp LRC 1 digit salah parse, ekstensi file share selalu `.webm`, glow chorus nyala di semua baris yang sama, Enter buat cari belum jalan.

<div align="center">
  <img src="docs/themes.png" alt="7 tema lirik berjejer" width="100%">
  <br><sub>Dari kiri: Kartu player, Melayang 3D, Kartu kaca, Kata per kata, Neon glow, Subtitle, Lyrics wall</sub>
</div>

## Cara pakai (3 langkah, ga perlu ribet)

1. Buka demo-nya, klik **"Nyalakan kamera"** (butuh izin kamera di browser — wajib HTTPS)
2. Isi nama artis + judul lagu, misal `nosstress` + `pegang tanganku`, klik **"Cari lirik"**
3. Klik **Putar** — lirik bakal nyala karaoke-style di atas kamera lu. Mau lebih epic, ganti tema di bagian **Tema** (7 pilihan; di setengah layar yang tinggi, tab-nya namanya **Tampilan**)

Rekam hasilnya pakai tombol **Rekam**, stop buat selesai — video-nya bakal otomatis ke-download (WebM di Chrome/Firefox, MP4 di Safari). Tombol **Bagikan** (muncul setelah ada rekaman) buat langsung share ke WA/IG/mobile share sheet.

## Warna tulisan, posisi, dan jangan tutupi wajah

- **Warna per tema:** di bagian **Tulisan → Warna**, pilih warna buat tiap tulisan di tema yang lagi kepake. Tiap tema inget warnanya sendiri. **Kembalikan** ngereset tema yang lagi kepilih. Ada peringatan kalau warnanya susah dibaca di latar tema itu.
- **Geser lirik:** di bagian **Posisi lirik**, geser *Kiri / kanan* dan *Atas / bawah*. Tiap tema inget posisinya sendiri. **Kembalikan** ngereset posisinya.
- **"Jangan tutupi wajah" (tracking wajah):** default mati. Kalau dinyalain, lirik minggir sendiri kalau bakal nutupin wajah lu, dan slider **Posisi lirik** dikunci karena posisinya otomatis. Posisi yang lu simpan balik lagi pas fiturnya dimatiin.
  - Cuma nyari di mana wajah berada. Ga tau siapa orangnya.
  - Gambar kamera ga dikirim atau disimpan.
  - Pelacaknya (MediaPipe dari Google) jalan di browser lu dan filenya udah ikut di LyricCam, jadi ga butuh internet.
  - Selama nyala, lirik ditaruh di depan orang biar tetap kebaca. Tema Lyrics wall ga ikut geser.

## Deteksi lagu otomatis

LyricCam bisa baca lagu yang lagi diputar di Spotify desktop atau YouTube (Chrome/Edge), lalu lirik ngikutin pemutarnya.

1. Di PC lu, dobel-klik `bridge/start-bridge.cmd` (Windows only, pakai Windows PowerShell 5.1). Biarin jendelanya kebuka.
2. Buka LyricCam di `http://localhost:8770`. Helper cuma ngizinin origin itu dan demo live, jadi halaman lain ga bisa baca data-nya.
3. Putar lagu di Spotify atau YouTube. Judul dan artis dibaca dari media session Windows, lirik ke-load otomatis.
4. Kalau lirik telat atau kecepetan, pakai tombol **-0.5 dtk** / **+0.5 dtk** di bagian **Lagu**.

Matiin "Deteksi otomatis" kalau mau nyari lirik manual (ada di **Cari lirik manual**, atau tab **Cari** kalau jendelanya kecil).

## Lagu dari Discord (beta, opsional)

LyricCam juga bisa baca judul lagu dari pesan bot musik di Discord. Opsi ini mati secara default.

1. Nyalain dulu "Deteksi otomatis", lalu centang **Baca lagu dari Discord (beta, bot musik)** di bagian **Lagu**.
2. Pastiin channel teks tempat bot musik nulis judul lagu sudah kebuka di jendela Discord. Jendelanya boleh ketutup aplikasi lain, tapi jangan diperkecil (minimize).
3. Lagu dari Spotify, YouTube, atau pemutar lain tetap diutamakan selama lagunya diputar. Lagu dari Discord dipakai kalau tidak ada yang diputar.
4. Yang dibaca cuma pesan yang ditandai APP/BOT. Tidak ada audio yang direkam, dan voice channel tidak disentuh. Yang keluar dari PC cuma judul dan artis, ke layanan lirik dan iTunes (buat cover).
5. Ini tidak bisa dipakai buat screen share atau mic teman, karena judul lagunya tidak ada sebagai teks.
6. Posisi lagu dihitung dari jam pesan bot. Jadi kalau lagu di-pause atau di-seek di Discord, LyricCam tidak tahu. Pakai tombol **-0.5 dtk** / **+0.5 dtk** buat nyesuaiin.

## Pakai di Discord/Zoom (OBS Virtual Camera)

Biar lirik karaoke-nya bisa dipakai sebagai kamera di Discord atau Zoom:

1. Jalanin `bridge/start-bridge.cmd` dulu (biarin jendelanya kebuka).
2. Tutup OBS kalau lagi kebuka, terus buka lewat `bridge/start-obs.cmd`. File ini nambahin `--enable-media-stream` supaya Browser Source boleh pakai kamera.
3. Tambah Browser Source dengan URL `http://localhost:8770/?output`. Kalau format 16:9, isi lebar 1280 dan tinggi 720. Kalau 9:16, pakai 720 x 1280.
4. Pilih tema dan format di halaman biasa di Chrome. OBS ngikutin dalam sekitar 1 detik.
5. Di OBS klik "Start Virtual Camera", terus pilih "OBS Virtual Camera" di Discord/Zoom.

Catatan: kamera NVIDIA Broadcast otomatis dipilih kalau ada. Bagian **Output OBS** di panel Chrome nunjukin status kamera di OBS (misalnya "ditolak" kalau OBS belum dibuka pakai `start-obs.cmd`). Tab Chrome nggak wajib kebuka buat OBS, tapi ganti pengaturan tetap butuh halaman Chrome kebuka. Tambahin `?transparent` di URL kalau mau dipakai buat layering di atas sumber lain.

Kalau di preview Discord lirik lu kelihatan kebalik, itu normal: Discord nge-mirror preview kamera lu sendiri, orang lain tetap lihat tulisan normal. Di Zoom bisa dimatiin lewat Settings, Video, "Mirror my video".

## Yang perlu lu tau jujur (belum ada / belum jalan)

- **Auto-detect lagu dari PC lu — ADA lewat helper lokal di Windows** (lihat "Deteksi lagu otomatis" di atas). Tanpa helper, cari lirik manual tetap jalan.
- **Audio lagu juga belum ke-rekam** dalam video hasil rekaman. Audio dari Spotify/YouTube itu ga bisa dicapture langsung oleh browser (DRM/CORS restrictions). Yang ke-rekam cuma visualnya.
- **Sync pakai timer manual kalau helper belum jalan.** Kalau helper jalan, lirik ngikutin posisi pemutar asli. Sisa telat atau cepat bisa lu koreksi pakai tombol Sinkron.

## Rencana ke depan

Naik sedikit-sedikit dulu (0.0.1 per versi), baru ke 1.0.0 kalau semua fitur yang direncanain udah jadi.

| Versi | Fokus |
|---|---|
| v0.1.1 | Benerin bug dan kerapian repo |
| v0.1.2 | Tema dan kustomisasi |
| v0.1.3 | Tracking wajah, supaya lirik tidak menutupi wajah |
| v0.1.4 | Rekaman ada suaranya |
| v1.0.0 | Rilis stabil |

Lagu dari Discord tetap beta dan ditunda dulu.

Progresnya bisa dilihat di [milestones](https://github.com/mufqimuf/lyriccam/milestones) dan [issues](https://github.com/mufqimuf/lyriccam/issues). Mau ikut bantu? Baca [CONTRIBUTING.md](CONTRIBUTING.md).

## Tech stack (singkat aja)

- Vanilla JS + ES modules, tanpa framework, tanpa build step — tinggal serve `index.html` lewat HTTP server
- Kamera: `getUserMedia`, composite di `<canvas>` (layer bawah), motion graphic lirik di atasnya
- Lirik: [LRCLIB](https://lrclib.net) — gratis, no API key, time-synced LRC format (fallback ke lyrics.ovh kalau LRCLIB gagal)
- Motion graphic: 7 tema canvas 2D (`src/render/themes/`), tiap tema punya layer belakang dan depan, orangnya digambar di tengah
- Segmentasi orang: MediaPipe tasks-vision (filenya ada di `vendor/mediapipe`, dimuat cuma kalau "Orang di depan lirik" nyala)
- Cover album: iTunes Search API
- Deteksi lagu: helper PowerShell (`bridge/`) baca Windows media session (SMTC), diserve di `localhost:8771`
- Recording: `canvas.captureStream()` + `MediaRecorder` → WebM/MP4
- Share: Web Share API + fallback download otomatis
- Deploy: statis, diserve pakai Caddy di VPS (demo-nya live di [lyricam.agenticindonesia.run.place](https://lyricam.agenticindonesia.run.place))

## Struktur folder

```
lyriccam/
├── index.html              # UI utama
├── src/
│   ├── i18n.js             # teks UI bahasa Inggris dan Indonesia
│   ├── main.js             # wiring: kamera → canvas → karaoke → rekam/share
│   ├── camera/camera.js    # getUserMedia + render video ke canvas
│   ├── lyrics/
│   │   ├── lrclib.js       # client LRCLIB + cache + fallback lyrics.ovh
│   │   ├── lrcParser.js    # parse LRC → [{time, text}]
│   │   └── karaoke.js      # playback clock + pencarian baris aktif
│   │   └── artwork.js      # cover album dari iTunes
│   ├── render/
│   │   ├── themes/         # 7 tema lirik (playerCard, float3d, glass, wordPop, neon, subtitle, wall)
│   │   ├── draw.js         # helper gambar (teks, kartu, kontrol)
│   │   ├── segment.js      # potong orang (MediaPipe)
│   │   └── motion.js       # warna karaoke + reduced motion
│   ├── record/
│   │   ├── recorder.js     # captureStream + MediaRecorder → WebM/MP4
│   │   └── share.js        # Web Share API + fallback download
│   ├── sources/
│   │   ├── bridge.js       # baca lagu yang diputar dari helper lokal
│   │   ├── cleanTrack.js   # rapihin judul YouTube (Official Video, VEVO, feat.)
│   │   └── lyricSource.js  # event emitter kecil yang dipakai bridge.js
│   └── sync/remote.js      # sinkron pengaturan Chrome ke output OBS
├── assets/icons/           # ikon UI dari Git Aset (di luar Lisensi MIT)
├── vendor/mediapipe/       # tracking wajah dan pemisah orang, jalan lokal
├── bin/lyricam.ps1         # perintah `lyricam` (start/stop/restart/status)
├── bridge/
│   ├── start-bridge.cmd    # jalanin helper deteksi lagu (Windows)
│   ├── lyricam-bridge.ps1  # helper: /now-playing, /settings, /output-status
│   ├── discord-reader.ps1  # baca pesan bot musik Discord lewat UI Automation (tanpa audio)
│   └── start-obs.cmd       # buka OBS dengan izin kamera buat Browser Source
└── test/                   # unit tests (npm test)
```

## Jalanin lokal

**Windows (paling gampang, butuh Python 3):** pasang perintah `lyricam` sekali, habis itu bisa dipanggil dari folder mana pun.

```powershell
git clone https://github.com/mufqimuf/lyriccam.git
powershell -ExecutionPolicy Bypass -File lyriccam\bin\lyricam.ps1 install
```

```powershell
lyricam           # nyalain web + helper, terus buka browser
lyricam stop      # matiin
lyricam restart   # pakai ini habis git pull
lyricam status    # cek yang lagi jalan
```

`stop` dan `restart` cuma nyentuh LyricCam. Kalau port 8770 dipakai situs lain, situs itu dibiarin jalan dan lu dapet peringatan.

**Manual / OS lain:**

```bash
git clone git@github.com:mufqimuf/lyriccam.git
cd lyriccam
python3 -m http.server 8770
# buka http://localhost:8770
```

Unit test:
```bash
npm test             # offline: parser LRC, karaoke clock, tema, sources/bridge/sync, skrip PowerShell (Windows)
npm run test:live    # manggil LRCLIB asli, dilewati dengan peringatan kalau layanannya lagi mati
```

GitHub Actions jalanin dua-duanya di tiap pull request dan tiap push ke `main`.

## Legal note

Kodenya pakai [Lisensi MIT](LICENSE). Itu cuma buat kodenya, bukan liriknya. File MediaPipe di [`vendor/mediapipe`](vendor/mediapipe) punya Google, lisensinya Apache 2.0. Ikon di [`assets/icons`](assets/icons) dari [Git Aset](https://gitaset.co/licenses/) dan ga termasuk Lisensi MIT. Kalau mau dipakai di proyek lu sendiri, ambil lisensi Git Aset sendiri.

Lirik itu copyrighted. LRCLIB itu database kontribusi user (unofficial). Buat personal/karaoke sendiri sih aman, tapi kalau mau komersial, cari lisensi lirik dulu (Musixmatch atau sejenisnya).

---

<div align="center">
  <sub>Built as a learning project · Vanilla JS · LRCLIB · no API keys · no build step</sub>
</div>
