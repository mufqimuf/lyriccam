' Jalankan helper LyricCam tanpa jendela (dipakai untuk autostart saat login).
Dim dir
dir = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
CreateObject("WScript.Shell").Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & dir & "\lyricam-bridge.ps1""", 0, False
