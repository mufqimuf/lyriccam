# discord-reader.ps1 - pembaca "lagu sekarang" dari pesan bot musik di jendela Discord.
#
# Dipanggil dari lyricam-bridge.ps1 (dot-source). Hanya jalan kalau halaman LyricCam
# meminta ?discord=1 dan Discord sedang dinyalakan di halaman. Memakai UI Automation
# (UIA) Windows: hanya membaca teks yang sudah tampil di jendela, TIDAK merekam audio,
# TIDAK masuk voice channel, TIDAK mengklik atau mengganti channel.
#
# Privasi (wajib):
# - Teks pesan, nama user, channel, server TIDAK pernah dicetak, dilog, atau disimpan.
#   Yang keluar dari sini hanya judul, artis, durasi, waktu mulai, dan status.
# - Pesan hanya diproses kalau penulisnya bot/aplikasi (tag APP/BOT/APL di header).
#
# Bagian fungsi murni (tanpa UIA) dipisah supaya bisa diuji di test/discord-reader.tests.ps1.
# Sumber ini ASCII saja: PowerShell 5.1 salah baca UTF-8 tanpa BOM.
# Jalankan dengan Windows PowerShell 5.1 (powershell.exe), BUKAN pwsh 7.
# Tidak ada kode yang jalan saat file di-dot-source selain definisi fungsi dan variabel.

# --- Pola teks (sengaja tanpa $script:, supaya ikut jalan di runspace) ---
$DiscordPlayRx  = '^(started playing|now playing|playing now|sedang memutar|sedang diputar|memainkan|memutar)\b[\s:\-]*(.*)$'
$DiscordStopRx  = '^(queue has ended|queue ended|queue finished|queue is empty|no more songs|no more tracks|there are no more tracks|stopped|disconnected|left the voice channel|antrean habis|berhenti memutar)\b'
$DiscordLabelRx = '^(requested by|duration|durasi|author|artist|artis|volume|up next|position|queue|source|loop)\b'
$DiscordTimeRx  = '(?<![\d:])\d{1,2}(?::\d{2}){1,2}(?![\d:])'
$DiscordTagRx   = '^(APP|BOT|APL|Verified App|Verified Bot)$'
$DiscordTagEndRx = '\s(APP|BOT|APL)$'

# --- Fungsi murni ---

function Get-SnowflakeMs {
  param([string]$Id)
  if ($Id -notmatch '^\d{15,20}$') { return [int64]0 }
  try {
    $n = [uint64]$Id
    return [int64](($n -shr 22) + [uint64]1420070400000)
  } catch {
    return [int64]0
  }
}

function Get-DiscordLastTime {
  param([string]$Text)
  $ms = [regex]::Matches($Text, $DiscordTimeRx)
  if ($ms.Count -eq 0) { return $null }
  $parts = $ms[$ms.Count - 1].Value.Split(':')
  $sec = 0
  foreach ($x in $parts) { $sec = $sec * 60 + [int]$x }
  return [int]$sec
}

function Clean-DiscordText {
  param([string]$Text)
  $t = $Text
  $t = $t -replace 'https?://\S+', ' '
  $t = $t -replace '[\[\(`]?\d{1,2}(?::\d{2}){1,2}[\]\)`]?', ' '
  $t = $t -replace '(^|\s)/(?=\s|$)', ' '
  $t = $t -replace '[*_~`"<>]', ''
  $t = $t -replace '^[^\p{L}\p{N}]+', ''
  $t = $t -replace '[\s\-:|,]+$', ''
  $t = $t -replace '\s{2,}', ' '
  return $t.Trim()
}

