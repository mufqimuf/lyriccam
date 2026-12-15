@echo off
rem Jalankan OBS dengan izin kamera untuk Browser Source (dibutuhkan output LyricCam).
rem Tutup OBS dulu kalau sedang terbuka, baru jalankan file ini.
cd /d "C:\Program Files\obs-studio\bin\64bit"
start "" obs64.exe --enable-media-stream
