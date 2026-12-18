# Builds docs/index.html, the web version for GitHub Pages: src/Index.html + src/Code.gs running
# in the browser on top of web/web-shim.js (Google sign-in + Google Sheets/Drive REST API).
# Settings (OAuth client ID, API key) live in docs/config.js, loaded at runtime.
# Run after changing the app, then commit docs/index.html.
# (ASCII only: Windows PowerShell 5.1 misreads UTF-8 scripts.)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)

$index = [IO.File]::ReadAllText((Join-Path $root 'src/Index.html'), $utf8)
$shim  = [IO.File]::ReadAllText((Join-Path $root 'web/web-shim.js'), $utf8)
$code  = [IO.File]::ReadAllText((Join-Path $root 'src/Code.gs'), $utf8)

$inject = "<script src=`"config.js`"></script>`n" +
  "<script>`n$shim`n</script>`n" +
  "<script>`n$code`n</script>`n" +
  "<script src=`"https://accounts.google.com/gsi/client`" async defer onload=`"QLBH._gisLoaded()`"></script>`n"
$pos = $index.IndexOf('<script>')
if ($pos -lt 0) { throw 'No <script> tag found in Index.html' }
$out = $index.Substring(0, $pos) + $inject + $index.Substring($pos)

$dest = Join-Path $root 'docs/index.html'
[IO.File]::WriteAllText($dest, $out, $utf8)
Write-Output "Built $dest"