# Satu pesan bot (fragmen teks berurutan) -> event. Mengembalikan $null, atau
# @{ kind='play'|'stop'; title; artist; durationSec }.
function Get-DiscordEvent {
  param([string[]]$Fragments)

  $frags = @()
  foreach ($f in @($Fragments)) {
    if ($null -eq $f) { continue }
    $t = ([string]$f).Trim()
    if ($t.Length -gt 0) { $frags += $t }
  }

  # 1) Cari pemicu (play) atau penanda berhenti (stop) di awal fragmen, urutan pertama menang.
  $kind = $null; $idx = -1; $rest = ''; $started = $false
  for ($i = 0; $i -lt $frags.Count; $i++) {
    $n = $frags[$i] -replace '^[^\p{L}\p{N}]+', ''
    if ($n -match $DiscordPlayRx) {
      $kind = 'play'; $idx = $i
      $started = ($Matches[1] -eq 'started playing')
      $rest = [string]$Matches[2]
      break
    }
    if ($n -match $DiscordStopRx) {
      return @{ kind = 'stop'; title = ''; artist = ''; durationSec = 0 }
    }
  }
  if ($kind -ne 'play') { return $null }

  $after = @()
  for ($j = $idx + 1; $j -lt $frags.Count; $j++) { $after += $frags[$j] }

  # 2) Durasi: pakai nilai setelah label Duration kalau ada, kalau tidak pola waktu pertama
  #    yang bukan posisi. Untuk "a / b" diambil b (waktu terakhir).
  $items = @()
  if ($rest -ne '') { $items += $rest }
  $items += $after

  $dur = $null; $fallback = $null; $mode = ''
  foreach ($it in $items) {
    $n = $it -replace '^[^\p{L}\p{N}]+', ''
    if ($n -match '^(duration|durasi)\b(.*)$') {
      $mode = 'dur'
      $v = Get-DiscordLastTime ([string]$Matches[2])
      if ($null -ne $v) { if ($null -eq $dur) { $dur = $v }; $mode = '' }
      continue
    }
    if ($n -match '^position\b') { $mode = ''; continue }
    if ($n -match $DiscordLabelRx) { $mode = ''; continue }
    $v = Get-DiscordLastTime $n
    if ($mode -eq 'dur') {
      $mode = ''
      if ($null -ne $v -and $null -eq $dur) { $dur = $v }
      continue
    }
    if ($null -ne $v -and $null -eq $fallback) { $fallback = $v }
  }

  # 3) Judul dan artis.
  $title = ''; $artist = ''; $collect = $true; $expect = $false
  if ($rest -ne '') {
    if ($started -and $rest -match '^(.+?)\s+(by|oleh)\s+(.+)$') {
      $title = Clean-DiscordText ([string]$Matches[1])
      $artist = Clean-DiscordText ([string]$Matches[3])
      $collect = $false
    } else {
      $title = Clean-DiscordText $rest
    }
  }

  foreach ($it in $after) {
    $n = $it -replace '^[^\p{L}\p{N}]+', ''
    if ($expect) {
      $expect = $false
      # Nilai setelah "by" / label Artist: terima kecuali label field lain (atau "by" lagi).
      if ($n -notmatch '^(requested by|duration|durasi|volume|up next|position|queue|source|loop|by|oleh|author|artist|artis)\b' -or $n -match '^(author|artist|artis)\s+\S') {
        if ($artist -eq '') { $artist = Clean-DiscordText $n }
        $collect = $false
        continue
      }
    }
    if ($n -match '^(author|artist|artis)\b[\s:\-]*(.*)$') {
      $collect = $false
      $v = [string]$Matches[2]
      if ($artist -eq '') {
        if ($v.Trim() -ne '') { $artist = Clean-DiscordText $v } else { $expect = $true }
      }
      continue
    }
    if ($n -match $DiscordLabelRx) { $collect = $false; continue }
    if (-not $collect) { continue }
    if ($n -match '^(by|oleh)$') {
      if ($title -ne '') { $expect = $true }
      continue
    }
    $c = Clean-DiscordText $n
    if ($c -eq '') { continue }
    if ($title -eq '') { $title = $c } else { $collect = $false }
  }

  if ($title -eq '') { return $null }

  $dsec = 0
  if ($null -ne $dur) { $dsec = $dur } elseif ($null -ne $fallback) { $dsec = $fallback }
  return @{ kind = 'play'; title = $title; artist = $artist; durationSec = [int]$dsec }
}

function Test-DiscordTrackExpired {
  param($Track, [int64]$NowMs)
  if ($null -eq $Track) { return $true }
  $elapsed = ($NowMs - [int64]$Track.startMs) / 1000.0
  $dur = [double]$Track.durationSec
  if ($dur -gt 0) { return ($elapsed -gt ($dur + 5)) }
  return ($elapsed -gt 600)
}

