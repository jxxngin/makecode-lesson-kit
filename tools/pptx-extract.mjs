// 슬라이드 페이지(slides.mjs가 만든 student/teacher html)에서 PPT에 넣을 글과 블록 그림(PNG, 투명 배경)을 뽑는다.
// node pptx-extract.mjs <slides.html> <출력폴더>  → 출력폴더/deck.json, 출력폴더/*.png
import { launch } from "./cdp.mjs";
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
const [src, out] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const W = 1280, H = 905, DPR = 2.5;
const b = await launch({ profile: fileURLToPath(new URL("./.work/profile-pdf2" + (process.env.PN || ""), import.meta.url)), port: 9371 + 100 * (+process.env.PN || 0), w: W, h: H });
const url = "file:///" + src.replace(/\\/g, "/").replace(/^\/?([A-Za-z]):/, "$1:");
const deck = [];
try {
  await b.goto(url); await b.eval("document.fonts.ready.then(()=>1)");
  const ids = await b.eval("[...document.querySelectorAll('.slide')].map(s=>s.id)");
  for (const [i, id] of ids.entries()) {
    await b.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: DPR, mobile: false });
    await b.goto(url + "?k=" + i + "#" + id); await b.eval("document.fonts.ready.then(()=>1)"); await b.sleep(500);
    await b.waitFor(`Math.abs(document.getElementById('${id}').getBoundingClientRect().left)<2`);
    const sh = await b.eval(`document.getElementById('${id}').scrollHeight+document.querySelector('.top').offsetHeight`);
    await b.send("Emulation.setDeviceMetricsOverride", { width: W, height: Math.max(H, sh + 40), deviceScaleFactor: DPR, mobile: false });
    await b.sleep(400);
    await b.eval(`(()=>{const s=document.createElement('style');s.textContent='html,body,.deck,.slide,.cd,.an,.nb,.svg,.blk{background:transparent!important;box-shadow:none!important}.svg .duo{display:block!important}.svg .duo>div+div{margin-top:16px}.okg,.qa[hidden]{display:none!important}';document.head.append(s);return 1})()`);
    await b.send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
    await b.waitFor(`Math.abs(document.getElementById('${id}').getBoundingClientRect().left)<2`); await b.sleep(300);
    const info = await b.eval(`(()=>{
      const S=document.getElementById('${id}');
      const runs=el=>{const o=[];(function w(n,bo){for(const c of n.childNodes){if(c.nodeType===3){const t=c.textContent.replace(/\\s+/g,' ');if(t.trim()||o.length)o.push({t,b:bo});}else if(c.nodeType===1){if(c.tagName==='UL'||c.tagName==='OL')continue;if(c.classList.contains('qm'))o.push({t:'?',b:true,q:true});else w(c,bo||c.tagName==='B'||c.tagName==='STRONG');}}})(el,false);
        while(o.length&&!o[o.length-1].t.trim())o.pop();if(o.length)o[0].t=o[0].t.replace(/^\\s+/,'');if(o.length)o[o.length-1].t=o[o.length-1].t.replace(/\\s+$/,'');return o;};
      const box=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {x:r.left,y:r.top,width:r.width,height:r.height}};
      if(S.classList.contains('pv')){return {kind:'pv',num:'▶',part:S.querySelector('.part').textContent.trim(),title:S.querySelector('h2').textContent.trim(),box:box(S.querySelector('.pvbody')),gifs:[...S.querySelectorAll('.pvbody figure.gif')].map(f=>({src:f.querySelector('img').src,cap:f.querySelector('figcaption').textContent.trim()}))};}
      if(S.classList.contains('cover')){return {kind:'cover',pno:S.querySelector('.pno').textContent.trim(),title:S.querySelector('h1').textContent.trim(),lead:runs(S.querySelector('.plead')),
        toc:[...S.querySelectorAll('.toc li')].map(li=>({n:li.querySelector('b').textContent.trim(),t:li.querySelector('span').textContent.trim()}))};}
      const ex=S.querySelector('.ex');const goal=[];
      if(ex)for(const c of ex.children){if(c.classList.contains('tag')||c.classList.contains('okg'))continue;
        if(c.tagName==='UL'){for(const li of c.children){goal.push({k:'li',r:runs(li)});for(const s of li.querySelectorAll(':scope>ul>li'))goal.push({k:'sub',r:runs(s)});}}
        else goal.push({k:c.classList.contains('duoh')?'h':'p',r:runs(c)});}
      const nb=[...S.querySelectorAll('.nb li')].map(li=>({box:box(li.querySelector('.blk svg')||li.querySelector('.blk')),r:runs(li.querySelector('p'))}));
      for(let i=nb.length-1;i>=0;i--)if(!nb[i].box)nb.splice(i,1);
      // 블록 묶음을 하나씩(두 기계 나란히는 칸마다) 나누고, 사이의 글은 따로 모은다
      const units=el=>{if(!el)return null;const u=[],notes=[];let cur='';
        const flush=()=>{if(cur.trim())notes.push(cur.trim().replace(/\\s+/g,' '));cur='';};
        for(const c of el.childNodes){if(c.nodeType===3){cur+=c.textContent;continue;}
          if(c.tagName!=='DIV'){cur+=c.textContent;continue;}
          flush();if(c.classList.contains('duo')){for(const col of c.children){let lab=[];for(const k of col.children){if(k.tagName==='DIV'&&k.querySelector('svg')){u.push({box:box(k),label:lab.join('\\n')});lab=[];}else if(k.tagName==='UL'){for(const li of k.children)lab.push('· '+li.textContent.trim().replace(/\\s+/g,' '));}else{const t=k.textContent.trim().replace(/\\s+/g,' ');if(t)lab.push(t);}}if(lab.length)notes.push(...lab);}}else u.push({box:box(c),label:''});}
        flush();return {u:u.filter(x=>x.box&&x.box.width>2&&x.box.height>2),notes};};
      const cd=units(S.querySelector('.cd .svg')),an=units(S.querySelector('.an .svg'));
      return {kind:'step',num:S.querySelector('.num').textContent.trim(),part:S.querySelector('.part').textContent.trim(),title:S.querySelector('h2').textContent.trim(),
        goal,nb,cd,an,okg:(S.querySelector('.okg img')||{}).src||null,quiz:[...S.querySelectorAll('.quiz[data-quiz]')].map(z=>({q:z.querySelector('.qq').textContent.trim(),c:[...z.querySelectorAll('.qc button')].map(x=>({t:x.textContent.trim().replace(/\\s+/g,' '),ok:x.hasAttribute('data-ok')})),a:z.querySelector('.qa').textContent.trim().replace(/\\s+/g,' ')})),quizT:[...S.querySelectorAll('.tbody .quiz')].map(z=>({q:z.querySelector('.qq').textContent.trim(),t:z.querySelector('.qa').textContent.trim().replace(/\\s+/g,' '),a:z.querySelector('.qw').textContent.trim().replace(/\\s+/g,' ')}))};})()`);
    const rec = { id, ...info };
    const snap = async (bx, name) => { await b.shot(`${out}/${name}`, bx); return { img: name, w: bx.width, h: bx.height }; };
    if (info.kind === "pv") { rec.pic = await snap(info.box, `${id}-pv.png`);   // 움직이는 GIF는 파일 그대로 (PowerPoint에서 움직인다)
      rec.gifs = info.gifs.map((g, k) => { const f = `${id}-gif${k}.gif`; writeFileSync(`${out}/${f}`, Buffer.from(g.src.split(",")[1], "base64")); return { img: f, cap: g.cap }; }); }
    if (info.okg) { rec.okg = `${id}-ok.gif`; writeFileSync(`${out}/${rec.okg}`, Buffer.from(info.okg.split(",")[1], "base64")); }
    if (info.kind === "step") {
      rec.nb = []; for (const [k, x] of info.nb.entries()) rec.nb.push({ ...(await snap(x.box, `${id}-nb${k}.png`)), r: x.r });
      for (const k of ["cd", "an"]) if (info[k]) { const u = []; for (const [j, bx] of info[k].u.entries()) u.push({ ...(await snap(bx.box, `${id}-${k}${j}.png`)), label: bx.label }); rec[k] = { u, notes: info[k].notes }; }
    }
    deck.push(rec); console.log(id, info.kind);
  }
} finally { await b.close(); }
writeFileSync(`${out}/deck.json`, JSON.stringify(deck, null, 1));
