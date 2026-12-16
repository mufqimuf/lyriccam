# Setup sekali (butuh admin):
# 1. Shortcut OBS di Start Menu dibuka dengan --enable-media-stream (izin kamera untuk Browser Source).
# 2. Helper LyricCam jalan otomatis (tanpa jendela) setiap kali user ini login.
# Batalkan: hapus task "LyricCam Bridge" di Task Scheduler, dan hapus argumen dari shortcut OBS.
param([string]$User = "$env:USERDOMAIN\$env:USERNAME")
$ErrorActionPreference = 'Stop'

$sh = New-Object -ComObject WScript.Shell
foreach ($p in "$env:ProgramData\Microsoft\Windows\Start Menu\Programs\OBS Studio.lnk", "$env:PUBLIC\Desktop\OBS Studio.lnk") {
  if (Test-Path $p) { $l = $sh.CreateShortcut($p); $l.Arguments = '--enable-media-stream'; $l.Save(); "Shortcut OBS: $p" }
}

$vbs = Join-Path $PSScriptRoot 'start-bridge-hidden.vbs'
$action = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument "`"$vbs`""
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $User
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero)
$principal = New-ScheduledTaskPrincipal -UserId $User -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName 'LyricCam Bridge' -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
"Task 'LyricCam Bridge' dibuat untuk $User"