# Messages: urut dari yang paling lama ke paling baru, tiap item @{ id; isBot; fragments }.
# Mengembalikan track @{ id; title; artist; durationSec; startMs } atau $null.
function Select-DiscordTrack {
  param($Messages, [int64]$NowMs, $Prev)

  # "Berhenti" hanya berlaku dari bot yang sama dengan yang memutar: bot lain di channel itu
  # bisa saja menulis "stopped" untuk urusan lain. author hanya dibandingkan di memori.
  $last = $null; $lastId = ''; $lastAuthor = ''
  foreach ($m in @($Messages)) {
    if (-not $m.isBot) { continue }
    $ev = Get-DiscordEvent -Fragments @($m.fragments)
    if ($null -eq $ev) { continue }
    if ($ev.kind -eq 'stop' -and ($null -eq $last -or $lastAuthor -ne [string]$m.author)) { continue }
    $last = $ev; $lastId = [string]$m.id; $lastAuthor = [string]$m.author
  }
  if ($null -eq $last -or $last.kind -ne 'play') { return $null }

  $startMs = Get-SnowflakeMs $lastId
  if ($startMs -eq 0) { $startMs = $NowMs }
  if ($null -ne $Prev -and [string]$Prev.id -eq $lastId) {
    if ([string]$Prev.title -ne [string]$last.title) {
      $startMs = $NowMs
    } else {
      $startMs = [int64]$Prev.startMs
    }
  }

  $track = @{
    id = $lastId; title = [string]$last.title; artist = [string]$last.artist
    durationSec = [int]$last.durationSec; startMs = [int64]$startMs
  }
  if (Test-DiscordTrackExpired $track $NowMs) { return $null }
  return $track
}

# Rows urut dari atas ke bawah, tiap item @{ id; hasHeader; tagIsApp; fragments }.
# Baris tanpa header ikut penulis di atasnya. Baris pertama tanpa header bukan bot.
function Resolve-BotFlags {
  param($Rows)
  $out = @()
  $prev = $null
  foreach ($r in @($Rows)) {
    $author = ''
    if ($r.hasHeader) {
      $isBot = [bool]$r.tagIsApp
      if ($isBot) { $author = [string]$r.author }
    } elseif ($null -ne $prev) {
      $isBot = [bool]$prev.isBot
      $author = [string]$prev.author
    } else {
      $isBot = $false
    }
    $o = @{ id = [string]$r.id; isBot = $isBot; author = $author; fragments = @($r.fragments) }
    $out += $o
    $prev = $o
  }
  return $out
}

# --- Bagian UIA (hanya membaca; semua error ditangkap pemanggil) ---

function Initialize-DiscordUia {
  Add-Type -AssemblyName UIAutomationClient
  Add-Type -AssemblyName UIAutomationTypes
}

# Tag bot = elemen dengan class botTag* DAN teks tag. Nama user "APP" tidak punya class itu.
function Test-DiscordTag {
  param([string]$Name, [string]$ClassName)
  return (($ClassName -cmatch '(^|\s)botTag') -and (($Name -match $DiscordTagRx) -or ($Name -match $DiscordTagEndRx)))
}

function Test-DiscordWindowMinimized {
  param($Win)
  try {
    if ($Win.Current.IsOffscreen) { return $true }
    $obj = $null
    if ($Win.TryGetCurrentPattern([System.Windows.Automation.WindowPattern]::Pattern, [ref]$obj)) {
      if ($obj.Current.WindowVisualState -eq [System.Windows.Automation.WindowVisualState]::Minimized) { return $true }
    }
  } catch { }
  return $false
}

