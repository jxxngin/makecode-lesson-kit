// 설계 파일(lesson.json)로 블록 그림 → 본문(src.html) → 슬라이드 페이지 → PPT 를 만든다.
// node hex2lesson/build.mjs <단원 폴더> [--only blocks|page|pptx] [--norender]
//   --norender: 블록 그림을 다시 그리지 않고 blocks.json을 그대로 쓴다 (글만 고쳤을 때)
// 결과(단원 폴더): specs.json, raw.json, blocks.json, blocks-sheet.png, src.html, student.html, teacher.html, page.html, <이름>-학생용.pptx, <이름>-선생님용.pptx
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve, dirname } from "node:path";
import { createHash } from "node:crypto";
import { parseMain, stripLiterals, bodiesOf } from "./parse.mjs";
import { dict } from "./blocks-ko.mjs";
import { fileURLToPath } from "node:url";

const TOOLS = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const dir = resolve(argv.find(a => !a.startsWith("--")));
const only = (i => i >= 0 ? argv[i + 1] : null)(argv.indexOf("--only"));
const L = JSON.parse(readFileSync(join(dir, "lesson.json"), "utf8"));
const proj = join(dir, L.project || "project");
const MAIN = readFileSync(join(proj, "main.ts"), "utf8").replace(/\r\n/g, "\n");
const P = parseMain(MAIN);
const num = parseInt(createHash("md5").update(dir).digest("hex").slice(0, 6), 16) % 100000;
// slides.mjs가 쓰는 단원 id (영문+숫자). 처음 만들 때 lesson.json에 적어 두어, 폴더를 옮겨도 블록 그림 id가 그대로다
if (!L.sid) { L.sid = "u" + num; writeFileSync(join(dir, "lesson.json"), JSON.stringify(L, null, 1)); }
const SID = L.sid;
const run = (cmd, args, o = {}) => execFileSync(cmd, args, { cwd: TOOLS, stdio: "inherit", ...o });

// ── 문장 찾기
const stOf = ref => { const m = ref.match(/^(start|ev):(\d+)(?:\.(\d+))?((?:\/\d+)*)$/); let st = m[1] === "start" ? P.start[+m[2]] : (m[3] != null ? P.events[+m[2]].body[+m[3]] : P.events[+m[2]]);
  for (const j of (m[4] || "").split("/").filter(Boolean)) st = st.children[+j]; return st; };
const lv = (step, ref) => (step.levels && step.levels[ref] != null ? step.levels[ref] : 0);

