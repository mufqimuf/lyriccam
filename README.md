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

**Live demo:** https://lyricam.agenticindonesia.run.place (catatan: demo live belum diupdate ke versi di bawah, jalanin lokal buat nyobain semua fitur baru)

### Yang baru (Desember 2026)

- **7 tema lirik yang bisa diganti:** Kartu player (kayak "now playing" + cover album), Melayang 3D, Kartu kaca, Kata per kata, Neon glow, Subtitle, Lyrics wall. Gayanya ngikutin template lirik CapCut/TikTok.
- **Orang di depan lirik:** badan lu dipotong otomatis (MediaPipe selfie segmenter) terus ditaruh di depan tulisan, jadi efeknya kayak berdiri di depan kartu/lirik.
- **Cover album otomatis** dari iTunes Search API, dipakai buat kartu player dan background blur kalau kamera mati.
- **Deteksi lagu otomatis** dari Spotify desktop / YouTube lewat helper Windows. Lirik dicari sendiri dan jamnya ngikutin posisi pemutar. Cari lirik manual sekarang opsional.
- **Lagu dari Discord (beta, opsional):** judul dibaca dari pesan bot musik di Discord. Bisa dimatiin dan dinyalain, default mati. Masih beta: lagu dari share screen teman belum kebaca.
- **Perintah `lyricam`:** nyalain web + helper dari folder mana pun (Windows).
- **Pakai sebagai kamera di Discord/Zoom** lewat OBS Virtual Camera (halaman `?output`). Pengaturan di Chrome otomatis kesalin ke OBS, kamera NVIDIA Broadcast dipilih otomatis.
- **Format baru:** 9:16 TikTok, 16:9 Discord, 4:3.
- **UI dirombak:** panel kontrol baru, status jelas (loading / error / kosong), dukung reduced motion.
- **Bug yang dibenerin:** lirik dobel (DOM + canvas), loop kamera dobel, rekaman macet kalau gagal start, lirik polos nampilin baris terakhir, timestamp LRC 1 digit salah parse, ekstensi file share selalu `.webm`, glow chorus nyala di semua baris yang sama, Enter buat cari belum jalan.

### Cara pakai (3 langkah, ga perlu ribet)

1. Buka demo-nya, klik **"Nyalakan kamera"** (butuh izin kamera di browser — wajib HTTPS)
2. Isi nama artis + judul lagu, misal `nosstress` + `pegang tanganku`, klik **"Cari lirik"**
3. Klik **Putar** — lirik bakal nyala karaoke-style di atas kamera lu. Mau lebih epic, ganti tema di bagian **Tampilan** (7 pilihan)

Rekam hasilnya pakai tombol **Rekam**, stop buat selesai — video-nya bakal otomatis ke-download (WebM di Chrome/Firefox, MP4 di Safari). Tombol **Bagikan video** buat langsung share ke WA/IG/mobile share sheet.

### Deteksi lagu otomatis

LyricCam bisa baca lagu yang lagi diputar di Spotify desktop atau YouTube (Chrome/Edge), lalu lirik ngikutin pemutarnya.

1. Di PC lu, dobel-klik `bridge/start-bridge.cmd` (Windows only, pakai Windows PowerShell 5.1). Biarin jendelanya kebuka.
2. Buka LyricCam di `http://localhost:8770`. Helper cuma ngizinin origin itu dan demo live, jadi halaman lain ga bisa baca data-nya.
3. Putar lagu di Spotify atau YouTube. Judul dan artis dibaca dari media session Windows, lirik ke-load otomatis.
4. Kalau lirik telat atau kecepetan, pakai tombol **-0.5 dtk** / **+0.5 dtk** di bagian **Sumber lagu**.

Matiin "Deteksi otomatis" kalau mau nyari lirik manual (ada di "Cari lirik manual (opsional)").

### Lagu dari Discord (beta, opsional)

LyricCam juga bisa baca judul lagu dari pesan bot musik di Discord. Opsi ini mati secara default.