# Membaca 15 baris pesan terakhir dari satu jendela. $null kalau tidak ada baris chat.
function Read-DiscordMessages {
  param($Win)
  $all = [System.Windows.Automation.Condition]::TrueCondition
  $cr = New-Object System.Windows.Automation.CacheRequest
  $cr.Add([System.Windows.Automation.AutomationElement]::AutomationIdProperty)
  $cr.Add([System.Windows.Automation.AutomationElement]::NameProperty)
  $cr.Add([System.Windows.Automation.AutomationElement]::ControlTypeProperty)
  $cr.Add([System.Windows.Automation.AutomationElement]::ClassNameProperty)
  # Raw view: message-username-/message-accessories- adalah grup tanpa nama, jadi tidak muncul
  # di control view (bawaan).
  $cr.TreeFilter = [System.Windows.Automation.Automation]::RawViewCondition
  $cr.Push()
  try {
    # Saring di sisi Discord: baris pesan selalu ListItem. Jauh lebih ringan daripada semua elemen.
    $isItem = New-Object System.Windows.Automation.PropertyCondition -ArgumentList ([System.Windows.Automation.AutomationElement]::ControlTypeProperty), ([System.Windows.Automation.ControlType]::ListItem)
    $cands = @($Win.FindAll([System.Windows.Automation.TreeScope]::Descendants, $isItem))
    $rowEls = @()
    foreach ($e in $cands) {
      if (([string]$e.Cached.AutomationId).StartsWith('chat-messages-')) { $rowEls += ,$e }
    }
    if ($rowEls.Count -eq 0) { return $null }
    $rowEls = @($rowEls | Select-Object -Last 15)

    $rows = @(); $containers = @()
    foreach ($re in $rowEls) {
      $rid = [string]$re.Cached.AutomationId
      $msgId = $rid.Substring($rid.LastIndexOf('-') + 1)
      $sub = @($re.FindAll([System.Windows.Automation.TreeScope]::Descendants, $all))
      $hasHeader = $false; $tagApp = $false; $author = ''; $cont = @()
      foreach ($s in $sub) {
        $sid = [string]$s.Cached.AutomationId
        # ID harus milik pesan ini. Kutipan reply memuat elemen milik pesan LAIN: kalau tidak
        # dicek, orang yang membalas pesan bot ikut dianggap bot.
        if ($sid -eq "message-username-$msgId") {
          $hasHeader = $true
          foreach ($leaf in @($s.FindAll([System.Windows.Automation.TreeScope]::Descendants, $all))) {
            if (([string]$leaf.Cached.ClassName) -cmatch '(^|\s)username') { $author = [string]$leaf.Cached.Name }
            if (Test-DiscordTag ([string]$leaf.Cached.Name) ([string]$leaf.Cached.ClassName)) { $tagApp = $true }
          }
        } elseif ($sid -eq "message-content-$msgId" -or $sid -eq "message-accessories-$msgId") {
          $cont += ,$s
        }
      }
      $rows += @{ id = $msgId; hasHeader = $hasHeader; tagIsApp = $tagApp; author = $author; fragments = @() }
      $containers += ,$cont
    }

    $flags = @(Resolve-BotFlags $rows)
    $out = @()
    for ($i = 0; $i -lt $flags.Count; $i++) {
      $texts = @()
      if ($flags[$i].isBot) {
        # Teks hanya dibaca dari baris yang sudah dipastikan bot.
        foreach ($c in @($containers[$i])) {
          $leaves = @($c.FindAll([System.Windows.Automation.TreeScope]::Descendants, $all))
          foreach ($l in $leaves) {
            # Hanya elemen teks. Link mengulang isinya sebagai satu nama utuh ("Judul by Artis").
            if ($l.Cached.ControlType -ne [System.Windows.Automation.ControlType]::Text) { continue }
            $t = [string]$l.Cached.Name
            if ($t.Length -gt 0) { $texts += $t }
          }
        }
      }
      $out += @{ id = $flags[$i].id; isBot = $flags[$i].isBot; author = $flags[$i].author; fragments = $texts }
    }
    return ,$out
  } finally {
    $cr.Pop()
  }
}

# Satu pemindaian UIA. Mengembalikan @{ state; messages } dengan state
# no-app | minimized | no-chat | rows.
function Read-DiscordUia {
  $procIds = @{}
  foreach ($p in @(Get-Process -Name 'Discord', 'DiscordPTB', 'DiscordCanary' -ErrorAction SilentlyContinue)) {
    $procIds[[int]$p.Id] = $true
  }
  if ($procIds.Count -eq 0) { return @{ state = 'no-app'; messages = @() } }

  $root = [System.Windows.Automation.AutomationElement]::RootElement
  $cond = New-Object System.Windows.Automation.PropertyCondition -ArgumentList ([System.Windows.Automation.AutomationElement]::ClassNameProperty), 'Chrome_WidgetWin_1'
  $wins = @($root.FindAll([System.Windows.Automation.TreeScope]::Children, $cond))

  $found = $false; $visible = @()
  foreach ($w in $wins) {
    $procNum = [int]$w.Current.ProcessId
    if (-not $procIds.ContainsKey($procNum)) { continue }
    $found = $true
    if (-not (Test-DiscordWindowMinimized $w)) { $visible += ,$w }
  }
  if (-not $found) { return @{ state = 'no-app'; messages = @() } }
  if ($visible.Count -eq 0) { return @{ state = 'minimized'; messages = @() } }

  foreach ($w in $visible) {
    $msgs = Read-DiscordMessages $w
    if ($null -ne $msgs) { return @{ state = 'rows'; messages = $msgs } }
  }
  return @{ state = 'no-chat'; messages = @() }
}

