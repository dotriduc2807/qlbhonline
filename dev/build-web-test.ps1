# Builds dev/web-test.html: docs/index.html (the web version) with Google replaced by the
# in-browser fake in dev/mock-google.js, to try sign-in and Sheets reads/writes without Google.
# Serve the dev folder on 127.0.0.1 (localStorage needs http), then open web-test.html.
# (ASCII only: Windows PowerShell 5.1 misreads UTF-8 scripts.)
$ErrorActionPreference = 'Stop'
& (Join-Path $PSScriptRoot 'build-web.ps1') | Out-Null
$root = Split-Path -Parent $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)

$html = [IO.File]::ReadAllText((Join-Path $root 'docs/index.html'), $utf8)
$mock = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'mock-google.js'), $utf8)

$cfg = "<script>`n$mock`n</script>`n<script>window.QLBH_CONFIG = { clientId: 'test-client', apiKey: 'test-key' };</script>"
$html = $html.Replace('<script src="config.js"></script>', $cfg)
$html = $html.Replace('<script src="https://accounts.google.com/gsi/client" async defer onload="QLBH._gisLoaded()"></script>', '')

$dest = Join-Path $PSScriptRoot 'web-test.html'
[IO.File]::WriteAllText($dest, $html, $utf8)
Write-Output "Built $dest"
