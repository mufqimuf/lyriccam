@echo off
rem Dobel-klik untuk menjalankan helper deteksi lagu LyricCam. Tutup jendela ini untuk berhenti.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0lyricam-bridge.ps1" %*
pause