1. Nyalain dulu "Deteksi otomatis", lalu centang **Baca lagu dari Discord (beta, bot musik)** di bagian Sumber lagu.
2. Pastiin channel teks tempat bot musik nulis judul lagu sudah kebuka di jendela Discord. Jendelanya boleh ketutup aplikasi lain, tapi jangan diperkecil (minimize).
3. Lagu dari Spotify, YouTube, atau pemutar lain tetap diutamakan selama lagunya diputar. Lagu dari Discord dipakai kalau tidak ada yang diputar.
4. Yang dibaca cuma pesan yang ditandai APP/BOT. Tidak ada audio yang direkam, dan voice channel tidak disentuh. Yang keluar dari PC cuma judul dan artis, ke layanan lirik dan iTunes (buat cover).
5. Ini tidak bisa dipakai buat screen share atau mic teman, karena judul lagunya tidak ada sebagai teks.
6. Posisi lagu dihitung dari jam pesan bot. Jadi kalau lagu di-pause atau di-seek di Discord, LyricCam tidak tahu. Pakai tombol **-0.5 dtk** / **+0.5 dtk** buat nyesuaiin.

### Pakai di Discord/Zoom (OBS Virtual Camera)

Biar lirik karaoke-nya bisa dipakai sebagai kamera di Discord atau Zoom:

1. Jalanin `bridge/start-bridge.cmd` dulu (biarin jendelanya kebuka).
2. Tutup OBS kalau lagi kebuka, terus buka lewat `bridge/start-obs.cmd`. File ini nambahin `--enable-media-stream` supaya Browser Source boleh pakai kamera.
3. Tambah Browser Source dengan URL `http://localhost:8770/?output`. Kalau format 16:9, isi lebar 1280 dan tinggi 720. Kalau 9:16, pakai 720 x 1280.
4. Pilih tema dan format di halaman biasa di Chrome. OBS ngikutin dalam sekitar 1 detik.
5. Di OBS klik "Start Virtual Camera", terus pilih "OBS Virtual Camera" di Discord/Zoom.

Catatan: kamera NVIDIA Broadcast otomatis dipilih kalau ada. Bagian **Output OBS** di panel Chrome nunjukin status kamera di OBS (misalnya "ditolak" kalau OBS belum dibuka pakai `start-obs.cmd`). Tab Chrome nggak wajib kebuka buat OBS, tapi ganti pengaturan tetap butuh halaman Chrome kebuka. Tambahin `?transparent` di URL kalau mau dipakai buat layering di atas sumber lain.

