# 🎤 LyricCam

<div align="center">
  <img src="docs/screenshot.png" alt="LyricCam — kamera + lirik karaoke real-time" width="700">
</div>

> **[🇮🇩 Bahasa Indonesia](#bahasa-indonesia)** | **[🇬🇧 English](#english)**

---

<a id="bahasa-indonesia"></a>
## 🇮🇩 Bahasa Indonesia

### Apaan nih LyricCam?

LyricCam itu web app buat karaoke sederhana: kamera lu nyala, terus lirik lagu yang lagi lu pilih bakal nampil dengan efek karaoke di atas video lu — real-time, langsung dari browser, tanpa install apapun. Hasilnya bisa langsung lu rekam, lu download, atau lu share.

Project ini gw buat sebagai **project belajar** — bukan produk. Jadi jangan heran kalau fiturnya masih basic, itu memang disengaja. Konsepnya "kamera nyala + motion graphic lirik + sync lagu", di-execute seminimal mungkin tapi tetap beneran jalan.

**Live demo:** https://lyricam.agenticindonesia.run.place

### Cara pakai (3 langkah, ga perlu ribet)

1. Buka demo-nya, klik **"Nyalakan kamera"** (butuh izin kamera di browser — wajib HTTPS)
2. Isi nama artis + judul lagu, misal `nosstress` + `pegang tanganku`, klik **"Cari lirik"**
3. Klik **Putar** — lirik bakal nyala karaoke-style di atas kamera lu. Mau lebih epic, ganti tema di bagian **Tampilan** (Subtitle / Lyrics wall)

Rekam hasilnya pakai tombol **Rekam**, stop buat selesai — video-nya bakal otomatis ke-download (WebM di Chrome/Firefox, MP4 di Safari). Tombol **Bagikan video** buat langsung share ke WA/IG/mobile share sheet.

### Deteksi lagu otomatis

LyricCam bisa baca lagu yang lagi diputar di Spotify desktop atau YouTube (Chrome/Edge), lalu lirik ngikutin pemutarnya.

1. Di PC lu, dobel-klik `bridge/start-bridge.cmd` (Windows only, pakai Windows PowerShell 5.1). Biarin jendelanya kebuka.
2. Buka LyricCam di `http://localhost:8770`. Helper cuma ngizinin origin itu dan demo live, jadi halaman lain ga bisa baca data-nya.
3. Putar lagu di Spotify atau YouTube. Judul dan artis dibaca dari media session Windows, lirik ke-load otomatis.
4. Kalau lirik telat atau kecepetan, pakai tombol **-0.5 dtk** / **+0.5 dtk** di bagian **Sumber lagu**.

Matiin "Deteksi otomatis" kalau mau nyari lirik manual (ada di "Cari lirik manual (opsional)").

### Pakai di Discord/Zoom (OBS Virtual Camera)

Biar lirik karaoke-nya bisa dipakai sebagai kamera di Discord atau Zoom:

1. Jalanin `bridge/start-bridge.cmd` dulu (biarin jendelanya kebuka).
2. Tutup OBS kalau lagi kebuka, terus buka lewat `bridge/start-obs.cmd`. File ini nambahin `--enable-media-stream` supaya Browser Source boleh pakai kamera.
3. Tambah Browser Source dengan URL `http://localhost:8770/?output`. Kalau format 16:9, isi lebar 1280 dan tinggi 720. Kalau 9:16, pakai 720 x 1280.
4. Pilih tema dan format di halaman biasa di Chrome. OBS ngikutin dalam sekitar 1 detik.
5. Di OBS klik "Start Virtual Camera", terus pilih "OBS Virtual Camera" di Discord/Zoom.

Catatan: kamera NVIDIA Broadcast otomatis dipilih kalau ada. Tab Chrome nggak wajib kebuka buat OBS, tapi ganti pengaturan tetap butuh halaman Chrome kebuka. Tambahin `?transparent` di URL kalau mau dipakai buat layering di atas sumber lain.

### Yang perlu lu tau jujur (belum ada / belum jalan)

- **Auto-detect lagu dari PC lu — ADA lewat helper lokal di Windows** (lihat "Deteksi lagu otomatis" di atas). Tanpa helper, cari lirik manual tetap jalan.
- **Audio lagu juga belum ke-rekam** dalam video hasil rekaman. Audio dari Spotify/YouTube itu ga bisa dicapture langsung oleh browser (DRM/CORS restrictions). Yang ke-rekam cuma visualnya.
- **Sync pakai timer manual kalau helper belum jalan.** Kalau helper jalan, lirik ngikutin posisi pemutar asli. Sisa telat atau cepat bisa lu koreksi pakai tombol Sinkron.

### Rencana kedepan (yang lagi gw isengin)

Ide utamanya: **tetep bisa auto-detect lagu di PC orang yang buka, walau app-nya di-deploy di VPS**. Ini beberapa pendekatan yang gw pikirin:

1. **Microphone listening (paling gampang, ga butuh install apapun)** — app minta izin mic, dengerin audio dari speaker PC lu, terus fingerprint lagunya pakai Audio Recognition API (semacam Shazam) via service gratis. Deployment tetap di VPS, tapi deteksinya jalan di sisi client browser. Kons: agak telat beberapa detik, dan akurasi turun kalau audio-nya cuma lewat headphone.
2. **Spotify Web API + OAuth (butuh akun Spotify + bikin client ID gratis)** — user login Spotify di browser, app polling "lagu apa yang lagi lu putar" tiap 1-2 detik. Deteksinya akurat, tapi cuma jalan kalau lagunya diputar via Spotify (bukan YouTube). Deployment tetep di VPS, OAuth-nya jalan dari browser client.
3. **Media Session API (gratis, native browser)** — kalau user buka YouTube/Spotify Web Player di tab browser, app bisa baca metadata lagu yang lagi diputar via `navigator.mediaSession`. Keterbatasan: cuma baca metadata dari tab yang lagi mainkan lagu, dan dukungan browser beda-beda (Chrome/Edge paling oke, Firefox kurang).
4. **Hybrid** — mic fingerprinting buat fallback + Media Session/Spotify API buat yang bisa. Ini target akhirnya.

### Tech stack (singkat aja)

- Vanilla JS + ES modules, tanpa framework, tanpa build step — tinggal serve `index.html` lewat HTTP server
- Kamera: `getUserMedia`, composite di `<canvas>` (layer bawah), motion graphic lirik di atasnya
- Lirik: [LRCLIB](https://lrclib.net) — gratis, no API key, time-synced LRC format (fallback ke lyrics.ovh kalau LRCLIB gagal)
- Motion graphic: 2 tema canvas — "Subtitle" (baris besar di bawah, karaoke fill warna mint progresif) dan "Lyrics wall" (beberapa baris sebagai background glow, kamera di depannya)
- Recording: `canvas.captureStream()` + `MediaRecorder` → WebM/MP4
- Share: Web Share API + fallback download otomatis
- Deploy: statis, diserve pakai Caddy di VPS (demo-nya live di [lyricam.agenticindonesia.run.place](https://lyricam.agenticindonesia.run.place))

### Struktur folder

```
lyriccam/
├── index.html              # UI utama
├── src/
│   ├── main.js             # wiring: kamera → canvas → karaoke → rekam/share
│   ├── camera/camera.js    # getUserMedia + render video ke canvas
│   ├── lyrics/
│   │   ├── lrclib.js       # client LRCLIB + cache + fallback lyrics.ovh
│   │   ├── lrcParser.js    # parse LRC → [{time, text}]
│   │   └── karaoke.js      # playback clock + pencarian baris aktif
│   ├── render/motion.js    # 2 tema motion graphic (subtitle / lyrics-wall)
│   ├── record/
│   │   ├── recorder.js     # captureStream + MediaRecorder → WebM/MP4
│   │   └── share.js        # Web Share API + fallback download
│   └── sources/            # modul sumber audio (belum ke-wire penuh ke UI)
│       ├── youtube.js      # wrapper YouTube IFrame API (hidden player)
│       ├── spotify.js      # Spotify Web API now-playing poller + OAuth PKCE
│       ├── manual.js       # input manual artis/judul/durasi
│       └── sourceManager.js# interface umum + offset calibration
└── test/                   # unit tests (node test/run_tests.mjs)
```

### Jalanin lokal

```bash
git clone git@github.com:mufqimuf/lyriccam.git
cd lyriccam
python3 -m http.server 8770
# buka http://localhost:8770
```

Unit test:
```bash
node test/run_tests.mjs                     # parser LRC + karaoke clock + live fetch LRCLIB
node --test src/sources/sources.test.mjs    # modul sources (mock-based)
```

### Legal note

Lirik itu copyrighted. LRCLIB itu database kontribusi user (unofficial). Buat personal/karaoke sendiri sih aman, tapi kalau mau komersial, cari lisensi lirik dulu (Musixmatch atau sejenisnya).

---

<a id="english"></a>
## 🇬🇧 English

### What is LyricCam?

LyricCam is a simple karaoke web app: your camera turns on, and lyrics from the song you pick show up as a karaoke overlay on top of your video feed — real-time, straight in the browser, nothing to install. You can record, download, or share the result right away.

I built this as a **learning project** — not a product. So don't expect polished features; that's intentional. The concept is "live camera + lyrics motion graphics + song sync," executed as simply as possible while actually working.

**Live demo:** https://lyricam.agenticindonesia.run.place

### How to use (3 steps, no hassle)

1. Open the demo, click **"Nyalakan kamera"** (needs camera permission — HTTPS required)
2. Type artist + song title, e.g. `nosstress` + `pegang tanganku`, click **"Cari lirik"**
3. Click **Putar** — lyrics light up karaoke-style over your camera. Want it fancier? Switch themes under **Tampilan** (Subtitle / Lyrics wall)

Record with **Rekam**, click stop when done — the video auto-downloads (WebM on Chrome/Firefox, MP4 on Safari). Use **Bagikan video** to share straight to WhatsApp/IG/mobile share sheet.

### Automatic song detection

LyricCam can read what's playing in Spotify desktop or YouTube (Chrome/Edge), and lyrics follow the player.

1. On your PC, double-click `bridge/start-bridge.cmd` (Windows only, needs Windows PowerShell 5.1). Leave the window open.
2. Open LyricCam at `http://localhost:8770`. The helper only allows that origin and the live demo to read its data.
3. Play a song in Spotify or YouTube. The title and artist come from the Windows media session, and lyrics load automatically.
4. If lyrics are late or early, use the **-0.5 s** / **+0.5 s** buttons under **Sumber lagu**.

Turn off "Deteksi otomatis" to search lyrics manually instead (under "Cari lirik manual (opsional)").

### Use in Discord/Zoom (OBS Virtual Camera)

To use the lyrics video as your camera in Discord or Zoom:

1. Run `bridge/start-bridge.cmd` first. Leave the window open.
2. Close OBS if it is open, then start it with `bridge/start-obs.cmd`. This file adds `--enable-media-stream` so the Browser Source may use the camera.
3. Add a Browser Source with the URL `http://localhost:8770/?output`. For 16:9, set width 1280 and height 720. For 9:16, use 720 x 1280.
4. Choose the theme and format in the normal page in Chrome. OBS follows within about 1 second.
5. In OBS click "Start Virtual Camera", then pick "OBS Virtual Camera" in Discord/Zoom.

Notes: the NVIDIA Broadcast camera is picked automatically when it exists. The Chrome tab does not need to stay open for OBS, but changing settings does need the Chrome page open. Add `?transparent` to the URL if you want to layer it over other sources.

### What you should know honestly (missing / not working yet)

- **Auto-detect song from your PC — ADDED, through a local helper on Windows** (see "Automatic song detection" above). Manual lookup still works without it.
- **Song audio is not recorded** in the output video. Audio from Spotify/YouTube can't be captured directly by the browser (DRM/CORS restrictions). Only the visuals get recorded.
- **Sync uses a manual timer when the helper is not running.** With the helper, lyrics follow the actual player. Fine-tune leftover lag or lead with the Sync buttons.

### Roadmap (what I'm tinkering with next)

The main idea: **auto-detect what's playing on the visitor's PC, even though the app is deployed on a VPS**. Approaches I'm considering:

1. **Microphone listening (easiest, no install needed)** — the app asks for mic permission, listens to your PC's speaker output, and fingerprints the song via an Audio Recognition API (Shazam-like) through a free service. Deployment stays on the VPS, but detection runs client-side in the browser. Cons: a few seconds of latency, and accuracy drops if audio only goes through headphones.
2. **Spotify Web API + OAuth (needs a Spotify account + free client ID)** — the user logs into Spotify in the browser, the app polls "what are you playing" every 1–2 seconds. Accurate, but only works for Spotify playback (not YouTube). Still deployed on the VPS; OAuth runs from the browser.
3. **Media Session API (free, native browser)** — if the user opens YouTube/Spotify Web Player in a browser tab, the app can read now-playing metadata via `navigator.mediaSession`. Limited: only reads metadata from the tab playing the song, and browser support varies (Chrome/Edge best, Firefox weaker).
4. **Hybrid** — mic fingerprinting as fallback + Media Session/Spotify API where available. That's the end goal.

### Tech stack (short version)

- Vanilla JS + ES modules, no framework, no build step — just serve `index.html` over HTTP
- Camera: `getUserMedia`, composited onto a `<canvas>` (bottom layer), lyrics motion graphics on top
- Lyrics: [LRCLIB](https://lrclib.net) — free, no API key, time-synced LRC format (falls back to lyrics.ovh)
- Motion graphics: 2 canvas themes — "Subtitle" (large bottom line, progressive mint karaoke fill) and "Lyrics wall" (multiple lines as glowing background, camera in front)
- Recording: `canvas.captureStream()` + `MediaRecorder` → WebM/MP4
- Sharing: Web Share API with automatic download fallback
- Deployment: static files served by Caddy on a VPS (live demo at [lyricam.agenticindonesia.run.place](https://lyricam.agenticindonesia.run.place))

### Folder structure

```
lyriccam/
├── index.html              # main UI
├── src/
│   ├── main.js             # wiring: camera → canvas → karaoke → record/share
│   ├── camera/camera.js    # getUserMedia + video-to-canvas rendering
│   ├── lyrics/
│   │   ├── lrclib.js       # LRCLIB client + cache + lyrics.ovh fallback
│   │   ├── lrcParser.js    # parse LRC → [{time, text}]
│   │   └── karaoke.js      # playback clock + active-line lookup
│   ├── render/motion.js    # 2 motion graphic themes (subtitle / lyrics-wall)
│   ├── record/
│   │   ├── recorder.js     # captureStream + MediaRecorder → WebM/MP4
│   │   └── share.js        # Web Share API + download fallback
│   └── sources/            # audio source modules (not fully wired to UI yet)
│       ├── youtube.js      # YouTube IFrame API wrapper (hidden player)
│       ├── spotify.js      # Spotify Web API now-playing poller + OAuth PKCE
│       ├── manual.js       # manual artist/title/duration input
│       └── sourceManager.js# common interface + offset calibration
└── test/                   # unit tests (node test/run_tests.mjs)
```

### Run locally

```bash
git clone git@github.com:mufqimuf/lyriccam.git
cd lyriccam
python3 -m http.server 8770
# open http://localhost:8770
```

Unit tests:
```bash
node test/run_tests.mjs                     # LRC parser + karaoke clock + live LRCLIB fetch
node --test src/sources/sources.test.mjs    # sources modules (mock-based)
```

### Legal note

Lyrics are copyrighted. LRCLIB is a user-contributed (unofficial) database. Fine for personal karaoke use, but if you go commercial, get a proper lyrics license first (Musixmatch or similar).

---

<div align="center">
  <sub>Built as a learning project · Vanilla JS · LRCLIB · no API keys · no build step</sub>
</div>
