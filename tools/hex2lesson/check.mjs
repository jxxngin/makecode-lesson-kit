// 교안 점검: 설계 가이드의 규칙을 지켰는지, 결과물이 다 있는지 본다. 문제가 있으면 끝 코드 1.
// node hex2lesson/check.mjs <단원 폴더>
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
const dir = resolve(process.argv[2]);
const L = JSON.parse(readFileSync(join(dir, "lesson.json"), "utf8"));
const errs = [], warns = [];
const E = m => errs.push(m), W = m => warns.push(m);
const txt = JSON.stringify(L);
// 1) 고쳐야 할 초안 글
if (/TODO/.test(txt)) E(`TODO가 ${txt.split("TODO").length - 1}곳 남아 있어요 (lead, 새 블록 설명, 목표 등).`);
if (L.draft) W("draft: true — 글을 다듬은 뒤 false로 바꿔요.");
if (!L.no) W("no(차시 번호)가 비어 있어요.");
// 2) 단계 규칙 (가이드 2장)
const steps = L.steps.filter(s => !s.final);
if (steps.length < 4 || steps.length > 10) W(`만들기 단계가 ${steps.length}개예요. 4~10개를 권해요.`);
if (!L.steps.some(s => s.final)) E("마지막 '완성하고 다듬기' 단계가 없어요.");
for (const s of L.steps) {
  const t = `${s.n}단계`;
  if (!s.title || s.title.length < 8) E(`${t}: 제목이 너무 짧아요(주어와 할 일을 넣어 길게).`);
  if (s.title && s.title.length > 40) W(`${t}: 제목이 40자를 넘어요.`);
  if (!s.final && !(s.goals || []).length) E(`${t}: 목표가 없어요.`);
  if ((s.goals || []).length > 5) W(`${t}: 목표가 ${s.goals.length}줄이에요. 5줄 이하로 줄이거나 단계를 나눠요.`);
  if ((s.newBlocks || []).length > 3) W(`${t}: 새 블록이 ${s.newBlocks.length}개예요. 3개 이하로.`);
  for (const b of s.newBlocks || []) if (!/블록이에요\.$|이에요\.$|예요\.$/.test(b.d)) W(`${t}: 새 블록 설명 "${b.d}"는 "~하는 블록이에요."로 끝나야 해요.`);
  if (!s.final && !(s.adds || []).length) W(`${t}: 이 단계에서 더하는 블록(adds)이 없어요. 생각해 보기 단계라면 ask를 써요.`);
  for (const z of s.quiz ? [].concat(s.quiz) : []) if (!z.q || !z.why || !(z.choices || []).length || !(z.answer >= 1 && z.answer <= z.choices.length)) E(`${t}: 퀴즈에는 q, choices, answer(1부터), why가 모두 있어야 해요.`);
  const lv = Object.values(s.levels || {});
  if (lv.some(v => ![0, 1, 2].includes(v))) E(`${t}: 공개도(levels)는 0, 1, 2만 써요.`);
}
// 같은 블록이 두 번 새 블록으로 나오면 안 됨
const seenNb = {};
for (const s of L.steps) for (const b of s.newBlocks || []) { if (seenNb[b.key]) W(`${b.key}가 ${seenNb[b.key]}단계와 ${s.n}단계에서 모두 새 블록이에요.`); seenNb[b.key] = s.n; }
// 3) 결과물
const need = ["specs.json", "blocks.json", "src.html", "student.html", "teacher.html", "page.html"];
for (const f of need) if (!existsSync(join(dir, f))) E(`${f}가 없어요 — build.mjs를 돌려요.`);
if (existsSync(join(dir, "raw.json")) && /typescript_(statement|expression)/.test(readFileSync(join(dir, "raw.json"), "utf8"))) E("블록으로 바뀌지 않은 코드(회색 typescript 블록)가 있어요. blocks-sheet.png를 보고 blocks-ko.mjs의 chip이나 선언을 고쳐요.");
if (!existsSync(join(dir, "pv", "pv.json"))) W("미리보기(pv/pv.json)가 없어요 — preview.mjs를 돌려요.");
else if (!JSON.parse(readFileSync(join(dir, "pv", "pv.json"), "utf8")).shots.length) W("미리보기 GIF가 없어요.");
const ppt = readdirSync(dir).filter(f => /\.pptx$/.test(f));
if (ppt.length < 2) E("PPT(학생용·선생님용)가 없어요.");
console.log(`점검 ${dir}\n  오류 ${errs.length}개, 확인할 것 ${warns.length}개`);
for (const m of errs) console.log("  ✗ " + m);
for (const m of warns) console.log("  △ " + m);
process.exit(errs.length ? 1 : 0);