Kalau di preview Discord lirik lu kelihatan kebalik, itu normal: Discord nge-mirror preview kamera lu sendiri, orang lain tetap lihat tulisan normal. Di Zoom bisa dimatiin lewat Settings, Video, "Mirror my video".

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
- Motion graphic: 7 tema canvas 2D (`src/render/themes/`), tiap tema punya layer belakang dan depan, orangnya digambar di tengah
- Segmentasi orang: MediaPipe tasks-vision (di-load lazy dari CDN, cuma kalau "Orang di depan lirik" nyala)
- Cover album: iTunes Search API
- Deteksi lagu: helper PowerShell (`bridge/`) baca Windows media session (SMTC), diserve di `localhost:8771`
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
│   │   └── ...             # youtube/spotify/manual (eksperimen lama)
│   └── sync/remote.js      # sinkron pengaturan Chrome ke output OBS
├── bin/lyricam.ps1         # perintah `lyricam` (start/stop/restart/status)
├── bridge/
│   ├── start-bridge.cmd    # jalanin helper deteksi lagu (Windows)
│   ├── lyricam-bridge.ps1  # helper: /now-playing, /settings, /output-status
│   ├── discord-reader.ps1  # baca pesan bot musik Discord lewat UI Automation (tanpa audio)
│   └── start-obs.cmd       # buka OBS dengan izin kamera buat Browser Source
└── test/                   # unit tests (npm test)
```

### Jalanin lokal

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

**Manual / OS lain:**

```bash
git clone git@github.com:mufqimuf/lyriccam.git
cd lyriccam
python3 -m http.server 8770
# buka http://localhost:8770
```

Unit test:
```bash
npm test    # parser LRC + karaoke clock + live fetch LRCLIB + modul sources/bridge/sync
```

### Legal note

Lirik itu copyrighted. LRCLIB itu database kontribusi user (unofficial). Buat personal/karaoke sendiri sih aman, tapi kalau mau komersial, cari lisensi lirik dulu (Musixmatch atau sejenisnya).

---

<a id="english"></a>
## 🇬🇧 English

### What is LyricCam?

LyricCam is a simple karaoke web app: your camera turns on, and lyrics from the song you pick show up as a karaoke overlay on top of your video feed — real-time, straight in the browser, nothing to install. You can record, download, or share the result right away.

I built this as a **learning project** — not a product. So don't expect polished features; that's intentional. The concept is "live camera + lyrics motion graphics + song sync," executed as simply as possible while actually working.

**Live demo:** https://lyricam.agenticindonesia.run.place (note: the live demo is not updated to the version below yet, run it locally to try the new features)

### What's new (December 2026)

- **7 switchable lyric themes:** Player card ("now playing" with album cover), Floating 3D, Glass card, Word by word, Neon glow, Subtitle, Lyrics wall. Styled after CapCut/TikTok lyric templates.
- **Person in front of lyrics:** your body is cut out automatically (MediaPipe selfie segmenter) and drawn in front of the text.
- **Automatic album art** from the iTunes Search API, used for the player card and as a blurred background when the camera is off.
- **Automatic song detection** from Spotify desktop / YouTube through a Windows helper. Lyrics load by themselves and follow the player position. Manual search is now optional.
- **Songs from Discord (beta, optional):** titles are read from a music bot's messages in Discord. Can be switched on and off, default off. Still beta: songs from a friend's screen share are not detected yet.
- **The `lyricam` command:** start the web app + helper from any folder (Windows).
- **Use it as your camera in Discord/Zoom** through OBS Virtual Camera (the `?output` page). Settings from Chrome are copied to OBS, and the NVIDIA Broadcast camera is picked automatically.
- **New formats:** 9:16 TikTok, 16:9 Discord, 4:3.
- **Reworked UI:** new control panel, clear loading / error / empty states, reduced motion support.
- **Bug fixes:** doubled lyrics (DOM + canvas), doubled camera loop, recorder stuck after a failed start, plain lyrics showing the last line, 1-digit LRC fractions parsed wrong, share extension always `.webm`, chorus glow lighting every copy of a line, Enter-to-search not working.

### How to use (3 steps, no hassle)

1. Open the demo, click **"Nyalakan kamera"** (needs camera permission — HTTPS required)
2. Type artist + song title, e.g. `nosstress` + `pegang tanganku`, click **"Cari lirik"**
3. Click **Putar** — lyrics light up karaoke-style over your camera. Want it fancier? Switch themes under **Tampilan** (7 options)

Record with **Rekam**, click stop when done — the video auto-downloads (WebM on Chrome/Firefox, MP4 on Safari). Use **Bagikan video** to share straight to WhatsApp/IG/mobile share sheet.

### Automatic song detection

LyricCam can read what's playing in Spotify desktop or YouTube (Chrome/Edge), and lyrics follow the player.

1. On your PC, double-click `bridge/start-bridge.cmd` (Windows only, needs Windows PowerShell 5.1). Leave the window open.
2. Open LyricCam at `http://localhost:8770`. The helper only allows that origin and the live demo to read its data.
3. Play a song in Spotify or YouTube. The title and artist come from the Windows media session, and lyrics load automatically.
4. If lyrics are late or early, use the **-0.5 s** / **+0.5 s** buttons under **Sumber lagu**.

Turn off "Deteksi otomatis" to search lyrics manually instead (under "Cari lirik manual (opsional)").

### Songs from Discord (beta, optional)

LyricCam can also read song titles from a music bot's messages in Discord. This option is off by default.

1. Turn on "Deteksi otomatis" first, then tick **Baca lagu dari Discord (beta, bot musik)** under the Sumber lagu section.
2. Make sure the text channel where the music bot writes song titles is open in the Discord window. The window may be behind other apps, but do not minimize it.
3. Songs from Spotify, YouTube, or another player still win while they are playing. A Discord song is used only when nothing else is playing.
4. Only messages tagged APP/BOT are read. No audio is recorded, and voice channels are never touched. Only the title and artist leave your PC, sent to the lyric service and to iTunes (for the cover).
5. This does not work for a friend's screen share or mic, because the song title does not exist as text there.
6. The song position is estimated from the time of the bot's message. So if the song is paused or seeked in Discord, LyricCam does not see it. Use the **-0.5 s** / **+0.5 s** buttons to adjust.

