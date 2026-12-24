# Tes untuk bin/lyricam.ps1: proses mana yang boleh dimatikan oleh stop/restart.
# Jalankan: powershell -NoProfile -ExecutionPolicy Bypass -File test/lyricam-command.tests.ps1
# Semua proses di sini palsu. Tidak ada proses asli yang dimatikan.
# Exit code 1 kalau ada yang gagal.

$ErrorActionPreference = 'Stop'
$scriptPath = Join-Path (Split-Path -Parent $PSScriptRoot) 'bin\lyricam.ps1'
$script:Failures = 0
$script:Passes = 0

function Assert-Eq([string]$Name, $Expected, $Actual) {
  if ([string]$Expected -ceq [string]$Actual) { $script:Passes++; Write-Host "ok: $Name" }
  else { $script:Failures++; Write-Host "FAIL: $Name (harusnya '$Expected', dapat '$Actual')" -ForegroundColor Red }
}

# Ambil fungsinya saja, supaya perintah lyricam tidak ikut jalan.
$tokens = $null; $errs = $null
$ast = [System.Management.Automation.Language.Parser]::ParseFile($scriptPath, [ref]$tokens, [ref]$errs)
Assert-Eq 'parser: lyricam.ps1 tanpa error' 0 @($errs).Count
foreach ($fn in $ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $false)) {
  . ([scriptblock]::Create($fn.Extent.Text))
}
$WebPort = 8770
$HelperPort = 8771

# Pengganti palsu untuk perintah yang menyentuh sistem.
$script:Procs = @()
$script:Open = @()
$script:IsLyricCam = $true
$script:Killed = @()
function Get-CimInstance($ClassName, $Filter) {
  $name = if ($Filter -match 'python') { 'python*' } else { 'powershell.exe' }
  $script:Procs | Where-Object { $_.Name -like $name }
}
function Stop-Process { param($Id, [switch]$Force, $ErrorAction) $script:Killed += $Id }
function Test-Port([int]$Port) { return $script:Open -contains $Port }
function Wait-Port([int]$Port, [bool]$Open) { return $true }
function Test-IsLyricCam { return $script:IsLyricCam }
function New-Proc([int]$Id, [string]$Name, [string]$Cmd) { [pscustomobject]@{ ProcessId = $Id; Name = $Name; CommandLine = $Cmd } }

$ps = '"C:\WINDOWS\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass'
$script:Procs = @(
  (New-Proc 1 'python.exe' '"C:\Python\python.exe" -m http.server 8770 --bind 127.0.0.1 -d "C:\my apps\lyricam"'),
  (New-Proc 2 'python.exe' 'python -m http.server 8799'),
  (New-Proc 3 'python.exe' 'python -m http.server 87700'),
  (New-Proc 4 'python.exe' 'python app.py'),
  (New-Proc 11 'powershell.exe' "$ps -WindowStyle Hidden -File `"C:\my apps\lyricam\bridge\lyricam-bridge.ps1`""),
  (New-Proc 12 'powershell.exe' 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File lyricam-bridge.ps1'),
  (New-Proc 13 'powershell.exe' "$ps -File `"C:\lyricam\bridge\lyricam-bridge.ps1`" -Port 8772"),
  (New-Proc 14 'powershell.exe' "$ps -File C:\tools\lint.ps1 lyricam-bridge.ps1"),
  (New-Proc 15 'powershell.exe' "$ps -Command echo -File lyricam-bridge.ps1"),
  (New-Proc 16 'powershell.exe' "$ps -File C:\tools\backup.ps1"),
  (New-Proc 17 'powershell.exe' $null)
)

$script:Open = @(8770, 8771)
Stop-LyricCam
Assert-Eq 'stop: hanya web dan helper LyricCam' '1 11 12' ($script:Killed -join ' ')

$script:Killed = @(); $script:IsLyricCam = $false
Stop-LyricCam -WarningAction SilentlyContinue 3>$null
Assert-Eq 'stop: situs lain di port 8770 dibiarkan' '11 12' ($script:Killed -join ' ')

$script:Killed = @(); $script:Procs = @(); $script:Open = @()
Stop-LyricCam
Assert-Eq 'stop: tidak ada yang jalan -> tidak error' '' ($script:Killed -join ' ')

Write-Host ''
Write-Host ("Hasil: {0} ok, {1} gagal" -f $script:Passes, $script:Failures)
if ($script:Failures -gt 0) { exit 1 }
exit 0