// ── 가리기: 0 그대로, 1 값 가리기(물음표 칸), 2 블록 가리기(회색 물음표 블록)
function maskValues(text, ctr, flags) {
  const imgs = []; let t = text.replace(/img`[^`]*`/g, m => { imgs.push(m); flags.qimg = 1; return `@@IMG${imgs.length - 1}@@`; });
  t = t.replace(/(tilemap`[^`]*`)/g, m => { flags.qimg = 1; flags.cls.add("tiles_tilemap_editor"); return m; });
  if (/assets\.tile`|sprites\.(dungeon|castle|builtin|swamp|vehicle|food|projectile|skillmap)\.\w+/.test(t) && /setTileAt|onOverlapTile|placeOnRandomTile/.test(t)) { flags.qimg = 1; flags.cls.add("tileset_tile_picker"); }
  t = t.replace(/SpriteKind\.(\w+)/g, (m, k) => { flags.kinds = true; return "SpriteKind.QQ"; });
  t = t.replace(/"(?:\\.|[^"\\])*"/g, m => ctr.n < 9 ? `"${7771 + ctr.n++}"` : m);
  t = t.replace(/(^|[^\w.$@])(-?\d+(?:\.\d+)?)(?![\w.@])/g, (m, pre, n) => ctr.n < 9 ? pre + (7771 + ctr.n++) : m);
  return t.replace(/@@IMG(\d+)@@/g, () => "img``");
}
function maskStmt(st, ref, step, ctr, flags) {
  const L0 = lv(step, ref);
  if (L0 >= 2) return "pause(9999)";
  if (st.children && st.children.length) {
    let t = st.text, cur = t.indexOf("{");
    let head = t.slice(0, cur); if (L0 >= 1) head = maskValues(head, ctr, flags);
    let rest = t.slice(cur);
    st.children.forEach((c, j) => { const i = rest.indexOf(c.text); if (i < 0) return; const m = maskStmt(c, ref + "/" + j, step, ctr, flags); rest = rest.slice(0, i) + m + rest.slice(i + c.text.length); });
    return head + rest;
  }
  return L0 >= 1 ? maskValues(st.text, ctr, flags) : st.text;
}
function maskEvent(e, ref, step, ctr, flags) {
  const L0 = lv(step, ref); const fi = e.text.indexOf("function");
  let head = e.text.slice(0, fi); if (L0 >= 1) head = maskValues(head, ctr, flags);
  let rest = e.text.slice(fi);
  e.body.forEach((b, j) => { const i = rest.indexOf(b.text); if (i < 0) return; const m = maskStmt(b, `${ref}.${j}`, step, ctr, flags); rest = rest.slice(0, i) + m + rest.slice(i + b.text.length); });
  return head + rest;
}
// 코드 앞에 붙일 변수 선언과 새 종류
const PARAMS = new Set(["sprite", "otherSprite", "location"]);
function prelude(code) {
  const t0 = stripLiterals(code); let s = "";
  const t = t0.replace(/SpriteKind\.\w+/g, "");   // 종류 이름과 같은 변수(blue 등)를 잘못 선언하지 않게
  const kinds = [...new Set([...t0.matchAll(/SpriteKind\.(\w+)/g)].map(m => m[1]))].filter(k => !["Player", "Food", "Enemy", "Projectile", "Text", "StatusBar"].includes(k) || P.kinds.includes(k));
  if (kinds.length) s += `namespace SpriteKind {\n${kinds.map(k => `export const ${k} = SpriteKind.create()`).join("\n")}\n}\n`;
  for (const [v, ty] of Object.entries(P.vars)) if (!PARAMS.has(v) && new RegExp(`\\b${v}\\b`).test(t) && !new RegExp(`\\blet ${v}\\b`).test(code)) s += `let ${v}: ${ty} = null\n`;
  for (const v of ["mySprite", "projectile"]) if (!P.vars[v] && new RegExp(`\\b${v}\\b`).test(t) && !s.includes(`let ${v}:`)) s += `let ${v}: Sprite = null\n`;   // 새 블록 칸의 예시 변수
  return s + code;
}

// ── 단계마다 블록 그림 스펙
// 예제가 쓰는 확장만 싣는다: arcade-text·carnival·tilemaps·상태 바를 한꺼번에 실으면 상태 바 블록이 회색 글자로 나온다
const PKG = "radio,tilemaps=github:microsoft/pxt-tilemaps#v1.12.0";
const deps = Object.entries(JSON.parse(readFileSync(join(proj, "pxt.json"), "utf8")).dependencies || {}).filter(([k, v]) => k !== "device" && k !== "tilemaps" && /^github:|^pkg:/.test(v)).map(([k, v]) => `${k}=${v}`);
const assets = {}; for (const f of readdirSync(proj)) if (/\.g\.(jres|ts)$/.test(f)) assets[f] = readFileSync(join(proj, f), "utf8");
const S = [];
const spec = (id, code, extra = {}) => { S.push({ id, code: prelude(code), ...extra, opts: { assets, package: [PKG, ...deps].join(","), ...(extra.opts || {}) } }); return id; };
const startSoFar = new Set();
const html = [];   // 단계별 HTML
const startRefs = refs => refs.filter(r => r.startsWith("start:")).map(r => +r.slice(6));
const evRefs = refs => refs.filter(r => r.startsWith("ev:")).map(r => +r.slice(3));
for (const step of L.steps) {
  const id = `${SID}-${step.n}`; const qs = [], as = [];
  const sIdx = startRefs(step.adds || []).sort((a, b) => a - b);
  if (step.final) {
    as.push(spec(`${id}a0`, P.start.map(s => s.text).join("\n")));
    P.events.forEach((e, i) => as.push(spec(`${id}a${i + 1}`, e.text)));
  } else if (sIdx.length) {
    const ctr = { n: 0 }, flags = { cls: new Set() };
    const prev = startSoFar.size;
    const body = sIdx.map(i => maskStmt(P.start[i], `start:${i}`, step, ctr, flags)).join("\n");
    const q = (prev ? "pause(9801)\n" : "") + body;
    qs.push(spec(`${id}q`, q, { ...(flags.qimg ? { qimg: 1, qimgCls: flags.cls.size ? [...flags.cls] : undefined } : {}), q: flags.kinds ? ["QQ"] : undefined, ell: { 9801: `… 앞에서 만든 블록 ${prev}개` } }));
    sIdx.forEach(i => startSoFar.add(i));
    as.push(spec(`${id}a`, [...startSoFar].sort((a, b) => a - b).map(i => P.start[i].text).join("\n")));
  }
  evRefs(step.adds || []).forEach((i, k) => {
    const ctr = { n: 0 }, flags = { cls: new Set() };
    const q = maskEvent(P.events[i], `ev:${i}`, step, ctr, flags);
    qs.push(spec(`${id}q${k}`, q, { ...(flags.qimg ? { qimg: 1, qimgCls: flags.cls.size ? [...flags.cls] : undefined } : {}), q: flags.kinds ? ["QQ"] : undefined }));
    as.push(spec(`${id}a${k}`, P.events[i].text));
  });
  const chips = (step.newBlocks || []).map((c, k) => { const cid = `${id}c${k}`; spec(cid, c.code, { mark: "?", ...(c.qimg ? { qimg: 1, qimgCls: c.qimgCls } : {}), opts: { snippetMode: true } }); return { cid, d: c.d }; });
  html.push({ step, qs, as, chips });
}
writeFileSync(join(dir, "specs.json"), JSON.stringify(S));
console.log(`블록 그림 ${S.length}개 (${SID})`);

// ── 블록 그림 그리기
{
  if (!argv.includes("--norender") || !existsSync(join(dir, "blocks.json"))) {
    for (let t = 0; t < 2; t++) { try { run("node", ["rb.mjs", join(dir, "specs.json"), join(dir, "raw.json")], { timeout: 900000 }); break; } catch (e) { if (t) throw e; console.log("렌더러가 멈춰 한 번 더 그려요"); } }
    run("node", ["post.mjs", join(dir, "specs.json"), join(dir, "raw.json"), join(dir, "blocks.json")], { stdio: "pipe" });
  }
  run("node", ["sheet-svg.mjs", join(dir, "blocks.json"), join(dir, "blocks-sheet.png")], { stdio: "pipe" });
  const raw = existsSync(join(dir, "raw.json")) ? readFileSync(join(dir, "raw.json"), "utf8") : "";
  const bad = [...raw.matchAll(/"([\w-]+)":"[^"]{0,200}/g)].length && raw.match(/typescript_(statement|expression)/g);
  console.log(bad ? `⚠ 블록으로 바뀌지 않은 코드(회색 typescript 블록) ${bad.length}곳 — blocks-sheet.png 확인` : "블록 그림 확인: 회색 typescript 블록 없음");
}

// ── 본문(src.html)
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const inline = s => esc(s).replace(/&lt;b&gt;/g, "<b>").replace(/&lt;\/b&gt;/g, "</b>").replace(/`([^`]+)`/g, "$1");
const parts = { start: L.partStart || "① 게임 화면 준비하기", event: L.partEvent || "② 게임 규칙 만들기", final: L.partFinal || "③ 완성하고 다듬기" };
let src = `<section class="band ls" id="${SID}"><div class="wrap">\n${existsSync(join(dir, "pv", "pv.json")) ? ` <!--PV:pv-->\n` : ""} <span class="no">${esc(L.no || "교안")}</span>\n <h2>${esc(L.title)}</h2>\n <p class="lead">${inline(L.lead)}</p>\n`;
let curPart = "";
for (const { step, qs, as, chips } of html) {
  const part = step.part || (step.final ? parts.final : startRefs(step.adds || []).length ? parts.start : parts.event);
  if (part !== curPart) { src += `\n <h3 class="part">${esc(part)}</h3>\n`; curPart = part; }
  const goals = step.goals || []; const lead = goals.filter(g => /:$/.test(g)), items = goals.filter(g => !/:$/.test(g));
  src += `\n <div class="step noimg" id="${SID}-${step.n}"><div class="sn">${step.n}</div><div>\n  <h4>${inline(step.title)}</h4>\n`;
  for (const c of chips) src += `  <p class="newb"><b>새 블록</b> <span class="chip"><!--C:${c.cid}--></span> ${inline(c.d)}</p>\n`;
  if (step.note) src += `  <p>${inline(step.note)}</p>\n`;
  for (const g of lead) src += `  <p>${inline(g.replace(/:$/, ""))}</p>\n`;
  if (items.length) src += `  <ul class="say">${items.map(g => `<li>${inline(g)}</li>`).join("")}</ul>\n`;
  if (step.ask) src += `  <p>${inline(step.ask)}</p>\n`;
  for (const z of step.quiz ? [].concat(step.quiz) : []) src += `  <div class="quiz"><p class="qq">${inline(z.q)}</p><ol class="qc">${z.choices.map((c, i) => `<li${i === z.answer - 1 ? " data-ok" : z.hints && z.hints[i] ? ` data-why="${esc(z.hints[i]).replace(/"/g, "&quot;")}"` : ""}>${inline(c)}</li>`).join("")}</ol><p class="qa">${inline(z.why)}</p></div>\n`;
  for (const q of qs) src += `  <div class="code real"><!--B:${q}--></div>\n`;
  const an = (step.answerNote ? inline(step.answerNote) : "") + as.map(a => `<div class="code real"><!--B:${a}--></div>`).join("");
  if (an) src += `  <details><summary>정답</summary><div>${an}</div></details>\n`;
  src += ` </div></div>\n`;
}
src += `</div></section>\n`;
writeFileSync(join(dir, "src.html"), src);
console.log("본문 src.html");
if (only === "blocks") process.exit(0);

// ── 슬라이드 페이지 (학생·선생님·확인용)
const title = `${L.no ? L.no + " — " : ""}${L.title}`;
const env = mode => ({ env: { ...process.env, MODE: mode, MC_URL: "https://arcade.makecode.com/?lang=ko", PV_DIR: join(dir, "pv"), STEP_GIF_DIR: join(dir, "stepgif") }, stdio: "pipe" });
const B = join(dir, "blocks.json");
run("node", ["slides.mjs", join(dir, "student.html"), title, B, join(dir, "src.html")], env("student"));
run("node", ["slides.mjs", join(dir, "teacher.html"), title + " — 선생님용", B, join(dir, "src.html")], env("teacher"));
run("node", ["slides.mjs", join(dir, "page.html"), title, B, join(dir, "src.html")], env("draft"));
console.log("슬라이드 페이지 student.html, teacher.html, page.html");
if (only === "page") process.exit(0);

// ── PPT
const name = (L.file || `${L.no ? L.no + "-" : ""}${L.title}`).replace(/[\s:\/\\?*"<>|]+/g, "");
run("node", ["build-pptx.mjs", join(dir, "student.html"), join(dir, "teacher.html"), join(dir, name)]);
console.log(`PPT ${name}-학생용.pptx, ${name}-선생님용.pptx`);
