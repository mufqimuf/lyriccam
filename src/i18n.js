// Teks UI dua bahasa: id (Indonesia) dan en (English). Murni (tanpa DOM), jadi bisa dites di Node.
// Kunci datar, contoh: 'status.ready', 'btn.play'. {nama} di teks diganti dari vars.

// [id, en] per kunci. Teks id harus sama persis dengan teks UI lama.
const PAIRS = {
  // dokumen & markup
  'doc.title': ['LyricCam: kamera + lirik karaoke', 'LyricCam: camera + karaoke lyrics'],
  'lang.label': ['Bahasa', 'Language'],
  'aria.preview': ['Pratinjau kamera dengan lirik', 'Camera preview with lyrics'],
  'aria.settings': ['Pengaturan', 'Settings'],
  'aria.controls': ['Putar dan rekam', 'Play and record'],
  'aria.themes': ['Tema tampilan', 'Lyric theme'],
  'aria.format': ['Format video', 'Video format'],
  'aria.obsUrl': ['URL output OBS', 'OBS output URL'],
  'aria.resetColors': ['Kembalikan warna bawaan', 'Reset default colours'],
  'aria.resetPos': ['Kembalikan posisi awal', 'Reset default position'],
  'aria.seek': ['Posisi lagu', 'Song position'],
  'hint': ['Putar lagu di Spotify atau YouTube, atau cari lirik manual.', 'Play a song on Spotify or YouTube, or search for lyrics manually.'],
  'tab.song': ['Lagu', 'Song'],
  'tab.search': ['Cari', 'Search'],
  'tab.theme': ['Tema', 'Theme'],
  'tab.look': ['Tampilan', 'Look'],
  'tab.text': ['Tulisan', 'Text'],
  'tab.obs': ['OBS', 'OBS'],
  'auto.label': ['Deteksi otomatis', 'Auto detect'],
  'bridge.before': ['Jalankan helper di PC ini: dobel-klik ', 'Run the helper on this PC: double-click '],
  'bridge.after': [' di folder LyricCam, lalu putar lagu di Spotify atau YouTube.', ' in the LyricCam folder, then play a song on Spotify or YouTube.'],
  'discord.label': ['Baca lagu dari Discord (beta, bot musik)', 'Read songs from Discord (beta, music bot)'],
  'sync.title': ['Sinkron lirik', 'Lyric sync'],
  'sync.help': ['Tambah kalau lirik telat, kurangi kalau lirik kecepatan.', 'Increase if the lyrics are late, decrease if they are early.'],
  'offset.minus': ['-0.5 dtk', '-0.5 s'],
  'offset.plus': ['+0.5 dtk', '+0.5 s'],
  'unit.sec': ['dtk', 's'],
  'field.artist': ['Artis', 'Artist'],
  'field.title': ['Judul', 'Title'],
  'field.duration': ['Durasi, detik (opsional)', 'Duration, s (optional)'],
  'ph.artist': ['mis. Coldplay', 'e.g. Coldplay'],
  'ph.title': ['mis. Fix You', 'e.g. Fix You'],
  'ph.duration': ['mis. 295', 'e.g. 295'],
  'search.title': ['Cari lirik manual', 'Search manually'],
  'obs.title': ['Output OBS', 'OBS output'],
  'obs.help': ['Tempel URL ini di Browser Source OBS.', 'Paste this URL into an OBS Browser Source.'],
  'obs.none': ['Belum ada output OBS yang aktif.', 'No OBS output is active yet.'],
  'obs.active': ['Output OBS aktif. Kamera: {cam}. Tema: {theme}.', 'OBS output is on. Camera: {cam}. Theme: {theme}.'],
  'cam.on': ['aktif', 'on'],
  'cam.denied': ['ditolak, jalankan OBS lewat bridge/start-obs.cmd', 'denied, run OBS through bridge/start-obs.cmd'],
  'cam.error': ['gagal', 'failed'],
  'cam.off': ['mati', 'off'],
  'depth.label': ['Orang di depan lirik', 'Person in front of lyrics'],
  'depth.help': ['Butuh kamera atau video. Diproses di perangkat ini.', 'Needs a camera or video. Processed on this device.'],
  'colors.heading': ['Warna', 'Colours'],
  'btn.reset': ['Kembalikan', 'Reset'],
  'color.warn': ['Warna {list} susah dibaca di tema ini.', 'Hard to read in this theme: {list}.'],
  'pos.title': ['Posisi lirik', 'Lyric position'],
  'pos.x': ['Kiri / kanan', 'Left / right'],
  'pos.y': ['Atas / bawah', 'Up / down'],
  'avoid.label': ['Jangan tutupi wajah', 'Keep off my face'],
  'btn.copyUrl': ['Salin URL', 'Copy URL'],
  'btn.copied': ['Tersalin', 'Copied'],
  'btn.copyFail': ['Gagal menyalin', 'Copy failed'],
  'btn.play': ['Putar', 'Play'],
  'btn.pause': ['Jeda', 'Pause'],
  'btn.cameraOn': ['Nyalakan kamera', 'Turn on camera'],
  'btn.cameraOff': ['Matikan kamera', 'Turn off camera'],
  'btn.useFile': ['Pakai file', 'Use file'],
  'btn.removeFile': ['Lepas file', 'Remove file'],
  'btn.record': ['Rekam', 'Record'],
  'btn.stopRec': ['Stop rekam', 'Stop recording'],
  'btn.share': ['Bagikan', 'Share'],
  'btn.search': ['Cari lirik', 'Find lyrics'],
  'btn.searching': ['Mencari...', 'Searching...'],
  'lock.follow': ['Mengikuti pemutar', 'Following the player'],

  // tema (label tema dan warna)
  'theme.player-card': ['Kartu player', 'Player card'],
  'theme.float-3d': ['Melayang 3D', 'Floating 3D'],
  'theme.glass': ['Kartu kaca', 'Glass card'],
  'theme.word-pop': ['Kata per kata', 'Word by word'],
  'theme.neon': ['Neon glow', 'Neon glow'],
  'theme.subtitle': ['Subtitle', 'Subtitle'],
  'theme.lyrics-wall': ['Lyrics wall', 'Lyrics wall'],
  'color.lyric': ['Lirik', 'Lyric'],
  'color.activeLine': ['Baris aktif', 'Active line'],
  'color.otherLines': ['Baris lain', 'Other lines'],
  'color.songTitle': ['Judul lagu', 'Song title'],
  'color.glow': ['Cahaya', 'Glow'],
  'color.sung': ['Sudah dinyanyikan', 'Already sung'],
  'color.pillTitle': ['Judul di label atas', 'Title on top label'],
  'color.pillArtist': ['Artis di label atas', 'Artist on top label'],
  'color.caption': ['Tulisan polaroid', 'Polaroid caption'],
  'color.time': ['Waktu', 'Time'],
  'track.none': ['Belum ada lagu', 'No song yet'],
  'thumb.l1': ['Malam ini', 'Tonight'],
  'thumb.l2': ['Nyanyi bareng', 'Sing along'],
  'thumb.l3': ['Sampai pagi', 'Until morning'],

  // hindari wajah
  'avoid.off': ['Lirik pindah sendiri kalau menutupi wajah. Gambar kamera tetap di perangkat ini.', 'Lyrics move on their own when they cover your face. The camera image stays on this device.'],
  'avoid.noSource': ['Posisi lirik diatur otomatis. Nyalakan kamera atau pakai video dulu.', 'Lyric position is set automatically. Turn on the camera or use a video first.'],
  'avoid.loading': ['Memuat pelacak wajah...', 'Loading face tracker...'],
  'avoid.error': ['Pelacak wajah tidak bisa dimuat. Lirik tetap di posisi biasa.', 'The face tracker could not load. Lyrics stay in their usual position.'],
  'avoid.ready': ['Posisi lirik diatur otomatis. Lirik tampil di depan orang supaya terbaca.', 'Lyric position is set automatically. Lyrics show in front of the person so they can be read.'],
  'avoid.wall': ['Tema Lyrics wall memenuhi layar, jadi liriknya tidak ikut menghindar.', 'Lyrics wall fills the screen, so its lyrics do not move out of the way.'],

  // deteksi otomatis & lagu
  'auto.searching': ['Mencari helper...', 'Looking for the helper...'],
  'auto.connected': ['Terhubung. Putar lagu di Spotify atau YouTube.', 'Connected. Play a song on Spotify or YouTube.'],
  'auto.helperDown': ['Helper belum jalan.', 'The helper is not running yet.'],
  'auto.idle': ['Terhubung, belum ada lagu yang diputar.', 'Connected, no song is playing yet.'],
  'auto.off': ['Deteksi otomatis mati. Pakai pencarian manual.', 'Auto detect is off. Use manual search.'],
  'auto.from': ['Dari {app}: {title} - {artist}', 'From {app}: {title} - {artist}'],
  'auto.fromTitle': ['Dari {app}: {title}', 'From {app}: {title}'],
  'meta.source': ['sumber', 'source'],
  'meta.estimate': ['estimasi', 'estimated'],
  'meta.instrumental': ['Instrumental', 'Instrumental'],
  'err.noLyrics': ['Lirik tidak ditemukan di semua sumber', 'No source has these lyrics'],
  'err.pickFile': ['Pilih file video atau foto.', 'Choose a video or photo file.'],

  // status Discord
  'discord.autoOff': ['Nyalakan Deteksi otomatis dulu.', 'Turn on Auto detect first.'],
  'discord.off': ['Mati. Kalau dinyalakan, LyricCam membaca pesan bot musik di jendela Discord. Suara tidak direkam. Share screen teman belum didukung.', 'Off. When on, LyricCam reads music bot messages in the Discord window. Voice is not recorded. Friends\' screen shares are not supported yet.'],
  'discord.helper': ['Helper belum jalan. Jalankan helper dulu, lalu coba lagi.', 'The helper is not running. Start the helper first, then try again.'],
  'discord.starting': ['Membaca Discord...', 'Reading Discord...'],
  'discord.no-app': ['Discord belum dibuka.', 'Discord is not open yet.'],
  'discord.minimized': ['Jendela Discord sedang diperkecil. Buka jendelanya, boleh di belakang aplikasi lain.', 'The Discord window is minimised. Restore it, it can be behind other apps.'],
  'discord.no-chat': ['Buka channel teks tempat bot musik menulis judul lagu.', 'Open the text channel where the music bot posts song titles.'],
  'discord.no-track': ['Channel terbaca, belum ada lagu dari bot musik.', 'Channel found, no song from the music bot yet.'],
  'discord.ok': ['Lagu dari bot musik terbaca.', 'Song found from the music bot.'],
  'discord.error': ['Discord tidak bisa dibaca.', 'Discord could not be read.'],
  'discord.missing': ['Helper versi lama. Jalankan ulang helper.', 'Old helper version. Restart the helper.'],

  // status utama
  'st.ready': ['Siap.', 'Ready.'],
  'st.loadingSeg': ['Memuat model pemisah orang...', 'Loading the person separation model...'],
  'st.segFail': ['Efek orang di depan tidak tersedia di browser ini.', 'The person-in-front effect is not available in this browser.'],
  'st.camRequest': ['Meminta izin kamera...', 'Asking for camera permission...'],
  'st.camOff': ['Kamera dimatikan. Lirik tetap tampil di canvas.', 'Camera turned off. Lyrics stay on the canvas.'],
  'st.camOnLyrics': ['Kamera aktif. Tekan Putar untuk mulai.', 'Camera on. Press Play to start.'],
  'st.camOnSearch': ['Kamera aktif. Cari lirik lalu tekan Putar.', 'Camera on. Find lyrics, then press Play.'],
  'st.camDenied': ['Kamera ditolak. Izinkan akses kamera di browser, atau lanjut tanpa kamera.', 'Camera denied. Allow camera access in the browser, or continue without a camera.'],
  'st.camFail': ['Kamera gagal: {msg}. Lanjut tanpa kamera.', 'Camera failed: {msg}. Continuing without a camera.'],
  'st.fileLoading': ['Memuat file...', 'Loading file...'],
  'st.fileOnLyrics': ['File aktif. Tekan Putar untuk mulai.', 'File ready. Press Play to start.'],
  'st.fileOnSearch': ['File aktif. Cari lirik lalu tekan Putar.', 'File ready. Find lyrics, then press Play.'],
  'st.fileFail': ['Gagal memuat file: {msg}', 'Could not load the file: {msg}'],
  'st.fileRemoved': ['File dilepas. Lirik tetap tampil di canvas.', 'File removed. Lyrics stay on the canvas.'],
  'st.searching': ['Mencari lirik...', 'Searching for lyrics...'],
  'st.syncedFound': ['Lirik synced ditemukan ({n} baris). Tekan Putar untuk mulai.', 'Synced lyrics found ({n} lines). Press Play to start.'],
  'st.plainManual': ['Lirik tanpa timestamp: waktu diperkirakan rata, geser slider untuk menyesuaikan.', 'Lyrics without timestamps: times are spread evenly, drag the slider to adjust.'],
  'st.plainAuto': ['Lirik tanpa timestamp: waktu diperkirakan rata.', 'Lyrics without timestamps: times are spread evenly.'],
  'st.followReady': ['Lirik siap, mengikuti pemutar.', 'Lyrics ready, following the player.'],
  'st.instrumental': ['Lagu instrumental, tidak ada lirik.', 'Instrumental song, no lyrics.'],
  'st.notFound': ['Lirik untuk lagu ini tidak ketemu. Coba cari manual.', 'No lyrics found for this song. Try searching manually.'],
  'st.manualFail': ['Lirik tidak ketemu. Cek ejaan artis dan judul. ({msg})', 'Lyrics not found. Check the artist and title spelling. ({msg})'],
  'st.noText': ['Tidak ada teks lirik.', 'There is no lyric text.'],
  'st.needArtist': ['Isi nama artis dulu.', 'Enter the artist name first.'],
  'st.needTitle': ['Isi judul lagu dulu.', 'Enter the song title first.'],
  'st.noRecFormat': ['Hentikan rekam dulu untuk mengganti format.', 'Stop recording first to change the format.'],
  'st.noRecSupport': ['Browser ini tidak mendukung rekam (butuh Chrome, Firefox, atau Safari modern).', 'This browser cannot record (needs a recent Chrome, Firefox, or Safari).'],
  'st.recFail': ['Gagal mulai rekam: {msg}', 'Could not start recording: {msg}'],
  'st.recording': ['Merekam. Tekan Stop rekam untuk selesai. Audio lagu tidak ikut terekam.', 'Recording. Press Stop recording to finish. Song audio is not recorded.'],
  'st.saving': ['Menyimpan video...', 'Saving video...'],
  'st.saved': ['Video tersimpan ({mb} MB).', 'Video saved ({mb} MB).'],
  'st.saveFail': ['Gagal menyimpan rekaman: {msg}', 'Could not save the recording: {msg}'],
  'st.shareFail': ['Gagal membagikan: {msg}', 'Could not share: {msg}'],
  'st.shareDownload': ['Perangkat ini tidak mendukung share, video sudah diunduh.', 'This device cannot share, so the video was downloaded instead.'],
};

const LANGS = ['id', 'en'];

export const DICT = { id: {}, en: {} };
for (const key of Object.keys(PAIRS)) {
  DICT.id[key] = PAIRS[key][0];
  DICT.en[key] = PAIRS[key][1];
}

let lang = 'id';
const listeners = new Set();

// Bahasa awal: pilihan tersimpan kalau valid, selain itu ikut bahasa browser (id* = Indonesia).
export function pickLang(saved, navLang) {
  if (LANGS.includes(saved)) return saved;
  return /^id/i.test(String(navLang || '')) ? 'id' : 'en';
}

export function getLang() {
  return lang;
}

// Nilai selain 'id' / 'en' diabaikan. Listener hanya dipanggil kalau bahasa benar-benar berubah.
export function setLang(next) {
  if (!LANGS.includes(next) || next === lang) return;
  lang = next;
  for (const fn of listeners) fn(lang);
}

export function onLang(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Teks untuk kunci di bahasa aktif. Kunci yang tidak ada dikembalikan apa adanya.
export function t(key, vars) {
  const table = DICT[lang];
  const s = Object.prototype.hasOwnProperty.call(table, key) ? table[key] : key;
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, name) => (
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : m
  ));
}
