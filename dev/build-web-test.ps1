# Builds dev/web-test.html: the web version (src/Index.html + web/remote.js) talking to a fake
# Apps Script: src/Code.gs running in the same page on the sample data of dev/shim.js, reached
# through a fetch() stand-in that calls doPost. Serve the dev folder on 127.0.0.1 (localStorage
# needs http), then open web-test.html. Sample emails: see __seed in dev/shim.js.
# (ASCII only: Windows PowerShell 5.1 misreads UTF-8 scripts.)
$ErrorActionPreference = 'Stop'
& (Join-Path $PSScriptRoot 'build-preview.ps1') | Out-Null
$root = Split-Path -Parent $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)

$html   = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'preview.html'), $utf8)
$remote = [IO.File]::ReadAllText((Join-Path $root 'web/remote.js'), $utf8)

$fake = @'
<script>
window.APP_URL = 'https://script.google.com/macros/s/TEST/exec';
window.__calls = [];
(function () {
  var realFetch = window.fetch;
  window.fetch = function (url, init) {
    if (String(url).indexOf(window.APP_URL) !== 0) return realFetch.apply(this, arguments);
    window.__calls.push(JSON.parse(init.body));
    return new Promise(function (resolve) {
      setTimeout(function () {
        // Mỗi yêu cầu là một lần chạy Apps Script mới
        var text = doPost({ postData: { contents: init.body } }).getContent();
        resolve(new Response(text, { status: 200, headers: { 'Content-Type': 'application/json' } }));
      }, Number(localStorage.getItem('test.delay')) || 100);
    });
  };
})();
</script>
'@

$marker = "__seed();`n</script>`n"
$pos = $html.IndexOf($marker)
if ($pos -lt 0) { throw 'Seed marker not found in preview.html' }
$pos += $marker.Length
$out = $html.Substring(0, $pos) + $fake + "`n<script>`n$remote`n</script>`n" + $html.Substring($pos)

$dest = Join-Path $PSScriptRoot 'web-test.html'
[IO.File]::WriteAllText($dest, $out, $utf8)
Write-Output "Built $dest"
