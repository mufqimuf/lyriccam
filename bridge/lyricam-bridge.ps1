# lyricam-bridge.ps1 - helper lokal: kasih tahu LyricCam lagu apa yang sedang diputar di PC ini.
#
# Membaca "media yang sedang diputar" dari Windows (System Media Transport Controls),
# jadi kena Spotify desktop, YouTube di Chrome/Edge, dan pemutar lain yang muncul di
# panel media Windows. Tidak butuh akun atau API key.
#
# Endpoint (hanya di localhost):
#   GET http://localhost:8771/now-playing
#   -> { ok, app, title, artist, album, durationSec, positionSec, playing, at }
#      ok=false + reason kalau tidak ada yang diputar.
#   GET http://localhost:8771/now-playing?discord=1   (hanya dari origin yang diizinkan)
#   -> sama seperti di atas, tapi kalau media Windows tidak sedang memutar, dipakai lagu
#      dari pesan bot musik di jendela Discord (discord-reader.ps1, baca UIA, tanpa audio).
#      Tambahan field: discord = ok | no-app | minimized | no-chat | no-track | starting | error
#      Tanpa origin yang diizinkan, parameter discord diabaikan.
#   GET/POST http://localhost:8771/settings       (relay pengaturan Chrome -> output OBS)
#   GET/POST http://localhost:8771/output-status  (status output OBS -> Chrome)
#   POST hanya dari origin yang diizinkan, body JSON maks 8 KB, disimpan di memori saja.
#
# Jalankan dengan Windows PowerShell 5.1 (powershell.exe), BUKAN pwsh 7:
#   powershell -NoProfile -ExecutionPolicy Bypass -File lyricam-bridge.ps1
# atau dobel-klik start-bridge.cmd.

param(
  [int]$Port = 8771,
  # Hanya halaman dari origin ini yang boleh membaca data (privasi: situs lain tidak bisa
  # mengintip lagu yang kamu putar). Tambah origin lain lewat -ExtraOrigin.
  [string[]]$ExtraOrigin = @()
)

$ErrorActionPreference = 'Stop'

if ($PSVersionTable.PSEdition -eq 'Core') {
  Write-Host 'Helper ini butuh Windows PowerShell 5.1. Jalankan: powershell -File lyricam-bridge.ps1' -ForegroundColor Yellow
  exit 1
}

$AllowedOrigins = @(
  'http://localhost:8770',
  'http://127.0.0.1:8770',
  'https://lyricam.agenticindonesia.run.place'
) + $ExtraOrigin

# --- WinRT: await IAsyncOperation dari PowerShell 5.1 ---
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$script:AsTask = [System.WindowsRuntimeSystemExtensions].GetMethods() |
  Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and
                 $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } |
  Select-Object -First 1

function Wait-WinRT($op, [Type]$resultType) {
  $task = $script:AsTask.MakeGenericMethod($resultType).Invoke($null, @($op))
  [void]$task.Wait(5000)
  $task.Result
}

$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$MgrType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]
$PropsType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties]
$Manager = Wait-WinRT ($MgrType::RequestAsync()) $MgrType

function Get-NowPlaying {
  $sessions = @($Manager.GetSessions())
  if (-not $sessions.Count) { return @{ ok = $false; reason = 'no-session' } }

  # Utamakan sesi yang sedang Playing (4); kalau ada beberapa, aplikasi musik (Spotify dsb.)
  # menang atas tab browser lain yang kebetulan memutar video. Lalu sesi pilihan Windows.
  $playingSessions = @($sessions | Where-Object { [int]$_.GetPlaybackInfo().PlaybackStatus -eq 4 })
  $session = $playingSessions | Where-Object { $_.SourceAppUserModelId -match 'spotify|music|deezer|tidal|foobar|musicbee|aimp|vlc' } | Select-Object -First 1
  if (-not $session) { $session = $playingSessions | Select-Object -First 1 }
  if (-not $session) { $session = $Manager.GetCurrentSession() }
  if (-not $session) { $session = $sessions[0] }

  $props = Wait-WinRT ($session.TryGetMediaPropertiesAsync()) $PropsType
  $tl = $session.GetTimelineProperties()
  $playing = ([int]$session.GetPlaybackInfo().PlaybackStatus -eq 4)

  # Posisi dilaporkan app sesekali; ekstrapolasi ke "sekarang" kalau sedang diputar.
  $pos = $tl.Position.TotalSeconds
  $updated = $tl.LastUpdatedTime
  if ($playing -and $updated.Year -gt 2000) {
    $pos += ([DateTimeOffset]::Now - $updated).TotalSeconds
  }
  $dur = ($tl.EndTime - $tl.StartTime).TotalSeconds
  if ($dur -gt 0 -and $pos -gt $dur) { $pos = $dur }

  return @{
    ok          = [bool]$props.Title
    reason      = $(if ($props.Title) { $null } else { 'no-title' })
    app         = $session.SourceAppUserModelId
    title       = $props.Title
    artist      = $props.Artist
    album       = $props.AlbumTitle
    durationSec = [math]::Round([math]::Max(0, $dur), 3)
    positionSec = [math]::Round([math]::Max(0, $pos), 3)
    playing     = $playing
    at          = [DateTimeOffset]::Now.ToUnixTimeMilliseconds()
  }
}

