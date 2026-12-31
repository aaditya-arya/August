param(
  [string]$CaptureUrl = "http://localhost:3000/capture",
  [string]$ProfileDirectory = "Default",
  [string]$Hotkey = "CTRL+ALT+8",
  [string]$ShortcutName = "August Quick Capture",
  [switch]$DryRun
)

$ErrorActionPreference = "Stop"

# Validate trusted local/https capture URL only
$uri = [Uri]$CaptureUrl
if ($uri.Scheme -notin @("http", "https") -or -not $uri.AbsolutePath.StartsWith("/capture")) {
  throw "CaptureUrl must be an http(s) URL pointing to /capture."
}

$chromeCandidates = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LocalAppData\Google\Chrome\Application\chrome.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
)

$browserExe = $chromeCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browserExe) {
  throw "Could not find Chrome or Edge installed in standard Windows paths."
}

$args = "--profile-directory=`"$ProfileDirectory`" --app=`"$CaptureUrl`" --window-size=560,278"
$startMenuDir = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs"
$desktopDir = [Environment]::GetFolderPath("Desktop")
$targets = @(
  (Join-Path $startMenuDir "$ShortcutName.lnk"),
  (Join-Path $desktopDir "$ShortcutName.lnk")
)

if ($DryRun) {
  Write-Output "DRY RUN — Browser: $browserExe"
  Write-Output "DRY RUN — Arguments: $args"
  Write-Output "DRY RUN — Hotkey: $Hotkey"
  Write-Output "DRY RUN — Targets: $($targets -join ', ')"
  exit 0
}

$wsh = New-Object -ComObject WScript.Shell
foreach ($lnkPath in $targets) {
  $shortcut = $wsh.CreateShortcut($lnkPath)
  $shortcut.TargetPath = $browserExe
  $shortcut.Arguments = $args
  $shortcut.Description = "Launch August Quick Capture ($CaptureUrl)"
  if ($Hotkey) {
    $shortcut.Hotkey = $Hotkey
  }
  $shortcut.Save()
  Write-Output "Created: $lnkPath (Hotkey: $Hotkey)"
}
Write-Output "Done. Right-click '$ShortcutName' to Pin to taskbar, or press $Hotkey (even when Chrome is closed)."
