# Tes untuk bridge/discord-reader.ps1 (fungsi murni) + cek parser PowerShell.
# Jalankan: powershell -NoProfile -ExecutionPolicy Bypass -File test/discord-reader.tests.ps1
# Data uji dibuat-buatan (judul fiktif). Hanya nama kasus yang dicetak, tidak ada teks pesan.
# Exit code 1 kalau ada yang gagal.

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$readerPath = Join-Path $root 'bridge\discord-reader.ps1'
$bridgePath = Join-Path $root 'bridge\lyricam-bridge.ps1'

$script:Failures = 0
$script:Passes = 0

function Assert-True([string]$Name, [bool]$Cond) {
  if ($Cond) { $script:Passes++; Write-Host "ok: $Name" }
  else { $script:Failures++; Write-Host "FAIL: $Name" -ForegroundColor Red }
}

function Assert-Eq([string]$Name, $Expected, $Actual) {
  $ok = ([string]$Expected -ceq [string]$Actual)
  Assert-True $Name $ok
}

# --- 1. Parser dan ASCII ---
$parseErrors = $null
foreach ($p in @($readerPath, $bridgePath)) {
  $tokens = $null; $errs = $null
  [void][System.Management.Automation.Language.Parser]::ParseFile($p, [ref]$tokens, [ref]$errs)
  Assert-True ("parser: " + (Split-Path -Leaf $p) + " tanpa error") (@($errs).Count -eq 0)
}
$readerText = [IO.File]::ReadAllText($readerPath)
Assert-True 'reader: sumber ASCII saja' (-not ($readerText -match '[^\x00-\x7F]'))

. $readerPath

# --- 2. Snowflake ---
Assert-Eq 'snowflake: contoh dokumentasi Discord' 1462015105796 (Get-SnowflakeMs '175928847299117063')
Assert-Eq 'snowflake: id tidak valid -> 0' 0 (Get-SnowflakeMs 'abc')

# --- 3. Pemicu play ---
$trigCases = @(
  @{ n = 'trigger: now playing + judul'; f = @('Now playing Song Alpha'); t = 'Song Alpha' },
  @{ n = 'trigger: now playing dengan titik dua'; f = @('Now playing: Song Six'); t = 'Song Six' },
  @{ n = 'trigger: playing now'; f = @('Playing now Song Five'); t = 'Song Five' },
  @{ n = 'trigger: sedang memutar'; f = @('sedang memutar Lagu Satu'); t = 'Lagu Satu' },
  @{ n = 'trigger: sedang diputar dengan titik dua'; f = @('sedang diputar: Lagu Dua'); t = 'Lagu Dua' },
  @{ n = 'trigger: memainkan'; f = @('memainkan Lagu Tiga'); t = 'Lagu Tiga' },
  @{ n = 'trigger: memutar'; f = @('memutar Lagu Empat'); t = 'Lagu Empat' },
  @{ n = 'trigger: awalan emoji dilewati'; f = @(([string][char]0xD83C + [string][char]0xDFB5) + ' Now playing Song Seven'); t = 'Song Seven' }
)
foreach ($c in $trigCases) {
  $ev = Get-DiscordEvent -Fragments $c.f
  Assert-Eq $c.n $c.t $(if ($ev) { $ev.title } else { '' })
}

# --- 4. Pecahan fragmen ---
$ev = Get-DiscordEvent -Fragments @('Started playing', 'Song Gamma', 'by', 'Artist Three')
Assert-Eq 'pecahan: started playing | judul | by | artis -> judul' 'Song Gamma' $ev.title
Assert-Eq 'pecahan: started playing | judul | by | artis -> artis' 'Artist Three' $ev.artist
$ev = Get-DiscordEvent -Fragments @('Now playing', 'Song Delta', 'by', 'Artist Four')
Assert-Eq 'pecahan: now playing | judul | by | artis -> judul' 'Song Delta' $ev.title
Assert-Eq 'pecahan: now playing | judul | by | artis -> artis' 'Artist Four' $ev.artist
$ev = Get-DiscordEvent -Fragments @('Started playing Song Beta by Artist Two')
Assert-Eq 'pecahan: satu string started playing -> judul' 'Song Beta' $ev.title
Assert-Eq 'pecahan: satu string started playing -> artis' 'Artist Two' $ev.artist
$ev = Get-DiscordEvent -Fragments @('Now playing Song Beta by Artist Two')
Assert-Eq 'pecahan: now playing satu string tidak dipecah' 'Song Beta by Artist Two' $ev.title
$ev = Get-DiscordEvent -Fragments @('Now playing Stand by Me')
Assert-Eq 'pecahan: Stand by Me tetap utuh' 'Stand by Me' $ev.title
$ev = Get-DiscordEvent -Fragments @('Now playing', 'Stand by Me')
Assert-Eq 'pecahan: Stand by Me di fragmen terpisah tetap utuh' 'Stand by Me' $ev.title
Assert-Eq 'pecahan: tanpa by -> artis kosong' '' $ev.artist
$ev = Get-DiscordEvent -Fragments @('Now playing Artist X - Title Y')
Assert-Eq 'pecahan: Artist - Title tetap di judul' 'Artist X - Title Y' $ev.title
$ev = Get-DiscordEvent -Fragments @('Now playing Song', 'Artist: Some One')
Assert-Eq 'label: Artist: nilai jadi artis' 'Some One' $ev.artist
$ev = Get-DiscordEvent -Fragments @('Now playing Song', 'Requested by', 'Someone Here')
Assert-Eq 'label: Requested by berhenti, bukan artis' '' $ev.artist
Assert-Eq 'label: Requested by tidak masuk judul' 'Song' $ev.title

