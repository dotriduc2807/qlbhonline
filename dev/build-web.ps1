# Builds docs/index.html, the web version for GitHub Pages: the UI in src/Index.html, whose
# server calls go to the Apps Script web app (doPost in src/Code.gs) through web/remote.js.
# The Apps Script URL lives in docs/config.js (window.APP_URL), loaded at runtime.
# Run after changing the app, then commit docs/index.html.
# (ASCII only: Windows PowerShell 5.1 misreads UTF-8 scripts.)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)

$index  = [IO.File]::ReadAllText((Join-Path $root 'src/Index.html'), $utf8)
$remote = [IO.File]::ReadAllText((Join-Path $root 'web/remote.js'), $utf8)

$inject = "<script src=`"config.js`"></script>`n<script>`n$remote`n</script>`n"
$pos = $index.IndexOf('<script>')
if ($pos -lt 0) { throw 'No <script> tag found in Index.html' }
$out = $index.Substring(0, $pos) + $inject + $index.Substring($pos)

$dest = Join-Path $root 'docs/index.html'
[IO.File]::WriteAllText($dest, $out, $utf8)
Write-Output "Built $dest"
