# Builds dev/preview.html: the UI in src/Index.html plus the backend in src/Code.gs,
# running on in-memory sample data (dev/shim.js). Open the result in a browser to try
# the app without Google. (ASCII only: Windows PowerShell 5.1 misreads UTF-8 scripts.)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)

$index = [IO.File]::ReadAllText((Join-Path $root 'src/Index.html'), $utf8)
$shim  = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'shim.js'), $utf8)
$code  = [IO.File]::ReadAllText((Join-Path $root 'src/Code.gs'), $utf8)

$inject = "<script>`n$shim`n</script>`n<script>`n$code`n__seed();`n</script>`n"
$pos = $index.IndexOf('<script>')
if ($pos -lt 0) { throw 'No <script> tag found in Index.html' }
$out = $index.Substring(0, $pos) + $inject + $index.Substring($pos)

$dest = Join-Path $PSScriptRoot 'preview.html'
[IO.File]::WriteAllText($dest, $out, $utf8)
Write-Output "Built $dest"