function Get-DiscordKeptTrack {
  param($Prev, [int64]$NowMs)
  if (Test-DiscordTrackExpired $Prev $NowMs) { return $null }
  return $Prev
}

# Satu langkah pemindaian: UIA -> state + track.
function Invoke-DiscordScan {
  param($Sync, $Prev, [int64]$NowMs)
  try {
    $snap = Read-DiscordUia
  } catch {
    return @{ state = 'error'; track = $null }
  }
  if ($snap.state -eq 'no-app') { return @{ state = 'no-app'; track = $null } }
  if ($snap.state -eq 'minimized') {
    return @{ state = 'minimized'; track = (Get-DiscordKeptTrack -Prev $Prev -NowMs $NowMs) }
  }
  if ($snap.state -eq 'no-chat') {
    $st = 'no-chat'
    if (($NowMs - [int64]$Sync.StartedMs) -lt 3000) { $st = 'starting' }
    return @{ state = $st; track = (Get-DiscordKeptTrack -Prev $Prev -NowMs $NowMs) }
  }
  $track = Select-DiscordTrack -Messages $snap.messages -NowMs $NowMs -Prev $Prev
  if ($null -ne $track) { return @{ state = 'ok'; track = $track } }
  return @{ state = 'no-track'; track = $null }
}

# Loop di runspace latar. Jalan hanya saat ada permintaan terbaru (LastAskedTicks).
$DiscordLoop = {
  param($Sync, $ScriptPath)
  try {
    . $ScriptPath
    Initialize-DiscordUia
  } catch {
    $Sync.State = 'error'
    return
  }
  $Sync.StartedMs = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  $prev = $null
  while (-not $Sync.Stop) {
    $idleMs = ([DateTime]::UtcNow.Ticks - [int64]$Sync.LastAskedTicks) / 10000
    if ($idleMs -gt 6000) {
      Start-Sleep -Milliseconds 300
      continue
    }
    $nowMs = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    $r = Invoke-DiscordScan -Sync $Sync -Prev $prev -NowMs $nowMs
    $prev = $r.track
    $Sync.Track = $r.track
    $Sync.State = $r.state
    for ($k = 0; $k -lt 15 -and -not $Sync.Stop; $k++) { Start-Sleep -Milliseconds 200 }
  }
}

# Mulai pembaca di runspace latar (MTA). Dipanggil saat ?discord=1 pertama kali.
function Start-DiscordReader {
  param([string]$ScriptPath)
  $sync = [hashtable]::Synchronized(@{
    Stop = $false; LastAskedTicks = [DateTime]::UtcNow.Ticks
    State = $null; Track = $null; StartedMs = 0
  })
  $rs = [runspacefactory]::CreateRunspace()
  $rs.ApartmentState = 'MTA'
  $rs.Open()
  $ps = [powershell]::Create()
  $ps.Runspace = $rs
  [void]$ps.AddScript($DiscordLoop.ToString()).AddArgument($sync).AddArgument($ScriptPath)
  $handle = $ps.BeginInvoke()
  return @{ Sync = $sync; Runspace = $rs; PowerShell = $ps; Handle = $handle }
}

# Catat bahwa halaman masih meminta, lalu kembalikan snapshot terakhir (tanpa UIA di sini).
function Get-DiscordSnapshot {
  param($Reader)
  $Reader.Sync.LastAskedTicks = [DateTime]::UtcNow.Ticks
  $state = $Reader.Sync.State
  if (-not $state) { $state = 'starting' }
  return @{ state = [string]$state; track = $Reader.Sync.Track }
}

function Stop-DiscordReader {
  param($Reader)
  if ($null -eq $Reader) { return }
  # Beri sinyal berhenti lalu tunggu sebentar. PowerShell.Stop() bisa menggantung, jadi tidak dipakai.
  try { $Reader.Sync.Stop = $true } catch { }
  try {
    $waited = 0
    while (-not $Reader.Handle.IsCompleted -and $waited -lt 3000) {
      Start-Sleep -Milliseconds 100
      $waited += 100
    }
  } catch { }
  try { $Reader.PowerShell.Dispose() } catch { }
  try { $Reader.Runspace.Dispose() } catch { }
}
