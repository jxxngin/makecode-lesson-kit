// 슬라이드 페이지(학생용·선생님용)로 PPT 두 개를 만든다.
// node build-pptx.mjs <학생용.html> <선생님용.html> <출력 이름(확장자 없이, 예: ../부록1-라디오로두대연결하기)>
// → <출력>-학생용.pptx, <출력>-선생님용.pptx (글꼴 포함 저장: Do Hyeon·Noto Sans KR이 이 PC에 설치돼 있어야 한다).  확인용 그림: .work/px/<이름>-*/ 와 PowerPoint 내보내기(.work/pptpng.ps1)
import { execFileSync } from "node:child_process";
import { basename } from "node:path";
const [st, te, out] = process.argv.slice(2);
const site = execFileSync("pip", ["show", "pillow"]).toString().match(/Location: (.*)/)[1].trim();
for (const [html, kind, mode] of [[st, "학생용", "student"], [te, "선생님용", "teacher"]]) {
  const dir = `.work/px/${basename(out)}-${mode}`;
  execFileSync("node", ["pptx-extract.mjs", html, dir], { stdio: "inherit" });
  execFileSync("python", ["-I", "make-pptx.py", dir, `${out}-${kind}.pptx`, mode, site], { stdio: "inherit" });
  execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "embed-fonts.ps1", `${out}-${kind}.pptx`], { stdio: "inherit" });
}
