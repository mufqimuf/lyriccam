# Perintah "lyricam": jalankan LyricCam dari folder mana pun.
#   lyricam           nyalakan web + helper (kalau belum), lalu buka browser
#   lyricam stop      matikan keduanya
#   lyricam restart   matikan lalu nyalakan lagi (pakai ini setelah git pull)
#   lyricam status    lihat mana yang jalan
#   lyricam install   pasang perintah ini ke %USERPROFILE%\.local\bin (cukup sekali)
param([string]$Command = 'start', [switch]$NoBrowser)
$ErrorActionPreference = 'Stop'

$Root = Split-Path $PSScriptRoot -Parent
$WebPort = 8770
$HelperPort = 8771
$Url = "http://localhost:$WebPort"

function Test-Port([int]$Port) {
  return $null -ne (Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue)
}

function Wait-Port([int]$Port, [bool]$Open) {
  for ($i = 0; $i -lt 40; $i++) {
    if ((Test-Port $Port) -eq $Open) { return $true }
    Start-Sleep -Milliseconds 250
  }
  return $false
}

# Hanya proses milik LyricCam, dikenali dari baris perintahnya.
function Get-WebProcess {
  Get-CimInstance Win32_Process -Filter "Name like 'python%'" |
    Where-Object { $_.CommandLine -match "http\.server\s+$WebPort\b" }
}
function Get-HelperProcess {
  Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" |
    Where-Object { $_.CommandLine -match '^("[^"]+"|\S+)(\s+-(NoProfile|ExecutionPolicy\s+\w+|WindowStyle\s+\w+))*\s+-File\s+("[^"]*lyricam-bridge\.ps1"|[^\s"]*lyricam-bridge\.ps1)(\s|$)' -and
                   $_.CommandLine -notmatch '-Port\s' }
}

function Test-IsLyricCam {
  try { return (Invoke-WebRequest "$Url/index.html" -UseBasicParsing -TimeoutSec 5).Content -match 'LyricCam' }
  catch { return $false }
}

function Start-LyricCam {
  if (Test-Port $WebPort) {
    if (-not (Test-IsLyricCam)) { throw "Port $WebPort dipakai program lain. Tutup dulu program itu." }
  } else {
    $py = Get-Command python.exe -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $py) { throw 'Python belum terpasang. Pasang dari python.org dulu.' }
    # 127.0.0.1: cuma bisa dibuka dari PC ini, tidak dari jaringan.
    Start-Process $py.Source -WindowStyle Hidden -ArgumentList "-m http.server $WebPort --bind 127.0.0.1 -d `"$Root`""
    if (-not (Wait-Port $WebPort $true)) { throw 'Web LyricCam gagal jalan.' }
  }
  if (-not (Test-Port $HelperPort)) {
    Start-Process wscript.exe -ArgumentList "`"$Root\bridge\start-bridge-hidden.vbs`""
    if (-not (Wait-Port $HelperPort $true)) { Write-Warning 'Helper gagal jalan. Deteksi lagu otomatis tidak aktif.' }
  }
}

function Stop-LyricCam {
  # Port 8770 bisa saja dipakai situs Python lain. Cek isinya dulu, jangan asal dimatikan.
  $web = @()
  $otherSite = $false
  if (Test-Port $WebPort) {
    if (Test-IsLyricCam) { $web = @(Get-WebProcess) } else { $otherSite = $true }
  }
  $web + @(Get-HelperProcess) | Where-Object { $_ } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  if ($otherSite) { Write-Warning "Port $WebPort dipakai program lain, jadi tidak dimatikan." }
  elseif (-not (Wait-Port $WebPort $false)) { Write-Warning 'Web LyricCam belum bisa dimatikan.' }
  if (-not (Wait-Port $HelperPort $false)) { Write-Warning 'Helper belum bisa dimatikan.' }
}

function Show-Status {
  $web = if (Test-Port $WebPort) { 'jalan' } else { 'mati' }
  $helper = if (Test-Port $HelperPort) { 'jalan' } else { 'mati' }
  "Web     : $web  $Url"
  "Output  : $Url/?output  (Browser Source OBS)"
  "Helper  : $helper"
}

function Install-Command {
  $bin = Join-Path $env:USERPROFILE '.local\bin'
  New-Item -ItemType Directory -Force $bin | Out-Null
  $shim = "@echo off`r`npowershell -NoProfile -ExecutionPolicy Bypass -File `"$PSScriptRoot\lyricam.ps1`" %*`r`n"
  [IO.File]::WriteAllText((Join-Path $bin 'lyricam.cmd'), $shim, [Text.Encoding]::Default)
  "Terpasang: $bin\lyricam.cmd"
  $path = [string][Environment]::GetEnvironmentVariable('Path', 'User')
  if (($path -split ';').TrimEnd('\') -notcontains $bin) {
    [Environment]::SetEnvironmentVariable('Path', ($path.TrimEnd(';') + ';' + $bin), 'User')
    'Folder itu ditambahkan ke PATH. Buka terminal baru dulu.'
  }
  'Sekarang ketik: lyricam'
}

try {
  switch ($Command) {
    'start'   { Start-LyricCam; Show-Status; if (-not $NoBrowser) { Start-Process $Url } }
    'restart' { Stop-LyricCam; Start-LyricCam; Show-Status; if (-not $NoBrowser) { Start-Process $Url } }
    'stop'    { Stop-LyricCam; Show-Status }
    'status'  { Show-Status }
    'install' { Install-Command }
    default   { 'Pakai: lyricam [start|stop|restart|status|install] [-NoBrowser]'; if ($Command -notmatch 'help|^-h$') { exit 1 } }
  }
} catch {
  Write-Host "Gagal: $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
