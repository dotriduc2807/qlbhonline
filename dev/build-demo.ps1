# Builds docs/demo.html for GitHub Pages: the offline preview (src/Index.html + src/Code.gs
# on in-memory sample data from dev/shim.js) plus a small "demo" banner (dev/demo-banner.html).
# Run after changing the app, then commit docs/demo.html.
# (ASCII only: Windows PowerShell 5.1 misreads UTF-8 scripts.)
$ErrorActionPreference = 'Stop'
& (Join-Path $PSScriptRoot 'build-preview.ps1') | Out-Null
$root = Split-Path -Parent $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)

$html   = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'preview.html'), $utf8)
$banner = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'demo-banner.html'), $utf8)

$pos = $html.LastIndexOf('</body>')
if ($pos -lt 0) { throw 'No </body> tag found in preview.html' }
$out = $html.Substring(0, $pos) + $banner + $html.Substring($pos)

$docs = Join-Path $root 'docs'
if (-not (Test-Path $docs)) { New-Item -ItemType Directory -Path $docs | Out-Null }
$dest = Join-Path $docs 'demo.html'
[IO.File]::WriteAllText($dest, $out, $utf8)
Write-Output "Built $dest"
