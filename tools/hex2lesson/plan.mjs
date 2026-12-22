// hex 하나로 교안 설계 파일(lesson.json) 초안을 만든다.
// node hex2lesson/plan.mjs <예제.hex> <단원 폴더> [--course <course.json>] [--no "1차시"] [--force]
//   단원 폴더/project/ 에 예제 프로젝트를 풀고, lesson.json 을 쓴다 (이미 있으면 --force 없이는 덮지 않음).
// 규칙은 교안-설계-가이드.md 2~3장: 단계 나누기, 공개도(0 보여 주기, 1 값 가리기, 2 블록 가리기).
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, copyFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, basename, dirname, resolve } from "node:path";
import { parseMain } from "./parse.mjs";
import { dict, argsOf, extNote } from "./blocks-ko.mjs";
import { fileURLToPath } from "node:url";

const argv = process.argv.slice(2);
const opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const [hex, dir] = argv.filter((a, i) => !a.startsWith("--") && !(i > 0 && argv[i - 1].startsWith("--") && argv[i - 1] !== "--force"));
if (!hex || !dir) { console.error("쓰는 법: node hex2lesson/plan.mjs <예제.hex> <단원 폴더> [--course course.json] [--no 1차시] [--force]"); process.exit(1); }
mkdirSync(dir, { recursive: true });
const out = join(dir, "lesson.json");
if (existsSync(out) && !argv.includes("--force")) { console.error("이미 있음: " + out + " (덮으려면 --force)"); process.exit(1); }

// 1) hex 풀기 (tools/extract.py)
const tmpIn = join(dir, ".hex-in"), tmpOut = join(dir, ".hex-out"); mkdirSync(tmpIn, { recursive: true });
copyFileSync(hex, join(tmpIn, "game.hex"));
execFileSync("python", [join(dirname(fileURLToPath(import.meta.url)), "..", "extract.py"), tmpIn, tmpOut], { stdio: "pipe" });
const proj = join(dir, "project"); mkdirSync(proj, { recursive: true });
for (const f of readdirSync(join(tmpOut, "game"))) copyFileSync(join(tmpOut, "game", f), join(proj, f));
const header = JSON.parse(readFileSync(join(proj, "_header.json"), "utf8"));
const P = parseMain(readFileSync(join(proj, "main.ts"), "utf8"));

// 2) 블록 사용 기록: 과정(course.json)에서 이 단원보다 앞 단원들이 쓴 블록
const seen = {};
const course = opt("--course");
if (course) {
  const C = JSON.parse(readFileSync(course, "utf8")); const me = resolve(dir);
  for (const l of C.lessons) { const d = resolve(dirname(course), l.dir); if (d === me) break;
    const lj = join(d, "lesson.json"); if (!existsSync(lj)) { console.warn("앞 단원 설계 파일 없음(건너뜀): " + lj); continue; }
    for (const [k, n] of Object.entries(JSON.parse(readFileSync(lj, "utf8")).uses || {})) seen[k] = (seen[k] || 0) + n; }
}
const progress = course ? (() => { const C = JSON.parse(readFileSync(course, "utf8")); const i = C.lessons.findIndex(l => resolve(dirname(course), l.dir) === resolve(dir)); return C.lessons.length > 1 && i >= 0 ? i / (C.lessons.length - 1) : 0; })() : 0;
const SHIFT = progress >= 2 / 3 ? 1 : 0;   // 과정 뒤쪽 1/3은 한 단계 더 가린다

// 3) 시작하면 블록을 묶음으로
const cls = s => {
  if (["game.showLongText", "game.splash", "game.setDialogFrame"].includes(s.key)) return "text";
  if (["scene.setBackgroundImage", "scene.setBackgroundColor", "tiles.setCurrentTilemap", "scroller.scrollBackgroundWithSpeed", "effects.startScreenEffect"].includes(s.key)) return "scene";
  if (/^info\./.test(s.key)) return "info";
  if (s.key === "for") return "loop";
  if (s.key === "music.play") return "sound";
  return "sprite";
};
const groups = [];
P.start.forEach((s, i) => {
  const c = cls(s); const last = groups[groups.length - 1];
  const v = s.assign && /^sprites\.create/.test(s.key) ? s.assign : s.target;
  if (c === "sprite") {
    if (s.assign && /^sprites\.create/.test(s.key)) { groups.push({ type: "sprite", v, idx: [i] }); return; }
    const g = [...groups].reverse().find(g => g.type === "sprite" && g.v === v);
    if (g && g === last) { g.idx.push(i); return; }
    if (g && last && last.type !== "sprite") { g.idx.push(i); return; }
    if (last) { last.idx.push(i); return; }
    groups.push({ type: "sprite", v, idx: [i] }); return;
  }
  if (c === "sound" && last) { last.idx.push(i); return; }
  if (last && last.type === c && c !== "loop") { last.idx.push(i); return; }
  groups.push({ type: c, idx: [i] });
});
// 한 문장짜리 배경 묶음은 다음 묶음과 합친다
for (let i = groups.length - 2; i >= 0; i--) if (groups[i].type === "scene" && groups[i].idx.length === 1 && groups[i + 1].type !== "info") { groups[i + 1].idx.unshift(...groups[i].idx); groups[i + 1].pre = "scene"; groups.splice(i, 1); }

