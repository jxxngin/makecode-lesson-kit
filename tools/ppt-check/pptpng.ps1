param([string]$pptx,[string]$outdir)
New-Item -ItemType Directory -Force $outdir | Out-Null
$pp = New-Object -ComObject PowerPoint.Application
$p = $pp.Presentations.Open((Resolve-Path $pptx).Path, $true, $false, $false)
$i = 0; foreach ($s in $p.Slides) { $i++; $s.Export((Join-Path (Resolve-Path $outdir).Path ("s{0:D2}.png" -f $i)), "PNG", 1600, 900) }
$p.Close(); $pp.Quit(); "exported $i"
