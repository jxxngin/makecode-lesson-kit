// 렌더된 블록 SVG를 다듬는다: ? 칸, ? 블록, 생략 줄, 강조, 스타일 인라인
// node post.mjs specs.json raw.json clean.json
import { launch } from "./cdp.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
const S = fileURLToPath(new URL("./.work", import.meta.url)); mkdirSync(S + "/cap", { recursive: true }); mkdirSync(S + "/cap2", { recursive: true });
const [specFile, rawFile, outFile] = process.argv.slice(2);
const specs = JSON.parse(readFileSync(specFile, "utf8")), raw = JSON.parse(readFileSync(rawFile, "utf8"));
const b = await launch({ profile: S + "/cap/profile-post" + (process.env.PN || ""), port: 9353 + 20 * (+process.env.PN || 0), w: 1400, h: 900 });
const fn = `(function(svgText, spec){
  const host=document.getElementById('host'); host.innerHTML=svgText; const svg=host.querySelector('svg');
  const q=new Set(spec.q||[]); const NS='http://www.w3.org/2000/svg';
  const txt=(parent,x,y,s,css)=>{const t=document.createElementNS(NS,'text');t.setAttribute('x',x);t.setAttribute('y',y);t.setAttribute('dominant-baseline','central');t.textContent=s;Object.assign(t.style,css);parent.appendChild(t);return t;};
  const font=(()=>{const t=svg.querySelector('text.blocklyText');const c=getComputedStyle(t);return {fontFamily:c.fontFamily,fontSize:c.fontSize,fontWeight:c.fontWeight};})();
  const ownTexts=blk=>[...blk.querySelectorAll('text')].filter(t=>t.closest('g.blocklyBlock')===blk);
  // 0) 부르는 블록 때문에 딸려 온 빈 함수 덩어리는 뺀다 (함수를 새로 만드는 그림은 spec.keepFn)
  const canvas=svg.querySelector('g.blocklyBlockCanvas')||svg.querySelector('g.blocklyBlock').parentElement; const tops=[...canvas.children].filter(c=>c.classList.contains('blocklyBlock'));
  if(tops.length>1&&!spec.keepFn){ for(const t of tops){ if(/^함수/.test(t.textContent.replace(/\\s/g,''))&&!/^함수호출/.test(t.textContent.replace(/\\s/g,''))&&!t.querySelector(':scope>g.blocklyBlock')&&canvas.querySelectorAll(':scope>g.blocklyBlock').length>1) t.remove(); }
    const left=[...canvas.children].filter(c=>c.classList.contains('blocklyBlock')); if(left.length<tops.length){ const pos=left.map(t=>[t,...(t.getAttribute('transform').match(/-?[\\d.]+/g)||[0,0]).map(Number)]); const mx=Math.min(...pos.map(p=>p[1])),my=Math.min(...pos.map(p=>p[2])); for(const [t,x,y] of pos) t.setAttribute('transform','translate('+(x-mx+20)+', '+(y-my+20)+')');
      let w=0,h=0; for(const [t,x,y] of pos){ const bb=t.getBBox(); w=Math.max(w,x-mx+bb.x+bb.width); h=Math.max(h,y-my+bb.y+bb.height); } w=Math.ceil(w)+2; h=Math.ceil(h)+2; svg.setAttribute('width',w); svg.setAttribute('height',h); svg.setAttribute('viewBox','0 0 '+w+' '+h); } }
  // 1) 블록 통째 바꾸기: 9999 = ? 블록, 98xx = 생략 줄
  for(const t of [...svg.querySelectorAll('text')]){
    const v=t.textContent.trim(); if(!/^(9999|98\\d\\d)$/.test(v)) continue;
    const sh=t.closest('g.blocklyBlock'); const blk=sh.parentElement.closest('g.blocklyBlock'); if(!blk) continue;
    const p=blk.querySelector(':scope>path.blocklyPath'); const bb=p.getBBox();
    [...blk.children].forEach(c=>{if(c!==p&&!c.classList.contains('blocklyBlock'))c.remove();}); [...blk.querySelectorAll(':scope>g.blocklyBlock')].forEach(c=>{ if(c.contains(t)) c.remove(); });
    if(v==='9999'){ p.setAttribute('fill','#b8bcc6'); p.setAttribute('stroke','#9ca1ad'); p.setAttribute('stroke-width','1');
      const qt=txt(blk,bb.width/2,bb.height/2,'?',{fontFamily:'Arial,sans-serif',fontSize:'24px',fontWeight:'700',fill:'#fff'}); qt.setAttribute('text-anchor','middle');
    } else { p.setAttribute('fill','none'); p.setAttribute('stroke','none'); txt(blk,4,bb.height/2,(spec.ell||{})[v]||'…',{...font,fontWeight:'400',fill:'#6b6f7a'}); }
  }
  // 2) ? 칸
  for(const t of [...svg.querySelectorAll('text')]){
    const v=t.textContent.replace(/\\u00a0/g," "); if(!(q.has(v)||/^777\\d$/.test(v))) continue;
    const blk=t.closest('g.blocklyBlock'); const w0=t.getComputedTextLength();
    t.textContent=spec.mark||'?'; const w1=t.getComputedTextLength(); const anchor=t.getAttribute('text-anchor');
    t.setAttribute('x',(+t.getAttribute('x')||0)+(w0-w1)/2); t.style.fill='#fff'; t.style.fontWeight='700';
    const p=blk.querySelector(':scope>path.blocklyPath');
    if(ownTexts(blk).some(o=>o!==t&&/^["“”]/.test(o.textContent.trim()))||/^string|text$/.test(blk.getAttribute('data-shape')||'')||blk.classList.contains('text')){ p.setAttribute('fill','rgba(255,255,255,.35)'); p.setAttribute('stroke','none'); for(const o of ownTexts(blk)) o.style.fill='#fff'; [...blk.querySelectorAll('rect')].forEach(r=>{r.style.fill='transparent';r.setAttribute('fill','transparent');}); }
    else if(ownTexts(blk).length===1){ p.setAttribute('fill','rgba(255,255,255,.35)'); p.setAttribute('stroke','none'); }
    else { const g=t.closest('g.blocklyField')||t.parentElement; const r=g.querySelector('rect'); const bb=g.getBBox();
      if(r){ r.setAttribute('fill','rgba(255,255,255,.35)'); r.setAttribute('stroke','none'); r.style.fill='rgba(255,255,255,.35)'; r.style.stroke='none'; }
      else { const rr=document.createElementNS(NS,'rect'); rr.setAttribute('x',bb.x-8);rr.setAttribute('y',bb.y-4);rr.setAttribute('width',bb.width+16);rr.setAttribute('height',bb.height+8);rr.setAttribute('rx',(bb.height+8)/2);rr.setAttribute('fill','rgba(255,255,255,.35)'); g.insertBefore(rr,g.firstChild); }
    }
    if(spec.noArrow){ const f=t.closest('g.blocklyField')||t.parentElement; const scope=ownTexts(blk).length===1?blk:f; [...scope.querySelectorAll('image')].filter(i=>i.closest('g.blocklyBlock')===blk).forEach(i=>i.remove()); t.setAttribute('x',(+t.getAttribute('x')||0)+6); }
  }
  // 3) 이미지 칸을 ?로
  if(spec.qimg) for(const blk of [...svg.querySelectorAll((spec.qimgCls||['screen_image_picker']).map(c=>'g.'+c).join(','))]){
    const p=blk.querySelector(':scope>path.blocklyPath'); const bb=p.getBBox(); [...blk.querySelectorAll('image, g.blocklyField')].forEach(e=>e.remove());
    p.setAttribute('fill','rgba(255,255,255,.35)'); p.setAttribute('stroke','none');
    const tt=txt(blk,0,bb.height/2,'?',{...font,fontWeight:'700',fill:'#fff'}); tt.setAttribute('x',bb.width/2-tt.getComputedTextLength()/2);
  }
  // 4) 새로 넣는 블록 강조
  for(const key of (spec.noHl?[]:spec.hl||[])) for(const blk of svg.querySelectorAll('g.blocklyBlock.'+key)){ const p=blk.querySelector(':scope>path.blocklyPath'); p.setAttribute('stroke','#ffd23f'); p.setAttribute('stroke-width','3'); }
  // 5) 스타일 인라인 후 style 제거
  for(const p of svg.querySelectorAll('.blocklyToggleRect')) p.setAttribute('fill','#fff'); for(const k of svg.querySelectorAll('.blocklyToggle')) for(const t of k.parentElement.querySelectorAll(':scope>text')) t.style.fill='#000';
  for(const t of svg.querySelectorAll('text')){ const c=getComputedStyle(t); t.setAttribute('style',\`font-family:\${c.fontFamily};font-size:\${c.fontSize};font-weight:\${c.fontWeight};fill:\${c.fill}\${c.textAnchor&&c.textAnchor!=='start'?';text-anchor:'+c.textAnchor:''}\`); t.removeAttribute('class'); t.removeAttribute('aria-hidden'); }
  for(const e of svg.querySelectorAll('path,rect,polygon')){ const c=getComputedStyle(e); if(!e.getAttribute('fill')) e.setAttribute('fill',c.fill); if(!e.getAttribute('stroke')&&c.stroke!=='none') e.setAttribute('stroke',c.stroke); if(c.display==='none'||c.visibility==='hidden') e.remove(); }
  for(const k of svg.querySelectorAll('.blocklyToggle')){ const t=[...k.parentElement.children].find(c=>c.tagName==='text'); const pg=k.querySelector('polygon'); if(!pg||!t) continue; const xs=pg.getAttribute('points').trim().split(' ').filter(Boolean).map(q=>+q.split(',')[0]); const tx=parseFloat((k.getAttribute('transform')||'translate(0').split('(')[1]); const cx=(tx||0)+(Math.min(...xs)+Math.max(...xs))/2; t.style.fontSize='12px'; t.style.textAnchor='middle'; t.setAttribute('x',cx); }
  // 생략 줄 글이 블록보다 길면 그림 폭을 넓혀 글이 잘리지 않게
  { const c=svg.querySelector('g.blocklyBlockCanvas')||svg.querySelector(':scope>g'); let R=0; const o=svg.getBoundingClientRect(), k=(svg.viewBox.baseVal.width||o.width)/o.width; for(const t of svg.querySelectorAll('text')) R=Math.max(R,(t.getBoundingClientRect().right-o.left)*k); const W=svg.viewBox.baseVal.width; if(W&&R>W+0.5){ const n=Math.ceil(R)+4; svg.setAttribute('width',n); svg.setAttribute('viewBox','0 0 '+n+' '+svg.viewBox.baseVal.height); } }
  svg.querySelectorAll('style').forEach(s=>s.remove());
  svg.querySelectorAll('.blocklyWorkspaceSelectionRing,.blocklyWorkspaceFocusRing,.blocklyConnectionIndicatorParent').forEach(e=>e.remove());
  for(const e of svg.querySelectorAll('*')){ for(const a of [...e.attributes]) if(/^(aria-|role|data-id|class)$/.test(a.name)||a.name.startsWith('aria-')) e.removeAttribute(a.name); if(e.id&&!svgText.includes('#'+e.id)) e.removeAttribute('id'); }
  svg.removeAttribute('class'); svg.removeAttribute('style'); svg.setAttribute('style','max-width:100%;height:auto;display:block');
  return svg.outerHTML;
})`;
try {
  await b.goto("about:blank"); await b.eval(`document.body.innerHTML='<div id=host></div>';1`);
  const out = {};
  for (const s of specs) { if (process.env.NOHL) s.noHl = 1; out[s.id] = await b.eval(`${fn}(${JSON.stringify(raw[s.id].replace(/ xmlns:ns[0-9]+="[^"]*"/g,"").replace(/ns[0-9]+:href=/g,"xlink:href=").replace(/<span[^>]*>[\s\S]*?<\/span>/g,""))}, ${JSON.stringify(s)})`); console.log(s.id, out[s.id].length); }
  writeFileSync(outFile, JSON.stringify(out));
  await b.eval(`document.body.style.background='#f4f5f7';document.body.innerHTML=${JSON.stringify(Object.values(out).map(x=>'<div style="margin:12px;display:inline-block;vertical-align:top">'+x+'</div>').join(''))};1`);
  await b.sleep(500); await b.shot(S + "/cap2/post.png");
} finally { await b.close(); }