// 4) 이벤트 순서: 조작 → 시간마다 → 닿으면 → 버튼 행동 → 점수·시간 규칙
const rank = e => {
  if (e.key === "controller.onEvent") return /\.(A|B)\./.test(e.head) ? 3 : 1;
  if (/^game\.onUpdate/.test(e.key)) return 2;
  if (/onOverlap/.test(e.key)) return 4;
  if (/^info\.on/.test(e.key)) return 6;
  return 5;
};
const evs = P.events.map((e, i) => ({ e, i, r: rank(e) })).sort((a, b) => a.r - b.r || a.i - b.i);
const evSteps = [];
for (const x of evs) {
  const prev = evSteps[evSteps.length - 1];
  const sig = x.e.key + "|" + x.e.body.map(b => b.key).join(",");
  if (prev && prev.sig === sig) { prev.ev.push(x.i); continue; }   // 왼쪽·오른쪽처럼 같은 모양 → 한 단계
  evSteps.push({ type: "event", ev: [x.i], sig, r: x.r });
}

// 5) 단계 순서: 시작하면 묶음(info 묶음 빼고) → 이벤트 → info 묶음은 점수·시간 규칙 이벤트 앞
const startSteps = groups.filter(g => g.type !== "info").map(g => ({ ...g, gtype: g.type, type: "start" }));
const infoSteps = groups.filter(g => g.type === "info").map(g => ({ ...g, gtype: g.type, type: "start" }));
const firstRule = evSteps.findIndex(s => s.r === 6);
const seq = [...startSteps, ...(firstRule < 0 ? [...evSteps, ...infoSteps] : [...evSteps.slice(0, firstRule), ...infoSteps, ...evSteps.slice(firstRule)])];
// 너무 많으면(10개 넘게) 같은 종류의 이웃 이벤트 단계를 합친다
while (seq.length > 10) {
  let k = -1; for (let i = 0; i < seq.length - 1; i++) if (seq[i].type === "event" && seq[i + 1].type === "event" && seq[i].r === seq[i + 1].r) { k = i; break; }
  if (k < 0) for (let i = 0; i < seq.length - 1; i++) if (seq[i].type === seq[i + 1].type) { k = i; break; }
  if (k < 0) break;
  const a = seq[k], b = seq[k + 1];
  if (a.type === "event") a.ev.push(...b.ev); else a.idx.push(...b.idx);
  seq.splice(k + 1, 1);
}

