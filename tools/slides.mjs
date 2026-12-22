// 교안 본문(src.html)을 한 화면에 한 단계씩 넘기는 슬라이드 페이지로 조립한다.
// node slides.mjs <출력.html> <제목> <블록svg.json,...> <본문.src.html>...
// 환경변수 MODE=draft(시안·모드 전환 버튼), student(정답 없음), teacher(정답 코드만)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
const [out, title, jsonList, ...srcs] = process.argv.slice(2);
const MODE = process.env.MODE || "draft";
const svg = Object.assign({}, ...jsonList.split(",").map(f => JSON.parse(readFileSync(f, "utf8"))));
const get = id => { if (!svg[id]) throw new Error("블록 그림 없음: " + id); return svg[id]; };
const chip = id => { const v = get(id); const w = +v.match(/width="([\d.]+)"/)[1];
  return v.replace('style="max-width:100%;height:auto;display:block"', `style="width:${Math.round(w * 0.85)}px;max-width:100%;height:auto;display:block"`); };
const fill = h => h.replace(/<!--B:([\w-]+)-->/g, (m, id) => get(id)).replace(/<b>\?<\/b>/g, '<span class="qm">?</span>');
const strip = s => s.replace(/<[^>]+>/g, "").trim();
// 미리보기(게임 화면·나오는 것들): 본문에 <!--PV:키--> 가 있으면 .work/pv/<키>-pv.json (pv-build.py) 을 읽는다
const PVD = process.env.PV_DIR || ".work/pv";
const uri = f => /\.gif$/i.test(f) && process.env.GIF_HREF ? process.env.GIF_HREF + f : `data:image/${/\.gif$/i.test(f) ? "gif" : "png"};base64,` + readFileSync(PVD + "/" + f).toString("base64");
// 단계 GIF: STEP_GIF_DIR(기본 .work/stepgif)/<단계id>.gif 가 있으면 블록 만들기 칸 오른쪽에 "이렇게 되면 성공"으로 넣는다.
// GIF_HREF 가 있으면 그림을 페이지에 넣지 않고 그 경로로 부른다 (아티팩트용: 파일을 따로 올림)
const SGD = process.env.STEP_GIF_DIR || ".work/stepgif";
const gifSrc = (dir, f) => process.env.GIF_HREF ? process.env.GIF_HREF + f : "data:image/gif;base64," + readFileSync(dir + "/" + f).toString("base64");
const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// ── 본문 읽기
const projects = srcs.map(f => {
  const s = readFileSync(f, "utf8");
  const P = { id: s.match(/<section[^>]*id="([a-z]+\d+)"/)[1], no: strip(s.match(/<span class="no">([\s\S]*?)<\/span>/)[1]),
    name: strip(s.match(/<h2>([\s\S]*?)<\/h2>/)[1]), lead: s.match(/<p class="lead">([\s\S]*?)<\/p>/)[1], steps: [] };
  const pvk = (s.match(/<!--PV:([\w-]+)-->/) || [])[1];
  P.ch = (s.match(/<!--CH:([^>]*?)-->/) || [])[1] || "";
  P.pv = pvk ? JSON.parse(readFileSync(existsSync(`${PVD}/${pvk}-pv.json`) ? `${PVD}/${pvk}-pv.json` : `${PVD}/${pvk}.json`, "utf8")) : null;
  let part = "";
  const re = /<h3 class="part">([\s\S]*?)<\/h3>(?:\s*<p class="lead">([\s\S]*?)<\/p>)?|<div class="step[^"]*" id="([\w-]+)"><div class="sn">(\d+)<\/div><div>([\s\S]*?)\n <\/div><\/div>/g;
  let plead = "";
  for (const m of s.matchAll(re)) {
    if (m[1]) { part = strip(m[1].replace(/<span class="small">[\s\S]*?<\/span>/, "")); plead = m[2] ? `<p>${m[2]}</p>` : ""; continue; }
    let b = m[5];
    const h = strip(b.match(/<h4>([\s\S]*?)<\/h4>/)[1]); b = b.replace(/<h4>[\s\S]*?<\/h4>/, "");
    const nb = [];
    for (const x of b.matchAll(/<p class="newb"><b>새 블록<\/b> ([\s\S]*?)<\/p>/g)) {
      const pre = ((x[1].match(/^([^<]*?)\s*<span class="chip">/) || [])[1] || "").trim();
      for (const p of x[1].matchAll(/<span class="chip"><!--C:([\w-]+)--><\/span> ([\s\S]*?)(?=\s*<span class="chip">|$)/g)) {
        let d = p[2].trim().replace(/,\s*$/, ""); if (!/[.요)]$/.test(d)) d += "이에요.";
        nb.push({ id: p[1], d: pre ? d + " " + pre : d }); } }
    b = b.replace(/<p class="newb">[\s\S]*?<\/p>/g, "");
    const ans = (b.match(/<details><summary>[^<]*<\/summary><div>([\s\S]*?)<\/div><\/details>/) || [])[1]; b = b.replace(/<details>[\s\S]*?<\/details>/, "");
    const ql = b.match(/^[ \t]*<div class="(?:duo|code real)">.*$/gm) || []; const q = ql.map(l => l.trim()).join("\n") || undefined; for (const l of ql) b = b.replace(l, "");
 // 퀴즈 칸: <div class="quiz"><p class="qq">질문</p><ol class="qc"><li data-why="…">보기</li><li data-ok>정답</li></ol><p class="qa">까닭</p></div>
    const quiz = []; b = b.replace(/<div class="quiz">([\s\S]*?)<\/div>/g, (m0, z) => { quiz.push({ q: z.match(/<p class="qq">([\s\S]*?)<\/p>/)[1], c: [...z.matchAll(/<li([^>]*)>([\s\S]*?)<\/li>/g)].map(l => ({ t: l[2], ok: /data-ok/.test(l[1]), why: (l[1].match(/data-why="([^"]*)"/) || [])[1] || "" })), a: z.match(/<p class="qa">([\s\S]*?)<\/p>/)[1] }); return ""; });
    // 물음으로 끝나는 마지막 문단은 '생각해 보기'로
    const ps = [...b.matchAll(/<p>([\s\S]*?)<\/p>/g)]; let think = "";
    const last = ps.filter(p => /\?\s*$/.test(strip(p[1]))).pop();
    
    const qm = t => t.replace(/<b>\?<\/b>/g, '<span class="qm">?</span>');
    plead = "";
    P.steps.push({ id: m[3], n: m[4], part, h, nb, ex: qm(plead + b.trim()), think: qm(think), q, ans, quiz });
  }
  return P;
});
// DUMP=파일 이면 읽은 본문(단계·새 블록·목표·문제/정답 블록)을 JSON으로 저장 (PPT 만들기에 씀)
if (process.env.DUMP) writeFileSync(process.env.DUMP, JSON.stringify(projects.map(P => ({ ...P, steps: P.steps.map(st => ({ ...st, qh: st.q && fill(st.q), ah: st.ans && fill(st.ans), nb: st.nb.map(x => ({ ...x, svg: chip(x.id) })) })) }))));

// ── 슬라이드 만들기
const total = projects.reduce((a, p) => a + p.steps.length + 1, 0);
let idx = 0;
const slides = projects.map(P => {
  const cover = `<section class="slide cover" id="${P.id}" data-p="${P.id}" aria-label="${P.no} 시작"><div class="inner">
  <p class="pno">${P.no}</p><h1>${P.name}</h1><p class="plead">${P.lead}</p>
  <ol class="toc">${P.steps.map(s => `<li><a href="#${s.id}"><b>${s.n}</b><span>${s.h}</span></a></li>`).join("")}</ol>
  <p class="keyhint">키보드 <kbd>→</kbd> 키나 아래 <b>다음</b> 버튼으로 넘겨요.</p></div></section>`;
  idx++;
  const pvSlide = (id, h, body) => `<section class="slide pv" id="${P.id}-${id}" data-p="${P.id}" aria-label="${P.no} ${h}"><div class="inner">
  <header class="shead"><span class="num" aria-hidden="true">▶</span><div><p class="part">${P.no} · 시작하기 전에</p><h2>${h}</h2></div></header>
  ${body}</div></section>`;
  const fig = ([f, c], cls) => `<figure class="${cls}${/\.gif$/i.test(f) ? " gif" : ""}"><img src="${uri(f)}" alt="${esc(c)}"><figcaption>${esc(c)}</figcaption></figure>`;
  const pv = P.pv ? pvSlide("pv", "완성하면 이런 게임이 돼요", `<div class="pvbody shots">${P.pv.shots.map(x => fig(x, "shot")).join("")}</div>`)
    + (P.pv.els.length ? pvSlide("el", "게임을 이루는 배경·타일맵·스프라이트", `<div class="pvbody els">${P.pv.els.map(x => fig(x, "el")).join("")}</div>`) : "") : "";
  return cover + pv + P.steps.map(s => {
    idx++;
    const nb = s.nb.length ? `<div class="nb"><p class="tag">새 블록</p><ul>${s.nb.map(x => `<li><div class="blk">${chip(x.id)}</div><p>${x.d}</p></li>`).join("")}</ul></div>` : "";
    const ex = s.ex ? `<div class="ex"><p class="tag">목표</p>${s.ex}</div>` : "";
    const gf = s.id + ".gif", ok = existsSync(SGD + "/" + gf) ? `<figure class="okg"><img src="${gifSrc(SGD, gf)}" loading="lazy" alt="이 단계까지 만든 게임이 움직이는 모습"><figcaption>이렇게 되면 성공</figcaption></figure>` : "";
    const N = "①②③④⑤", quiz = (s.quiz || []).map(z => `<div class="quiz" data-quiz><p class="tag">퀴즈 <span>답을 골라 눌러 봐요</span></p><p class="qq">${z.q}</p><div class="qc">${z.c.map((c, i) => `<button type="button"${c.ok ? " data-ok" : ""}${c.why ? ` data-why="${c.why}"` : ""}><b>${N[i]}</b> ${c.t}</button>`).join("")}</div><p class="qr" aria-live="polite" hidden></p><button type="button" class="qs">답 보기</button><p class="qa" hidden><b>정답 ${N[z.c.findIndex(c => c.ok)]}</b> ${z.a}</p></div>`).join("");
    const quizT = (s.quiz || []).map(z => `<div class="quiz"><p class="tag">퀴즈 정답</p><p class="qq">${z.q}</p><p class="qa"><b>${N[z.c.findIndex(c => c.ok)]} ${z.c.find(c => c.ok).t}</b></p><p class="qw">${z.a}</p></div>`).join("");
    const cd = s.q ? `<div class="cd"><p class="tag">블록 만들기 <span>물음표 칸은 직접 채워요</span></p>${ok ? `<div class="cdg"><div class="svg">${fill(s.q)}</div>${ok}</div>` : `<div class="svg">${fill(s.q)}</div>`}</div>` : ok;
    const an = s.ans ? `<div class="an"><p class="tag">정답 코드</p><div class="svg">${fill(s.ans)}</div></div>` : "";
    const stu = `<div class="body${s.q ? "" : " nocode"}"><div class="read">${ex}${nb}</div>${quiz}${cd}</div>`;
    const tea = s.ans ? `<div class="tbody">${quizT}${an}</div>` : `<div class="tbody">${ex}${quizT}</div>`;
    const inner = MODE === "student" ? stu : MODE === "teacher" ? tea : stu + tea;
    return `<section class="slide" id="${s.id}" data-p="${P.id}" aria-label="${P.no} ${s.n}단계"><div class="inner">
  <header class="shead"><span class="num">${s.n}</span><div><p class="part">${P.no} · ${s.part}</p><h2>${s.h}</h2></div></header>
  ${inner}</div></section>`;
  }).join("\n");
}).join("\n");

const draftBar = "";
let si = 0;
const sideItems = projects.map(P => { const c = si++; si += P.pv ? (P.pv.els.length ? 2 : 1) : 0;
  const parts = [...new Set(P.steps.map(st => st.part))];
  return `<li class="sp"><a href="#${P.id}" data-i="${c}"><span class="pn">${P.no}</span>${P.name}</a>${parts.map(pt =>
    `${parts.length > 1 ? `<p class="spart">${pt}</p>` : ""}<ol>${P.steps.filter(st => st.part === pt).map(st => `<li><a href="#${st.id}" data-i="${si++}" aria-label="${P.no} ${pt} ${st.n}단계: ${st.h}" title="${st.h}">${st.n}</a></li>`).join("")}</ol>`).join("")}</li>`; });
const chs = [...new Set(projects.map(P => P.ch))];
const sideList = chs.length < 2 ? sideItems.join("") : chs.map(c => `<li class="chg"><details><summary>${c}</summary><ul>${projects.map((P, i) => P.ch === c ? sideItems[i] : "").join("")}</ul></details></li>`).join("");
const desc = `마이크로비트 MakeCode 블록 코딩 수업 교안을 한 화면에 한 단계씩 넘겨 보는 슬라이드입니다. 단계마다 목표, 새 블록 설명, 빈칸이 있는 블록 그림이 나오고 키보드 화살표로 넘깁니다. ${MODE === "teacher" ? "선생님용으로 단계별 정답 코드만 보여 줍니다." : "학생이 따라 만드는 코딩 학습지 형태입니다."}`;

const html = `<!DOCTYPE html>
<html lang="ko" data-mode="${MODE === "teacher" ? "teacher" : "student"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="claude:search" content="${desc}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Do+Hyeon&family=Noto+Sans+KR:wght@400;600;800&display=swap" rel="stylesheet">
<style>
/*
VOICE: 교실 화면·학생 PC에서 한 단계씩 따라 하는 학습지. 해요체, 큰 글씨
IDEA: 수업 슬라이드처럼 한 화면에 한 단계, 화살표로 넘긴다
PICTURE: MakeCode 공식 렌더러로 그린 실제 블록 그림
COLOUR and TYPE: 기존 교안과 같음 (코랄 레드·민트·노랑, Do Hyeon + Noto Sans KR)
LAYOUT: 위에 목표 칸(노랑, 눈에 띄게)과 새 블록 칸(회색)을 나란히, 아래에 블록 만들기 칸, 아래에 블록 만들기 칸
*/
:root{color-scheme:light dark;
 --bg:light-dark(#ffffff,#16161c);--ink:light-dark(#1b1b22,#f1f0f5);--soft:light-dark(#5b5b68,#b4b3c0);
 --red:#ff4d4d;--redk:light-dark(#d93030,#ff6b6b);--mint:light-dark(#0b8c81,#3fd0c2);--yel:#ffd23f;
 --ytint:light-dark(#fff6d6,#3a3218);--card:light-dark(#f4f4f8,#212129);--line:light-dark(#e3e3ea,#30303a);--codebg:light-dark(#eef0f4,#1d1d24)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
html,body{height:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:18px/1.65 "Noto Sans KR",system-ui,sans-serif;display:flex;flex-direction:column;overflow:hidden}
h1,h2{font-family:"Do Hyeon","Noto Sans KR",sans-serif;font-weight:400;line-height:1.12;text-wrap:balance;margin:0}
p{margin:8px 0 0}
button{font:inherit}
/* 위 막대 */
.top{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;padding:10px max(3vw,14px);background:var(--red);color:#fff}
.top .t{font-family:"Do Hyeon",sans-serif;font-size:22px;margin-right:auto}
.top a.mc{color:#fff;font-weight:700;font-size:15px}
.top .t{user-select:none;cursor:default}
.tbadge{border:0;border-radius:999px;background:#1b1b22;color:#fff;font-weight:800;font-size:14px;padding:6px 14px;min-height:38px;cursor:pointer}
.tbadge:focus-visible{outline:3px solid var(--yel);outline-offset:2px}
.sw{display:flex;background:rgba(0,0,0,.18);border-radius:999px;padding:3px}
.sw button{border:0;background:none;color:#fff;font-size:15px;font-weight:700;padding:6px 14px;border-radius:999px;min-height:38px;cursor:pointer}
.sw button[aria-pressed=true]{background:#fff;color:#1b1b22}
.sw button:focus-visible,.nav button:focus-visible,.dots button:focus-visible,.toc a:focus-visible{outline:3px solid var(--yel);outline-offset:2px}
/* 슬라이드 */
.deck{flex:1;overflow:hidden;position:relative;outline:none}
.track{display:flex;height:100%;transition:transform .35s ease;touch-action:pan-y}
.slide{flex:0 0 100%;height:100%;overflow-y:auto;padding:clamp(18px,3vw,36px) max(4vw,16px) 40px}
.inner{max-width:1240px;margin:0 auto}
.svg svg{max-width:100%;height:auto;display:block}
.svg .code+.code{margin-top:12px}.svg .duo{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 20px;align-items:start}.svg .duo+*{margin-top:12px}
.duoh{font-family:"Do Hyeon",sans-serif;font-size:19px;margin:0 0 8px}.ex .duoh{margin-top:14px}.svg .say{margin:0 0 10px;padding-left:20px;font-size:16px}.an .svg{font-size:16px}
/* 표지 */
.cover .inner{max-width:900px}
.pno{display:inline-block;margin:0;background:var(--red);color:#fff;font-family:"Do Hyeon",sans-serif;font-size:20px;border-radius:8px;padding:2px 12px}
.cover h1{font-size:clamp(40px,6vw,64px);margin-top:12px}
.plead{font-size:20px;max-width:38em}
.toc{list-style:none;padding:0;margin:24px 0 0;display:grid;gap:8px}
.toc a{display:flex;gap:14px;align-items:center;text-decoration:none;color:var(--ink);background:var(--card);border-radius:14px;padding:10px 14px;min-height:52px}
.toc a:hover{background:var(--ytint)}
.toc b{flex:none;width:36px;height:36px;border-radius:50%;background:var(--red);color:#fff;display:flex;align-items:center;justify-content:center;font-family:"Do Hyeon",sans-serif;font-size:20px;font-weight:400}
.keyhint{color:var(--soft);margin-top:20px}
kbd{font:inherit;font-weight:800;border:2px solid var(--line);border-radius:6px;padding:0 8px}
/* 단계 머리 */
.shead{display:flex;gap:16px;align-items:center;margin-bottom:20px}
.num{flex:none;width:48px;height:48px;border-radius:50%;background:var(--red);color:#fff;font-family:"Do Hyeon",sans-serif;font-size:26px;display:flex;align-items:center;justify-content:center}
.part{margin:0;font-size:15px;font-weight:700;color:var(--soft)}
.shead h2{font-size:clamp(26px,3.2vw,38px);margin-top:2px}
.tag{margin:0 0 10px;font-family:"Do Hyeon",sans-serif;font-size:21px}
.tag span{font-family:"Noto Sans KR",sans-serif;font-size:15px;color:var(--soft);margin-left:6px}
/* 새 블록 칸 */
.nb ul{list-style:none;margin:0;padding:0}
.nb .blk{width:fit-content;max-width:100%}
.nb li p{margin:6px 0 0}
/* 목표 칸: 번호 붙은 미션 줄, 큰 글씨, 중요한 말은 형광펜 */
.ex>p{font-size:20px;line-height:1.6;margin:10px 0 0}
.ex>p:first-of-type{margin-top:0}
.ex b{background:linear-gradient(transparent 55%,light-dark(#ffe27a,#6b5a20) 55%);padding:0 2px;font-weight:800}
.ex>ul{list-style:none;padding:0;margin:12px 0 0;counter-reset:m}
.ex>ul>li{counter-increment:m;position:relative;margin:10px 0 0;padding:12px 14px 12px 60px;background:var(--bg);border:2px solid light-dark(#f1dc8a,#5a4c1c);border-radius:14px;font-size:20px;line-height:1.5}
.ex>ul>li::before{content:counter(m);position:absolute;left:14px;top:10px;width:34px;height:34px;border-radius:50%;background:var(--mint);color:#fff;font-family:"Do Hyeon",sans-serif;font-size:21px;display:flex;align-items:center;justify-content:center}
.ex li ul{list-style:none;margin:8px 0 0;padding:0}
.ex li li{position:relative;padding:4px 0 4px 26px;font-size:18px}
.ex li li::before{content:"";position:absolute;left:4px;top:.5em;width:12px;height:12px;border-left:3px solid var(--mint);border-bottom:3px solid var(--mint);border-radius:0 0 0 4px}
.qm{display:inline-flex;align-items:center;justify-content:center;min-width:40px;height:28px;padding:0 10px;margin:0 3px;border-radius:999px;background:#c7cad2;color:#3b3e47;font-weight:800;vertical-align:1px}
.think{margin-top:14px;border-radius:14px;padding:12px 16px;background:light-dark(#e8f7f5,#152826);border:2px dashed var(--mint)}
.think b{display:inline-block;font-size:14px;background:var(--mint);color:#fff;border-radius:6px;padding:1px 10px}
.think p{font-size:19px;font-weight:700;margin-top:6px}
.cd,.an{background:var(--codebg);border-radius:18px;padding:16px}
.an .tag{color:var(--mint)}
/* 새 블록 띠: 한 줄로 나란히 */
.ex{background:var(--ytint);border:3px solid var(--yel);border-radius:18px;padding:16px 18px;box-shadow:0 4px 0 light-dark(#f0c419,#6b5a20)}
.ex>p.tag{font-family:"Do Hyeon",sans-serif;font-size:21px;line-height:1.6;margin:0 0 10px}
.tbody .ex{max-width:900px}
.cd{margin-top:18px}
/* 새 블록 띠: 같은 크기 카드, 상자는 내용 폭만큼 */
/* 위 두 칸: 목표(노랑) | 새 블록(회색), 아래 블록 만들기 */
.read{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px;align-items:stretch}
.read:not(:has(.nb)){grid-template-columns:1fr}
.nocode .read{max-width:900px}
.read+.cd{margin-top:18px}
.nb{background:var(--card);border-radius:18px;padding:16px}
.nb .tag{font-size:21px;margin:0 0 10px}
.nb ul{display:block}
.nb li{padding:10px 0;border-top:1px dashed light-dark(#d4d6de,#3a3a46)}
.nb li:first-child{border-top:0;padding-top:0}
.nb li p{margin:6px 0 0;font-size:16px;line-height:1.55}
.nb .blk svg{zoom:.85}
/* 단계 GIF: 블록 오른쪽 */
.cdg{display:grid;grid-template-columns:minmax(0,1fr) 291px;gap:18px;align-items:start}
.okg{margin:0;background:var(--bg);border:2px solid var(--mint);border-radius:14px;padding:8px;text-align:center;width:100%;max-width:311px}
.okg img{display:block;width:100%;height:auto;border-radius:6px;image-rendering:pixelated}
.okg figcaption{margin-top:6px;font-family:"Do Hyeon",sans-serif;font-size:19px;color:var(--mint)}
.read+.okg,.quiz+.okg{margin-top:18px}
@media(max-width:860px){.cdg{grid-template-columns:1fr}}
/* 퀴즈 칸 */
.quiz{margin-top:18px;border:3px dashed var(--mint);border-radius:18px;padding:16px 18px;background:light-dark(#eefaf8,#142523)}
.quiz .tag{color:var(--mint)}.quiz .qq{font-size:22px;font-weight:800;margin:0;line-height:1.45}
.qc{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:10px;margin-top:12px}
.quiz button{color:var(--ink);background:var(--bg);border:2px solid var(--line);border-radius:14px;padding:10px 14px;min-height:50px;text-align:left;font-size:19px;cursor:pointer}
.quiz button:hover{border-color:var(--mint)}.quiz button:focus-visible{outline:3px solid var(--yel);outline-offset:2px}
.quiz .qc button b{color:var(--mint)}.quiz button.y{background:var(--mint);border-color:var(--mint);color:#fff}.quiz button.y b{color:#fff}.quiz button.n{border-color:var(--redk);color:var(--redk)}
.quiz .qr{font-weight:800;font-size:18px}.quiz .qs{margin-top:12px;min-height:44px;font-size:16px;font-weight:700;border-radius:999px;padding:6px 18px}
.quiz .qa{font-size:18px;background:var(--bg);border-radius:12px;padding:10px 14px;margin-top:12px}.quiz .qa b{color:var(--mint)}
.tbody .quiz{margin:0 0 18px;max-width:1000px}.tbody .ex+.quiz{margin-top:18px}
[hidden]{display:none!important}
/* 미리보기: 게임 화면과 나오는 것들 */
.pvbody{display:flex;flex-wrap:wrap;gap:18px;align-items:flex-end}
.pvbody figure{margin:0;background:var(--card);border-radius:16px;padding:12px 12px 10px;text-align:center;max-width:100%}
.pvbody img{display:block;margin:0 auto;max-width:100%;height:auto;image-rendering:pixelated}
.pvbody figcaption{margin-top:8px;font-size:16px;line-height:1.4}
.shots{justify-content:center}.shots figure{width:min(340px,100%)}.shots img{width:311px}.shots figure.gif{width:min(640px,100%)}.shots .gif img{width:100%}
.els figure{background-image:linear-gradient(45deg,light-dark(#e9e9ef,#2a2a33) 25%,transparent 25%,transparent 75%,light-dark(#e9e9ef,#2a2a33) 75%),linear-gradient(45deg,light-dark(#e9e9ef,#2a2a33) 25%,transparent 25%,transparent 75%,light-dark(#e9e9ef,#2a2a33) 75%);background-size:16px 16px;background-position:0 0,8px 8px;background-color:var(--card)}
.els img{max-height:190px;width:auto}
.els figcaption{background:var(--bg);border-radius:8px;padding:2px 8px;display:inline-block}
.pv .num{font-size:20px}
/* 보기: 학생용은 정답 없음, 선생님용은 정답 코드만 */
[data-mode=student] .tbody{display:none}
[data-mode=teacher] .body{display:none!important}
.tbody .an{max-width:1000px}
/* 위 막대 버튼과 왼쪽 목록 */
.menu{display:flex;align-items:center;gap:8px;border:0;border-radius:999px;background:#fff;color:#1b1b22;font-weight:800;font-size:15px;padding:6px 16px 6px 12px;min-height:40px;cursor:pointer}
.bars,.bars::before,.bars::after{display:block;width:18px;height:2.5px;background:currentColor;border-radius:2px;position:relative}
.bars::before,.bars::after{content:"";position:absolute;left:0}.bars::before{top:-6px}.bars::after{top:6px}
.top .t{margin-right:auto}
.pn2{display:flex;align-items:center;gap:6px}
.pn2 button{border:0;border-radius:50%;width:40px;height:40px;background:rgba(0,0,0,.2);color:#fff;font-weight:800;font-size:18px;cursor:pointer}
.pn2 button:disabled{opacity:.35;cursor:default}
.cnt{font-weight:700;font-size:15px;white-space:nowrap;min-width:52px;text-align:center}
.menu:focus-visible,.pn2 button:focus-visible,.side a:focus-visible,.side button:focus-visible{outline:3px solid var(--yel);outline-offset:2px}
.shade{position:fixed;inset:0;background:rgba(0,0,0,.35);z-index:20}
.side{position:fixed;top:0;bottom:0;left:0;width:min(392px,90vw);background:var(--bg);z-index:21;overflow-y:auto;box-shadow:4px 0 24px rgba(0,0,0,.2);padding:0 0 24px}
.shd{position:sticky;top:0;display:flex;align-items:center;justify-content:space-between;padding:14px 16px;background:var(--red);color:#fff;font-family:"Do Hyeon",sans-serif;font-size:22px}
.shd b{font-weight:400}
.shd button{border:0;background:rgba(0,0,0,.2);color:#fff;border-radius:50%;width:40px;height:40px;font-size:18px;cursor:pointer}
.side ul,.side ol{list-style:none;margin:0;padding:0}
.sp{padding:14px 12px 4px}
.chg summary{cursor:pointer;font-family:"Do Hyeon",sans-serif;font-size:21px;padding:14px 18px;border-bottom:1px solid var(--line);list-style-position:inside}.chg summary:hover{background:var(--card)}.chg summary:focus-visible{outline:3px solid var(--yel);outline-offset:-3px}.chg details[open]>summary{background:var(--ytint)}
.sp>a{display:block;text-decoration:none;color:var(--ink);font-family:"Do Hyeon",sans-serif;font-size:21px;padding:6px 8px;border-radius:10px}
.sp .pn{display:block;font-family:"Noto Sans KR",sans-serif;font-size:13px;font-weight:700;color:var(--redk)}
.side ol{display:flex;flex-wrap:wrap;gap:6px;padding:6px 4px 4px}
.side ol a{display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:50%;text-decoration:none;color:var(--ink);background:var(--card);border:2px solid var(--line);font-family:"Do Hyeon",sans-serif;font-size:22px}
.spart{margin:8px 8px 0;font-size:13px;font-weight:700;color:var(--soft)}
.side a:hover{background:var(--card)}
.side a[aria-current=true]{background:var(--ytint)}
.side ol a[aria-current=true]{background:var(--red);border-color:var(--red);color:#fff}
@media(max-width:860px){.read{grid-template-columns:1fr}}
@media(max-width:600px){body{font-size:17px}.num{width:50px;height:50px;font-size:28px}.top .t{font-size:18px}.top a.mc{display:none}}
@media(prefers-reduced-motion:reduce){.track{transition:none}}
/* 인쇄·PDF: 한 단계를 한 쪽에 */
@page{size:A4 landscape;margin:10mm 12mm}
@media print{:root{color-scheme:light}html,body{height:auto;overflow:visible;display:block}body{font-size:15px}
 .top,.side,.shade,.keyhint{display:none!important}.deck{overflow:visible}.track{display:block;transform:none!important;transition:none}
 .slide{height:auto;overflow:visible;padding:0;break-after:page}.slide:last-child{break-after:auto}
 .nb,.ex,.cd,.think,.ex li,.toc li{break-inside:avoid}.toc a,.side a{text-decoration:none}
 .shead{margin-bottom:12px}.num{width:52px;height:52px;font-size:30px}.shead h2{font-size:28px}
 *{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style>
</head>
<body>
<div class="top"><button class="menu" id="menu" aria-expanded="false" aria-controls="side"><span class="bars" aria-hidden="true"></span>목록</button>
 <span class="t" id="ttl">${title}</span>${MODE === "draft" ? `<button class="tbadge" id="tback" hidden>선생님용 · 끄기</button>` : ""}
 <div class="pn2"><button id="prev" aria-label="이전 화면">←</button><span class="cnt" id="cnt"></span><button id="next" aria-label="다음 화면">→</button></div>
 <a class="mc" href="${process.env.MC_URL || "https://makecode.microbit.org/?lang=ko"}" target="_blank" rel="noopener">MakeCode 열기 ↗</a></div>
<div class="shade" id="shade" hidden></div>
<aside class="side" id="side" aria-label="교안 목록" hidden><div class="shd"><b>목록</b><button id="sclose" aria-label="목록 닫기">✕</button></div><ul>${sideList}</ul></aside>
<main class="deck" id="deck" tabindex="-1"><div class="track" id="track">
${slides}
</div></main>
<script>
{
const root=document.documentElement, deck=document.getElementById('deck');
const slides=[...deck.querySelectorAll('.slide')];
const cnt=document.getElementById('cnt'), side=document.getElementById('side'), shade=document.getElementById('shade'), menu=document.getElementById('menu');
const prev=document.getElementById('prev'), next=document.getElementById('next');
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
let cur=0;
const links=[...side.querySelectorAll('a[data-i]')];
const track=document.getElementById('track');
function go(i,instant){i=Math.max(0,Math.min(slides.length-1,i));if(instant){track.style.transition='none';requestAnimationFrame(()=>track.style.transition='');}
  track.style.transform='translateX('+(-i*deck.clientWidth)+'px)';slides.forEach((s,k)=>s.inert=k!==i);mark(i);}
function mark(i){cur=i;links.forEach(a=>{if(+a.dataset.i===i)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current');});cnt.textContent=(i+1)+' / '+slides.length;
  prev.disabled=i===0;next.disabled=i===slides.length-1;
  try{history.replaceState(null,'','#'+slides[i].id)}catch(e){}}
addEventListener('resize',()=>go(cur,true));
// 주소의 #단계 로 이동할 때 브라우저가 상자를 직접 밀지 않게
deck.addEventListener('scroll',()=>{if(deck.scrollLeft||deck.scrollTop){deck.scrollLeft=0;deck.scrollTop=0;}});
// 손가락으로 밀어 넘기기
let sx=null,sy=0;deck.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'){sx=e.clientX;sy=e.clientY;}});
deck.addEventListener('pointerup',e=>{if(sx===null)return;const dx=e.clientX-sx,dy=e.clientY-sy;sx=null;if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.5)go(cur+(dx<0?1:-1));});
prev.addEventListener('click',()=>go(cur-1));next.addEventListener('click',()=>go(cur+1));
function openSide(on){side.hidden=!on;shade.hidden=!on;menu.setAttribute('aria-expanded',on);
  if(on){const a=links.find(a=>+a.dataset.i===cur)||links.filter(a=>+a.dataset.i<=cur).pop();side.querySelectorAll('.chg details').forEach(d=>d.open=!!a&&d.contains(a));if(a)a.scrollIntoView({block:'center'});(a||side).focus?.();}else menu.focus();}
menu.addEventListener('click',()=>openSide(side.hidden));shade.addEventListener('click',()=>openSide(false));
document.getElementById('sclose').addEventListener('click',()=>openSide(false));
side.addEventListener('click',e=>{const a=e.target.closest('a[data-i]');if(!a)return;e.preventDefault();go(+a.dataset.i,true);openSide(false);});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!side.hidden){openSide(false);return;}if(!side.hidden)return;if(e.altKey||e.ctrlKey||e.metaKey||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
  if(e.key==='ArrowRight'||e.key==='PageDown'){e.preventDefault();go(cur+1);}
  else if(e.key==='ArrowLeft'||e.key==='PageUp'){e.preventDefault();go(cur-1);}
  else if(e.key==='Home'){e.preventDefault();go(0);}else if(e.key==='End'){e.preventDefault();go(slides.length-1);}});
deck.addEventListener('click',e=>{const a=e.target.closest('a[href^="#"]');if(!a)return;const i=slides.findIndex(s=>s.id===a.getAttribute('href').slice(1));if(i>=0){e.preventDefault();go(i);}});
function fromHash(){const id=location.hash.slice(1);const i=slides.findIndex(s=>s.id===id);if(i>=0&&i!==cur)go(i,true);}
addEventListener('hashchange',fromHash);
for(const b of document.querySelectorAll('.sw button')){
  b.addEventListener('click',()=>{root.dataset[b.dataset.k]=b.dataset.v;sync();try{localStorage.setItem('mb-'+b.dataset.k,b.dataset.v)}catch(e){}});}
function sync(){for(const b of document.querySelectorAll('.sw button'))b.setAttribute('aria-pressed',root.dataset[b.dataset.k]===b.dataset.v?'true':'false');}

const h0=location.hash.slice(1);sync();{const i=slides.findIndex(s=>s.id===h0);go(i>0?i:0,true);}
// 퀴즈: 보기를 누르면 맞았는지, 답 보기를 누르면 까닭
for(const z of document.querySelectorAll('[data-quiz]')){const r=z.querySelector('.qr'),a=z.querySelector('.qa'),s=z.querySelector('.qs');
  z.addEventListener('click',e=>{const c=e.target.closest('.qc button');if(c){const ok=c.hasAttribute('data-ok');z.querySelectorAll('.qc button').forEach(x=>{if(x!==c||ok)x.classList.remove('n','y')});c.classList.add(ok?'y':'n');r.hidden=false;r.textContent=ok?'맞아요!':'다시 생각해 봐요. '+(c.dataset.why||'');if(ok)a.hidden=false;}
    if(e.target===s){a.hidden=!a.hidden;s.textContent=a.hidden?'답 보기':'답 숨기기';}});}
// 선생님용: 제목을 2초 안에 5번 누르거나 키보드로 teacher 를 치면 켜진다 (저장하지 않음)
const tback=document.getElementById('tback');
if(tback){const setT=on=>{root.dataset.mode=on?'teacher':'student';tback.hidden=!on;};
  let n=0,t0=0;document.getElementById('ttl').addEventListener('click',()=>{const now=Date.now();if(now-t0>2000){n=0;t0=now;}if(++n>=5){n=0;setT(root.dataset.mode!=='teacher');}});
  let buf='';document.addEventListener('keydown',e=>{if(e.key.length!==1)return;buf=(buf+e.key.toLowerCase()).slice(-7);if(buf==='teacher'){buf='';setT(true);}});
  tback.addEventListener('click',()=>setT(false));}
}
</script>
</body>
</html>
`;
writeFileSync(out, html);
console.log("slides", out, idx, "/", total);