function Send-Json($res, [string]$json) {
  $bytes = [Text.Encoding]::UTF8.GetBytes($json)
  $res.ContentType = 'application/json; charset=utf-8'
  $res.OutputStream.Write($bytes, 0, $bytes.Length)
}

# Pembaca pesan bot musik Discord (opsional). Kalau file gagal dimuat, helper tetap jalan
# dan ?discord=1 menjawab state "error".
$DiscordLoaded = $false
$script:DiscordReader = $null
try {
  . (Join-Path $PSScriptRoot 'discord-reader.ps1')
  $DiscordLoaded = $true
} catch {
  $DiscordLoaded = $false
}

# Untuk ?discord=1: pakai media Windows dulu; kalau tidak sedang diputar, pakai lagu Discord.
# Hanya membaca snapshot terakhir, tidak pernah menunggu UIA.
function Resolve-DiscordNowPlaying($std) {
  if (-not $DiscordLoaded) { $std['discord'] = 'error'; return $std }
  try {
    if ($null -eq $script:DiscordReader) {
      $script:DiscordReader = Start-DiscordReader -ScriptPath (Join-Path $PSScriptRoot 'discord-reader.ps1')
    }
    $snap = Get-DiscordSnapshot -Reader $script:DiscordReader
  } catch {
    $std['discord'] = 'error'; return $std
  }
  $state = [string]$snap.state
  if ($std['ok'] -and $std['playing']) { $std['discord'] = $state; return $std }
  $t = $snap.track
  if ($null -eq $t) { $std['discord'] = $state; return $std }

  $nowMs = [DateTimeOffset]::Now.ToUnixTimeMilliseconds()
  $posSec = ($nowMs - [int64]$t.startMs) / 1000.0
  if ($posSec -lt 0) { $posSec = 0 }
  $durSec = [double]$t.durationSec
  if ($durSec -gt 0 -and $posSec -gt $durSec) { $posSec = $durSec }
  return @{
    ok          = $true
    reason      = $null
    app         = 'Discord'
    title       = [string]$t.title
    artist      = [string]$t.artist
    album       = ''
    durationSec = [math]::Round($durSec, 3)
    positionSec = [math]::Round($posSec, 3)
    playing     = $true
    at          = $nowMs
    discord     = $state
  }
}

# Penyimpanan kecil di memori untuk relay pengaturan Chrome <-> OBS.
$script:Store = @{ '/settings' = $null; '/output-status' = $null }

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
try { $listener.Start() } catch {
  Write-Host "Port $Port dipakai program lain. Coba: -Port 8772" -ForegroundColor Red
  exit 1
}
Write-Host "LyricCam bridge jalan di http://localhost:$Port/now-playing  (Ctrl+C untuk berhenti)" -ForegroundColor Green

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $req = $ctx.Request; $res = $ctx.Response
    $origin = $req.Headers['Origin']
    if ($origin -and $AllowedOrigins -contains $origin) {
      $res.Headers['Access-Control-Allow-Origin'] = $origin
      $res.Headers['Vary'] = 'Origin'
      # Chrome Private Network Access: halaman https publik boleh memanggil localhost
      $res.Headers['Access-Control-Allow-Private-Network'] = 'true'
      $res.Headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS'
      $res.Headers['Access-Control-Allow-Headers'] = 'Content-Type'
    }
    $res.Headers['Cache-Control'] = 'no-store'
    $path = $req.Url.AbsolutePath

    if ($req.HttpMethod -eq 'OPTIONS') {
      $res.StatusCode = 204
    } elseif ($path -eq '/now-playing') {
      try { $body = Get-NowPlaying } catch { $body = @{ ok = $false; reason = 'error'; error = "$($_.Exception.Message)" } }
      $wantDiscord = ($req.Url.Query -match '(^|[?&])discord=1(&|$)') -and ($origin -and $AllowedOrigins -contains $origin)
      if ($wantDiscord) { $body = Resolve-DiscordNowPlaying $body }
      Send-Json $res ($body | ConvertTo-Json -Compress)
    } elseif ($script:Store.ContainsKey($path)) {
      # /settings: halaman kontrol (Chrome) -> halaman output (OBS)
      # /output-status: halaman output (OBS) -> halaman kontrol (status kamera dsb.)
      if ($req.HttpMethod -eq 'POST') {
        if (-not ($origin -and $AllowedOrigins -contains $origin)) {
          $res.StatusCode = 403
        } else {
          $reader = New-Object IO.StreamReader($req.InputStream, [Text.Encoding]::UTF8)
          $text = $reader.ReadToEnd(); $reader.Close()
          if ($text.Length -gt 8192) { $res.StatusCode = 413 }
          else {
            try { $null = $text | ConvertFrom-Json; $script:Store[$path] = @{ json = $text; at = [DateTimeOffset]::Now.ToUnixTimeMilliseconds() }; $res.StatusCode = 204 }
            catch { $res.StatusCode = 400 }
          }
        }
      } else {
        $item = $script:Store[$path]
        if ($item) { Send-Json $res ('{"ok":true,"at":' + $item.at + ',"data":' + $item.json + '}') }
        else { Send-Json $res '{"ok":false,"reason":"empty"}' }
      }
    } else {
      $res.StatusCode = 404
    }
    $res.Close()
  }
} finally {
  $listener.Stop()
  if ($DiscordLoaded -and $null -ne $script:DiscordReader) {
    try { Stop-DiscordReader -Reader $script:DiscordReader } catch { }
  }
}
