# PowerPoint로 열어 "글꼴 포함"으로 다시 저장한다(Do Hyeon, Noto Sans KR이 없는 PC에서도 같은 모양).
param([string]$pptx)
$full = (Resolve-Path $pptx).Path; $tmp = [IO.Path]::Combine([IO.Path]::GetDirectoryName($full), "embed-tmp.pptx")
$pp = New-Object -ComObject PowerPoint.Application
$p = $pp.Presentations.Open($full, $false, $false, $false)
$p.SaveAs($tmp, 24, -1); $p.Close(); $pp.Quit()
Move-Item -Force $tmp $full; "embedded $full"
