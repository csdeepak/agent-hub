$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$assetDir = Join-Path $PSScriptRoot 'render-assets'
New-Item -ItemType Directory -Path $assetDir -Force | Out-Null
$utf8 = New-Object System.Text.UTF8Encoding($false)
$captions = @(Get-Content -LiteralPath 'captions.txt' -Encoding UTF8 | Where-Object { $_.Trim() })
$filters = @()
$labels = @()
$total = 0
for ($i = 0; $i -lt $captions.Count; $i++) {
    $parts = $captions[$i] -split '\|', 2
    $seconds = [int]$parts[0]
    if ($seconds -le 0 -or $parts.Count -ne 2) { throw 'Invalid caption entry' }
    $total += $seconds
    $lines = @()
    $line = ''
    foreach ($word in ($parts[1] -split '\s+')) {
        if ($line.Length -gt 0 -and ($line.Length + 1 + $word.Length) -gt 42) {
            $lines += $line
            $line = $word
        } elseif ($line.Length -eq 0) { $line = $word }
        else { $line += ' ' + $word }
    }
    if ($line.Length -gt 0) { $lines += $line }
    $filter = "color=c=0x141820:s=1920x1080:r=30:d=$seconds,setsar=1"
    for ($j = 0; $j -lt $lines.Count; $j++) {
        $name = "scene-$i-line-$j.txt"
        [IO.File]::WriteAllText((Join-Path $assetDir $name), $lines[$j], $utf8)
        $y = 540 - (($lines.Count - 1) * 90 / 2) + ($j * 90)
        $filter += ",drawtext=fontfile='C\:/Windows/Fonts/arial.ttf':textfile='render-assets/$name':expansion=none:fontsize=68:fontcolor=white:x=(w-text_w)/2:y=$y-text_h/2"
    }
    $filters += "$filter[v$i]"
    $labels += "[v$i]"
}
if ($total -ne 60) { throw "Expected 60 seconds; got $total" }
$filters += (($labels -join '') + "concat=n=$($captions.Count):v=1:a=0,format=yuv420p[outv]")
[IO.File]::WriteAllText((Join-Path $assetDir 'video.filter'), ($filters -join ";`n"), $utf8)
& (Join-Path $PSScriptRoot 'tools/ffmpeg.exe') -hide_banner -y -filter_complex_threads 2 -filter_complex ($filters -join ';') -map '[outv]' -r 30 -c:v libx264 -threads 4 -preset fast -crf 20 -pix_fmt yuv420p -an -movflags +faststart video.mp4
if ($LASTEXITCODE -ne 0) { throw "FFmpeg failed: $LASTEXITCODE" }
