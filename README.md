# 🎤 LyricCam

**English** | [Bahasa Indonesia](README.id.md)

<div align="center">
  <img src="docs/screenshot.png" alt="LyricCam with the preview on the left and the song, theme, text and OBS settings on the right" width="900">
</div>

## What is LyricCam?

LyricCam is a simple karaoke web app: your camera turns on, and lyrics from the song you pick show up as a karaoke overlay on top of your video feed — real-time, straight in the browser, nothing to install. You can record, download, or share the result right away.

I built this as a **learning project** — not a product. So don't expect polished features; that's intentional. The concept is "live camera + lyrics motion graphics + song sync," executed as simply as possible while actually working.

**Live demo:** https://lyricam.agenticindonesia.run.place (note: the live demo is not updated to the version below yet, run it locally to try the new features)

## What's new (December 2026)

- **English and Indonesian interface:** switch with **ID / EN** at the top right. The first time, LyricCam follows your browser language, then it remembers your choice.
- **Icons** on the tabs and main buttons, from [Git Aset](https://gitaset.co/icon-set/).
- **7 switchable lyric themes:** Player card ("now playing" with album cover), Floating 3D, Glass card, Word by word, Neon glow, Subtitle, Lyrics wall. Styled after CapCut/TikTok lyric templates.
- **Person in front of lyrics:** your body is cut out automatically (MediaPipe selfie segmenter) and drawn in front of the text.
- **Automatic album art** from the iTunes Search API, used for the player card and as a blurred background when the camera is off.
- **Automatic song detection** from Spotify desktop / YouTube through a Windows helper. Lyrics load by themselves and follow the player position. Manual search is now optional.
- **Songs from Discord (beta, optional):** titles are read from a music bot's messages in Discord. Can be switched on and off, default off. Still beta: songs from a friend's screen share are not detected yet.
- **The `lyricam` command:** start the web app + helper from any folder (Windows).
- **Use it as your camera in Discord/Zoom** through OBS Virtual Camera (the `?output` page). Settings from Chrome are copied to OBS, and the NVIDIA Broadcast camera is picked automatically.
- **New formats:** 9:16 TikTok, 16:9 Discord, 4:3.
- **Everything on one screen:** the preview, the settings, and the main buttons stay visible without scrolling, full screen or in half a browser window. Themes are picked from small previews. On phones the settings can still scroll a little.
- **Reworked UI:** clear loading / error / empty states, reduced motion support.
- **Bug fixes:** doubled lyrics (DOM + canvas), doubled camera loop, recorder stuck after a failed start, plain lyrics showing the last line, 1-digit LRC fractions parsed wrong, share extension always `.webm`, chorus glow lighting every copy of a line, Enter-to-search not working.

<div align="center">
  <img src="docs/themes.png" alt="The 7 lyric themes side by side" width="100%">
  <br><sub>Left to right: Player card, Floating 3D, Glass card, Word by word, Neon glow, Subtitle, Lyrics wall</sub>
</div>

## How to use (3 steps, no hassle)

1. Open the demo, click **Turn on camera** (needs camera permission — HTTPS required)
2. Type artist + song title, e.g. `nosstress` + `pegang tanganku`, click **Find lyrics**
3. Click **Play** — lyrics light up karaoke-style over your camera. Want it fancier? Switch themes under **Theme** (7 options; in a tall half-width window the tab is called **Look**)

Record with **Record**, click stop when done — the video auto-downloads (WebM on Chrome/Firefox, MP4 on Safari). Use **Share** (it appears after a recording) to share straight to WhatsApp/IG/mobile share sheet.

## Text colours, position, and keeping lyrics off your face

- **Colours per theme:** under **Text → Colours**, pick a colour for each text of the active theme. Every theme remembers its own colours. **Reset** restores the current theme. A warning shows when a colour is hard to read on that theme's background.
- **Move the lyrics:** under **Lyric position**, drag *Left / right* and *Up / down*. Every theme remembers its own position. **Reset** restores it.
- **Keep off my face:** off by default. When it is on, the lyrics move away when they would cover your face, and the **Lyric position** sliders are locked because the position is automatic. Your saved position comes back when you turn it off.
  - It only finds where a face is. It does not know who the person is.
  - Camera pictures are not sent or saved.
  - The face tracker (Google MediaPipe) runs in your browser and ships with LyricCam, so it needs no internet.
  - While it is on, the lyrics are drawn in front of the person, so they stay readable. The Lyrics wall theme is not moved.

## Automatic song detection

LyricCam can read what's playing in Spotify desktop or YouTube (Chrome/Edge), and lyrics follow the player.

1. On your PC, double-click `bridge/start-bridge.cmd` (Windows only, needs Windows PowerShell 5.1). Leave the window open.
2. Open LyricCam at `http://localhost:8770`. The helper only allows that origin and the live demo to read its data.
3. Play a song in Spotify or YouTube. The title and artist come from the Windows media session, and lyrics load automatically.
4. If lyrics are late or early, use the **-0.5 s** / **+0.5 s** buttons under **Song**.

Turn off **Auto detect** to search lyrics manually instead (under **Search manually**, or the **Search** tab in a small window).

## Songs from Discord (beta, optional)

LyricCam can also read song titles from a music bot's messages in Discord. This option is off by default.

1. Turn on **Auto detect** first, then tick **Read songs from Discord (beta, music bot)** under **Song**.
2. Make sure the text channel where the music bot writes song titles is open in the Discord window. The window may be behind other apps, but do not minimize it.
3. Songs from Spotify, YouTube, or another player still win while they are playing. A Discord song is used only when nothing else is playing.
4. Only messages tagged APP/BOT are read. No audio is recorded, and voice channels are never touched. Only the title and artist leave your PC, sent to the lyric service and to iTunes (for the cover).
5. This does not work for a friend's screen share or mic, because the song title does not exist as text there.
6. The song position is estimated from the time of the bot's message. So if the song is paused or seeked in Discord, LyricCam does not see it. Use the **-0.5 s** / **+0.5 s** buttons to adjust.

## Use in Discord/Zoom (OBS Virtual Camera)

To use the lyrics video as your camera in Discord or Zoom:

1. Run `bridge/start-bridge.cmd` first. Leave the window open.
2. Close OBS if it is open, then start it with `bridge/start-obs.cmd`. This file adds `--enable-media-stream` so the Browser Source may use the camera.
3. Add a Browser Source with the URL `http://localhost:8770/?output`. For 16:9, set width 1280 and height 720. For 9:16, use 720 x 1280.
4. Choose the theme and format in the normal page in Chrome. OBS follows within about 1 second.
5. In OBS click "Start Virtual Camera", then pick "OBS Virtual Camera" in Discord/Zoom.

Notes: the NVIDIA Broadcast camera is picked automatically when it exists. The **OBS output** block in the Chrome panel shows the camera status inside OBS (for example "denied" when OBS was not started with `start-obs.cmd`). The Chrome tab does not need to stay open for OBS, but changing settings does need the Chrome page open. Add `?transparent` to the URL if you want to layer it over other sources.

If your lyrics look mirrored in your own Discord preview, that is normal: Discord mirrors your self view only, others see the text correctly. In Zoom you can turn it off under Settings, Video, "Mirror my video".

## What you should know honestly (missing / not working yet)

- **Auto-detect song from your PC — ADDED, through a local helper on Windows** (see "Automatic song detection" above). Manual lookup still works without it.
- **Song audio is not recorded** in the output video. Audio from Spotify/YouTube can't be captured directly by the browser (DRM/CORS restrictions). Only the visuals get recorded.
- **Sync uses a manual timer when the helper is not running.** With the helper, lyrics follow the actual player. Fine-tune leftover lag or lead with the Sync buttons.

## Roadmap

Small steps first (0.0.1 at a time), then 1.0.0 once every planned feature is finished.

| Version | Focus |
|---|---|
| v0.1.1 | Fixes and repo basics |
| v0.1.2 | Themes and customisation |
| v0.1.3 | Face tracking, so lyrics stay off your face |
| v0.1.4 | Recording with sound |
| v1.0.0 | Stable release |

The Discord song source stays in beta and is on hold for now.

Progress is tracked in [milestones](https://github.com/mufqimuf/lyriccam/milestones) and [issues](https://github.com/mufqimuf/lyriccam/issues). Want to help? Read [CONTRIBUTING.md](CONTRIBUTING.md).

## Tech stack (short version)

- Vanilla JS + ES modules, no framework, no build step — just serve `index.html` over HTTP
- Camera: `getUserMedia`, composited onto a `<canvas>` (bottom layer), lyrics motion graphics on top
- Lyrics: [LRCLIB](https://lrclib.net) — free, no API key, time-synced LRC format (falls back to lyrics.ovh)
- Motion graphics: 7 canvas 2D themes (`src/render/themes/`), each with a back and a front layer, the person is drawn in between
- Person segmentation: MediaPipe tasks-vision (shipped in `vendor/mediapipe`, loaded only when **Person in front of lyrics** is on)
- Album art: iTunes Search API
- Song detection: PowerShell helper (`bridge/`) reading the Windows media session (SMTC), served on `localhost:8771`
- Recording: `canvas.captureStream()` + `MediaRecorder` → WebM/MP4
- Sharing: Web Share API with automatic download fallback
- Deployment: static files served by Caddy on a VPS (live demo at [lyricam.agenticindonesia.run.place](https://lyricam.agenticindonesia.run.place))

## Folder structure

```
lyriccam/
├── index.html              # main UI
├── src/
│   ├── i18n.js             # interface text in English and Indonesian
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
├── assets/icons/           # interface icons from Git Aset (not under the MIT License)
├── vendor/mediapipe/       # face tracking and person cutout, runs locally
├── bin/lyricam.ps1         # the `lyricam` command (start/stop/restart/status)
├── bridge/
│   ├── start-bridge.cmd    # starts the song detection helper (Windows)
│   ├── lyricam-bridge.ps1  # helper: /now-playing, /settings, /output-status
│   ├── discord-reader.ps1  # reads the music bot's messages in Discord via UI Automation (no audio)
│   └── start-obs.cmd       # opens OBS with camera access for Browser Source
└── test/                   # unit tests (npm test)
```

## Run locally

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

`stop` and `restart` only touch LyricCam. If another site is using port 8770, it is left running and you get a warning.

**Manual / other OS:**

```bash
git clone git@github.com:mufqimuf/lyriccam.git
cd lyriccam
python3 -m http.server 8770
# open http://localhost:8770
```

Unit tests:
```bash
npm test             # offline: LRC parser, karaoke clock, themes, sources/bridge/sync, PowerShell scripts (Windows)
npm run test:live    # calls the real LRCLIB, skipped with a warning if the service is down
```

GitHub Actions runs both on every pull request and every push to `main`.

## Legal note

The code is released under the [MIT License](LICENSE). That covers the code only, not the lyrics. The MediaPipe files in [`vendor/mediapipe`](vendor/mediapipe) are from Google, under Apache 2.0. The icons in [`assets/icons`](assets/icons) come from [Git Aset](https://gitaset.co/licenses/) and are not covered by the MIT License. To reuse them in your own project, get your own Git Aset license.

Lyrics are copyrighted. LRCLIB is a user-contributed (unofficial) database. Fine for personal karaoke use, but if you go commercial, get a proper lyrics license first (Musixmatch or similar).

---

<div align="center">
  <sub>Built as a learning project · Vanilla JS · LRCLIB · no API keys · no build step</sub>
</div>
