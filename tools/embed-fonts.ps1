# PowerPoint로 열어 "글꼴 포함"으로 다시 저장한다(Do Hyeon, Noto Sans KR이 없는 PC에서도 같은 모양).
# 임시 파일 이름을 문서마다 다르게 하고, 저장에 실패하면 원래 파일을 건드리지 않는다.
# 바로 앞 문서를 저장한 PowerPoint가 닫히는 중이면 거절당하므로, 잠깐 기다렸다가 다시 한다.
param([string]$pptx)
$ErrorActionPreference = "Stop"
$full = (Resolve-Path $pptx).Path
for ($try = 1; ; $try++) {
  $tmp = [IO.Path]::Combine([IO.Path]::GetTempPath(), "embed-" + [Guid]::NewGuid().ToString("N") + ".pptx"); $pp = $null; $p = $null
  try {
    $pp = New-Object -ComObject PowerPoint.Application
    $p = $pp.Presentations.Open($full, $true, $false, $false)
    $p.SaveAs($tmp, 24, -1)
    $p.Close(); $p = $null
    Move-Item -Force $tmp $full
    "embedded $full"; break
  } catch {
    if ($try -ge 4) { throw }
    Start-Sleep -Seconds (2 * $try)
  } finally {
    if ($p) { try { $p.Close() } catch {} }
    if ($pp) { try { if ($pp.Presentations.Count -eq 0) { $pp.Quit() } } catch {} }
  }
}