# --- 5. Durasi ---
$ev = Get-DiscordEvent -Fragments @('Now playing Song', 'Duration 3:45')
Assert-Eq 'durasi: label Duration m:ss' 225 $ev.durationSec
$ev = Get-DiscordEvent -Fragments @('Now playing Song', '[3:45]')
Assert-Eq 'durasi: [m:ss]' 225 $ev.durationSec
$ev = Get-DiscordEvent -Fragments @('Now playing Song', '(3:45)')
Assert-Eq 'durasi: (m:ss)' 225 $ev.durationSec
$ev = Get-DiscordEvent -Fragments @('Now playing Song', '`1:02:03`')
Assert-Eq 'durasi: h:mm:ss' 3723 $ev.durationSec
$ev = Get-DiscordEvent -Fragments @('Now playing Song', '1:20 / 3:45')
Assert-Eq 'durasi: a / b ambil b' 225 $ev.durationSec
$ev = Get-DiscordEvent -Fragments @('Now playing Song', 'Durasi: 2:00')
Assert-Eq 'durasi: label durasi (Indonesia)' 120 $ev.durationSec
$ev = Get-DiscordEvent -Fragments @('Now playing Song')
Assert-Eq 'durasi: tanpa durasi -> 0' 0 $ev.durationSec
$ev = Get-DiscordEvent -Fragments @('Now playing Song [3:45]')
Assert-Eq 'durasi: waktu dihapus dari judul' 'Song' $ev.title
Assert-Eq 'durasi: waktu dalam judul tetap dibaca' 225 $ev.durationSec

# --- 6. Bukan event play ---
Assert-True 'antre saja: Added to queue diabaikan' ($null -eq (Get-DiscordEvent -Fragments @('Added to queue', 'Song X')))
Assert-True 'antre saja: Up next diabaikan' ($null -eq (Get-DiscordEvent -Fragments @('Up next', 'Song Y')))
Assert-True 'antre saja: Queued diabaikan' ($null -eq (Get-DiscordEvent -Fragments @('Queued Song Z')))
Assert-True 'pemicu di tengah kalimat diabaikan' ($null -eq (Get-DiscordEvent -Fragments @('Hey I think now playing Song')))
Assert-True 'judul kosong -> null' ($null -eq (Get-DiscordEvent -Fragments @('Now playing')))
Assert-True 'fragmen kosong -> null' ($null -eq (Get-DiscordEvent -Fragments @()))

# --- 7. Event berhenti ---
$stopCases = @('Queue has ended', 'Queue ended', 'Queue finished', 'Queue is empty', 'No more songs', 'Stopped', 'Disconnected', 'Antrean habis', 'Berhenti memutar')
foreach ($s in $stopCases) {
  $ev = Get-DiscordEvent -Fragments @($s)
  Assert-True ("berhenti: " + $s) ($null -ne $ev -and $ev.kind -eq 'stop')
}

# --- 8. Resolve bot dan newest-wins ---
$flags = @(Resolve-BotFlags @(
  @{ id = '1'; hasHeader = $false; tagIsApp = $false; fragments = @() },
  @{ id = '2'; hasHeader = $true; tagIsApp = $true; fragments = @() },
  @{ id = '3'; hasHeader = $false; tagIsApp = $false; fragments = @() },
  @{ id = '4'; hasHeader = $true; tagIsApp = $false; fragments = @() },
  @{ id = '5'; hasHeader = $false; tagIsApp = $false; fragments = @() }
))
Assert-True 'header: baris tanpa header pertama bukan bot' (-not $flags[0].isBot)
Assert-True 'header: header bot -> bot' ($flags[1].isBot)
Assert-True 'header: tanpa header ikut bot di atasnya' ($flags[2].isBot)
Assert-True 'header: header manusia -> bukan bot' (-not $flags[3].isBot)
Assert-True 'header: tanpa header ikut manusia di atasnya' (-not $flags[4].isBot)

$base = [int64](Get-SnowflakeMs '175928847299117063')
$idA = '175928847299117063'
$idB = '175928847299120000'
$nowA = $base + 10000

$msgs = @(
  @{ id = $idA; isBot = $true; fragments = @('Now playing Song Alpha', 'Duration 3:45') },
  @{ id = $idB; isBot = $true; fragments = @('Queue has ended') }
)
Assert-True 'newest-wins: stop terbaru -> null' ($null -eq (Select-DiscordTrack -Messages $msgs -NowMs $nowA -Prev $null))