### Use in Discord/Zoom (OBS Virtual Camera)

To use the lyrics video as your camera in Discord or Zoom:

1. Run `bridge/start-bridge.cmd` first. Leave the window open.
2. Close OBS if it is open, then start it with `bridge/start-obs.cmd`. This file adds `--enable-media-stream` so the Browser Source may use the camera.
3. Add a Browser Source with the URL `http://localhost:8770/?output`. For 16:9, set width 1280 and height 720. For 9:16, use 720 x 1280.
4. Choose the theme and format in the normal page in Chrome. OBS follows within about 1 second.
5. In OBS click "Start Virtual Camera", then pick "OBS Virtual Camera" in Discord/Zoom.

Notes: the NVIDIA Broadcast camera is picked automatically when it exists. The **Output OBS** block in the Chrome panel shows the camera status inside OBS (for example "ditolak" when OBS was not started with `start-obs.cmd`). The Chrome tab does not need to stay open for OBS, but changing settings does need the Chrome page open. Add `?transparent` to the URL if you want to layer it over other sources.

If your lyrics look mirrored in your own Discord preview, that is normal: Discord mirrors your self view only, others see the text correctly. In Zoom you can turn it off under Settings, Video, "Mirror my video".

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
- Motion graphics: 7 canvas 2D themes (`src/render/themes/`), each with a back and a front layer, the person is drawn in between
- Person segmentation: MediaPipe tasks-vision (lazy-loaded from a CDN, only when "Orang di depan lirik" is on)
- Album art: iTunes Search API
- Song detection: PowerShell helper (`bridge/`) reading the Windows media session (SMTC), served on `localhost:8771`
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
│   │   └── artwork.js      # album art from iTunes
│   ├── render/
│   │   ├── themes/         # 7 lyric themes (playerCard, float3d, glass, wordPop, neon, subtitle, wall)
│   │   ├── draw.js         # drawing helpers (text, cards, controls)
│   │   ├── segment.js      # person cutout (MediaPipe)
│   │   └── motion.js       # karaoke colour + reduced motion
│   ├── record/
│   │   ├── recorder.js     # captureStream + MediaRecorder → WebM/MP4
│   │   └── share.js        # Web Share API + download fallback
│   ├── sources/
│   │   ├── bridge.js       # reads now playing from the local helper
│   │   ├── cleanTrack.js   # cleans YouTube titles (Official Video, VEVO, feat.)
│   │   └── ...             # youtube/spotify/manual (older experiments)
│   └── sync/remote.js      # syncs Chrome settings to the OBS output
├── bin/lyricam.ps1         # the `lyricam` command (start/stop/restart/status)
├── bridge/
│   ├── start-bridge.cmd    # starts the song detection helper (Windows)
│   ├── lyricam-bridge.ps1  # helper: /now-playing, /settings, /output-status
│   ├── discord-reader.ps1  # reads the music bot's messages in Discord via UI Automation (no audio)
│   └── start-obs.cmd       # opens OBS with camera access for Browser Source
└── test/                   # unit tests (npm test)
```

### Run locally

**Windows (easiest, needs Python 3):** install the `lyricam` command once, then call it from any folder.

```powershell
git clone https://github.com/mufqimuf/lyriccam.git
powershell -ExecutionPolicy Bypass -File lyriccam\bin\lyricam.ps1 install
```

```powershell
lyricam           # start web + helper, then open the browser
lyricam stop      # stop both
lyricam restart   # use this after git pull
lyricam status    # see what is running
```

**Manual / other OS:**

```bash
git clone git@github.com:mufqimuf/lyriccam.git
cd lyriccam
python3 -m http.server 8770
# open http://localhost:8770
```

Unit tests:
```bash
npm test    # LRC parser + karaoke clock + live LRCLIB fetch + sources/bridge/sync modules
```

### Legal note

Lyrics are copyrighted. LRCLIB is a user-contributed (unofficial) database. Fine for personal karaoke use, but if you go commercial, get a proper lyrics license first (Musixmatch or similar).

---

<div align="center">
  <sub>Built as a learning project · Vanilla JS · LRCLIB · no API keys · no build step</sub>
</div>