// 6) 공개도와 새 블록
const cnt = k => seen[k] || 0;
// 공개도: 처음·두 번째 사용은 1(값 가리기, 블록은 보임), 세 번째부터 2(블록 가리기). 과정 뒤쪽은 한 단계 더.
// 값이 없는 블록(카메라 따라가기 등)은 1이어도 그대로 보인다.
const level = st => { const c = cnt(st.key); let L = c <= 1 ? 1 : 2; if (c >= 1) L = Math.min(2, L + SHIFT); return L; };
const uses = {};
const markUse = keys => { for (const k of new Set(keys)) { seen[k] = cnt(k) + 1; uses[k] = (uses[k] || 0) + 1; } };
const ref = (type, i, j) => type === "start" ? `start:${i}` : `ev:${i}` + (j != null ? `.${j}` : "");
const chipOf = (k, st) => { const d = dict(k) || {}; return { key: k, d: d.d || "TODO: ~하는 블록이에요.", code: d.chip || (st && st.key === k ? st.text : null), qimg: d.chipQimg || 0, qimgCls: d.chipQimgCls }; };
const goalOf = st => { const d = dict(st.key); try { return d && d.goal ? d.goal(st, argsOf(st.text)) : `TODO: ${st.key}`; } catch { return `TODO: ${st.key}`; } };
const actOf = st => { const d = dict(st.key); try { return d && d.act ? d.act(st, argsOf(st.text)) : null; } catch { return null; } };
const steps = [];
for (const s of seq) {
  const step = { title: "", goals: [], ask: "", newBlocks: [], adds: [], levels: {} };
  const newKeys = [];
  const consider = (st, r) => {
    step.levels[r] = level(st);
    for (const k of st.keys.length ? st.keys : [st.key]) if (cnt(k) === 0 && !newKeys.includes(k)) newKeys.push(k);
    if (st.children) st.children.forEach((c, j) => consider(c, r + "/" + j));
  };
  if (s.type === "start") {
    for (const i of s.idx) { const st = P.start[i]; step.adds.push(ref("start", i)); consider(st, ref("start", i)); step.goals.push(goalOf(st)); }
    const sts = s.idx.map(i => P.start[i]);
    const acts = [...new Set(sts.map(actOf).filter(Boolean))];
    step.title = s.type === "start" && s.v && sts.some(x => x.assign === s.v)
      ? `${s.v} 스프라이트를 만들고 ${acts.filter(a => !/스프라이트 만들기/.test(a)).slice(0, 2).join("·") || "화면에 놓기"}`
      : (s.type === "start" && cls(sts[0]) === "text" ? "게임을 시작할 때 안내 글 보여 주기" : `게임을 시작할 때 ${acts.slice(0, 3).join("·")}`);
    for (const st of sts) markUse(st.keys.length ? st.keys : [st.key]);
  } else {
    const e0 = P.events[s.ev[0]]; const d = dict(e0.key) || {};
    for (const i of s.ev) { const e = P.events[i]; step.adds.push(ref("ev", i)); step.levels[ref("ev", i)] = level(e);
      if (cnt(e.key) === 0 && !newKeys.includes(e.key)) newKeys.push(e.key);
      for (const k of argsOf(e.text).flatMap(a => (a.match(/\b(randint|tiles\.\w+|info\.\w+)\b/g) || []))) if (cnt(k) === 0 && !newKeys.includes(k)) newKeys.push(k);
      e.body.forEach((b, j) => consider(b, ref("ev", i, j))); }
    const head = (() => { try { return d.head ? d.head(argsOf(e0.text), e0) : e0.key; } catch { return e0.key; } })();
    const acts = [...new Set(e0.body.map(actOf).filter(Boolean))];
    step.title = `${head} ${acts.slice(0, 2).join("·") || "할 일 정하기"}`;
    step.goals.push(`${head}:`);
    for (const b of e0.body) step.goals.push(goalOf(b));
    if (s.ev.length > 1) step.goals.push(`나머지 ${s.ev.length - 1}개도 같은 방법으로 만들기`);
    for (const i of s.ev) { const e = P.events[i]; markUse([e.key, ...e.body.flatMap(b => b.keys.length ? b.keys : [b.key])]); }
  }
  step.newBlocks = newKeys.filter(k => dict(k) && dict(k).d && !["compare", "music.stringPlayable", "music.melodyPlayable", "animation.animationPresets", "tiles.locationOfSprite"].includes(k))
    .map(k => { const st = [...step.adds].map(r => r.startsWith("start") ? P.start[+r.slice(6)] : null).find(x => x && x.key === k); return chipOf(k, st); })
    .filter(c => c.code).slice(0, 3);
  const notes = [...new Set(newKeys.map(extNote).filter(Boolean))];   // 확장 기능 블록 안내
  if (notes.length) step.note = notes.join(" ");
  steps.push(step);
}
steps.push({ title: "완성한 게임을 처음부터 해 보고 숫자를 바꿔 난이도 맞추기", goals: ["처음부터 실행해서 앞 단계가 모두 되는지 확인하기", "도전: 속도·시간·점수 같은 숫자를 바꿔 알맞게 어렵게 만들기"], ask: "", newBlocks: [], adds: [], levels: {}, final: true });

const lesson = {
  draft: true,
  title: header.name || basename(hex, ".hex"),
  no: opt("--no") || "",
  lead: "TODO: 이 게임을 한두 문장으로 소개해요.",
  hex: resolve(hex), project: "project",
  kinds: P.kinds.filter(k => readFileSync(join(proj, "main.ts"), "utf8").split("SpriteKind." + k).length > 1),
  course: course ? resolve(course) : null, progress: +progress.toFixed(2),
  steps: steps.map((s, i) => ({ n: i + 1, ...s })),
  uses,
};
writeFileSync(out, JSON.stringify(lesson, null, 1));
console.log(`설계 파일 ${out}: ${lesson.steps.length}단계, 새 블록 ${lesson.steps.reduce((a, s) => a + s.newBlocks.length, 0)}개, TODO ${JSON.stringify(lesson).split("TODO").length - 1}곳`);
for (const s of lesson.steps) console.log(`  ${s.n}. ${s.title}  [${s.adds.join(" ")}] 새 블록: ${s.newBlocks.map(b => b.key).join(", ")}`);
