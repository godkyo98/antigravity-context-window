param(
  [int]$Port = 47890
)

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$serverJs = Join-Path $scriptDir 'sidecars\context-window\main.mjs'
$healthUrl = "http://127.0.0.1:$Port/api/health"
$miniUrl = "http://127.0.0.1:$Port/mini"

function Test-ServerReady {
  try {
    $res = Invoke-RestMethod -Uri $healthUrl -TimeoutSec 1
    return [bool]$res.ok
  } catch {
    return $false
  }
}

if (-not (Test-ServerReady)) {
  $nodeExe = (Get-Command node -ErrorAction SilentlyContinue).Source
  if (-not $nodeExe) { $nodeExe = 'node' }
  Start-Process -FilePath $nodeExe -ArgumentList @($serverJs, "--port=$Port") -WindowStyle Hidden
  for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Milliseconds 150
    if (Test-ServerReady) { break }
  }
}

$edgePaths = @(
  (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'),
  (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe'),
  (Join-Path $env:LOCALAPPDATA 'Microsoft\Edge\Application\msedge.exe'),
  (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'),
  (Join-Path ${env:ProgramFiles(x86)} 'Google\Chrome\Application\chrome.exe')
)
$browser = $edgePaths | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
$profileDir = Join-Path $env:LOCALAPPDATA 'AntigravityContextMini'

if ($browser) {
  Start-Process -FilePath $browser -ArgumentList @(
    "--app=$miniUrl",
    "--new-window",
    "--no-first-run",
    "--no-default-browser-check",
    "--window-size=520,116",
    "--window-position=24,24",
    "--user-data-dir=$profileDir"
  )
} else {
  Start-Process $miniUrl
}