$msgs = @(
  @{ id = $idB; isBot = $true; fragments = @('Queue has ended') },
  @{ id = $idA; isBot = $true; fragments = @('Now playing Song Alpha', 'Duration 3:45') }
)
$tr = Select-DiscordTrack -Messages $msgs -NowMs $nowA -Prev $null
Assert-Eq 'newest-wins: play terbaru setelah stop' 'Song Alpha' $tr.title
Assert-Eq 'newest-wins: startMs dari waktu snowflake' $base $tr.startMs

$msgs = @(
  @{ id = $idA; isBot = $true; fragments = @('Now playing Old Song') },
  @{ id = $idB; isBot = $true; fragments = @('Now playing New Song') }
)
$tr = Select-DiscordTrack -Messages $msgs -NowMs ($base + 10000) -Prev $null
Assert-Eq 'newest-wins: play terbaru menang' 'New Song' $tr.title

$msgs = @(@{ id = $idA; isBot = $false; fragments = @('Now playing Human Song') })
Assert-True 'manusia: pesan bukan bot tidak dipakai' ($null -eq (Select-DiscordTrack -Messages $msgs -NowMs $nowA -Prev $null))

# Panel diedit: id sama, judul beda -> mulai ulang dari sekarang.
$prev = @{ id = $idA; title = 'Old Song'; artist = ''; durationSec = 0; startMs = $base }
$msgs = @(@{ id = $idA; isBot = $true; fragments = @('Now playing Changed Song') })
$tr = Select-DiscordTrack -Messages $msgs -NowMs ($base + 20000) -Prev $prev
Assert-Eq 'edit panel: judul beda -> startMs = sekarang' ($base + 20000) $tr.startMs
$prev = @{ id = $idA; title = 'Same Song'; artist = ''; durationSec = 0; startMs = $base }
$msgs = @(@{ id = $idA; isBot = $true; fragments = @('Now playing Same Song') })
$tr = Select-DiscordTrack -Messages $msgs -NowMs ($base + 20000) -Prev $prev
Assert-Eq 'edit panel: judul sama -> startMs dipertahankan' $base $tr.startMs

# Kedaluwarsa.
$trk = @{ id = $idA; title = 'T'; artist = ''; durationSec = 100; startMs = $base }
Assert-True 'expiry: durasi 100, 104 detik -> belum expired' (-not (Test-DiscordTrackExpired $trk ($base + 104000)))
Assert-True 'expiry: durasi 100, 106 detik -> expired' (Test-DiscordTrackExpired $trk ($base + 106000))
$trk0 = @{ id = $idA; title = 'T'; artist = ''; durationSec = 0; startMs = $base }
Assert-True 'expiry: durasi 0, 599 detik -> belum expired' (-not (Test-DiscordTrackExpired $trk0 ($base + 599000)))
Assert-True 'expiry: durasi 0, 601 detik -> expired' (Test-DiscordTrackExpired $trk0 ($base + 601000))
$msgs = @(@{ id = $idA; isBot = $true; fragments = @('Now playing Song', 'Duration 1:00') })
Assert-True 'expiry: pesan lama sudah habis -> null' ($null -eq (Select-DiscordTrack -Messages $msgs -NowMs ($base + 90000) -Prev $null))

# Bentuk asli Jockie Music (dicek di Discord Canary): zero-width space sebelum pemicu, spasi terpisah.
$ev = Get-DiscordEvent -Fragments @((' ' + [char]0x200B + ' Started playing '), 'Song Alpha', ' ', 'by', ' ', 'Artist One')
Assert-Eq 'jockie: judul' 'Song Alpha' $ev.title
Assert-Eq 'jockie: artis' 'Artist One' $ev.artist

# Tag bot dikenali dari class, bukan dari nama.
Assert-True 'tag: badge Verified App' (Test-DiscordTag 'Verified App' 'botTagCozy_x botTag_x')
Assert-True 'tag: user bernama APP bukan bot' (-not (Test-DiscordTag 'APP' 'username_x clickable_x'))

# Berhenti hanya dari bot yang sama.
$idB = [string]([uint64]$idA + 4194304)
$play = @{ id = $idA; isBot = $true; author = 'MusicBot'; fragments = @('Now playing Song') }
$msgs = @($play, @{ id = $idB; isBot = $true; author = 'OtherBot'; fragments = @('Stopped') })
Assert-True 'stop: bot lain diabaikan' ($null -ne (Select-DiscordTrack -Messages $msgs -NowMs ($base + 20000) -Prev $null))
$msgs = @($play, @{ id = $idB; isBot = $true; author = 'MusicBot'; fragments = @('Stopped') })
Assert-True 'stop: bot yang sama menghentikan' ($null -eq (Select-DiscordTrack -Messages $msgs -NowMs ($base + 20000) -Prev $null))

# --- Selesai ---
Write-Host ''
Write-Host ("Hasil: {0} ok, {1} gagal" -f $script:Passes, $script:Failures)
if ($script:Failures -gt 0) { exit 1 }
exit 0
