// 예제 hex를 MakeCode Arcade 편집기에서 '가져오기'로 열고 시뮬레이터 화면을 찍는다.
// node sim-shot.mjs <예제.hex 절대경로> <출력 접두어> [동작 JSON 파일]
//   동작: [{"wait":ms},{"key":"z"},{"hold":"ArrowRight","ms":800},{"shot":"이름"},{"full":1}]
//   키: z(A 버튼), x(B 버튼), 화살표. 기본: 4초 기다렸다가 한 장
import { launch } from "./cdp.mjs";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
const [hex, out, actJson] = process.argv.slice(2);
const acts = actJson ? JSON.parse(readFileSync(actJson, "utf8")) : [{ wait: 4000 }, { shot: "a" }];
mkdirSync(dirname(out), { recursive: true });
const b = await launch({ profile: fileURLToPath(new URL("./.work/cap/profile-sim" + (process.env.PN || ""), import.meta.url)), port: 9500 + (+process.env.PN || 0), w: 1400, h: 1000 });
const KEYS = { z: ["z", "KeyZ", 90], x: ["x", "KeyX", 88], ArrowRight: ["ArrowRight", "ArrowRight", 39], ArrowLeft: ["ArrowLeft", "ArrowLeft", 37], ArrowUp: ["ArrowUp", "ArrowUp", 38], ArrowDown: ["ArrowDown", "ArrowDown", 40] };
const key = async (k, type) => { const [kk, code, vk] = KEYS[k]; await b.send("Input.dispatchKeyEvent", { type, key: kk, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }); };
const click = async (x, y) => { for (const type of ["mousePressed", "mouseReleased"]) await b.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }); };
const simRect = () => b.eval(`(()=>{const f=document.querySelector('#simulators iframe')||document.querySelector('#simulators');if(!f)return null;const r=f.getBoundingClientRect();return r.width>50?{x:r.x,y:r.y,width:r.width,height:r.height}:null})()`);
try {
  await b.goto("https://arcade.makecode.com/?lang=ko&nocookiebanner=1");
  await b.waitFor(`[...document.querySelectorAll('button,[role=button]')].some(x=>x.textContent.trim()==='가져오기')`, 120000);
  await b.eval(`[...document.querySelectorAll('button,[role=button]')].find(x=>x.textContent.trim()==='가져오기').click();1`);
  await b.sleep(1500);
  // 가져오기 창: 파일 고르는 칸에 hex를 넣는다
  await b.eval(`(()=>{const c=[...document.querySelectorAll('.ui.card,button,[role=button]')].find(x=>/파일 가져오기|Import File/i.test(x.textContent));if(c)c.click();return !!c})()`);
  await b.sleep(1500);
  const { root } = await b.send("DOM.getDocument", { depth: -1, pierce: false });
  const { nodeId } = await b.send("DOM.querySelector", { nodeId: root.nodeId, selector: "input[type=file]" });
  if (!nodeId) throw new Error("파일 칸을 못 찾음");
  await b.send("DOM.setFileInputFiles", { nodeId, files: [hex] });
  await b.sleep(1500); await b.shot(`${out}-dialog.png`);
  await b.eval(`(()=>{const c=[...document.querySelectorAll('button,[role=button]')].find(x=>/(계속 진행|가져오기|확인|Go ahead|Import)/.test(x.textContent.trim())&&x.closest('.modal,.ui.modal,[role=dialog]'));if(c)c.click();return !!c})()`);
  await b.waitFor(`(()=>{const f=document.querySelector('#simulators iframe');return f&&f.getBoundingClientRect().width>50})()`, 120000).catch(async e => { await b.shot(`${out}-debug.png`); throw e; });
  await b.sleep(10000);   // 시뮬레이터가 게임을 불러올 때까지
  for (const a of acts) {
    if (a.wait) await b.sleep(a.wait);
    if (a.key || a.hold) {   // 화면 속 게임기 버튼을 마우스로 누른다 (311×366 기준 자리)
      const r = await simRect(); const P = { z: [267, 278], x: [228, 323], ArrowRight: [95, 298], ArrowLeft: [25, 298], ArrowUp: [60, 263], ArrowDown: [60, 333] }[a.key || a.hold];
      const X = r.x + P[0] * r.width / 311, Y = r.y + P[1] * r.height / 366;
      await b.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: X, y: Y });
      await b.send("Input.dispatchMouseEvent", { type: "mousePressed", x: X, y: Y, button: "left", clickCount: 1 });
      await b.sleep(a.ms || 150);
      await b.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: X, y: Y, button: "left", clickCount: 1 }); await b.sleep(250);
    }
    if (a.full) await b.shot(`${out}-full.png`);
    if (a.drawer) {   // 블록 서랍 하나를 열어 찍는다
      await b.eval(`(()=>{const t=[...document.querySelectorAll(".blocklyTreeRow, [role=treeitem], .blocklyToolboxCategory, .blocklyTreeLabel")].filter(x=>x.textContent.includes(${JSON.stringify(a.drawer)})).pop();if(t)t.click();return !!t})()`); await b.sleep(1500);
      await b.shot(`${out}-drawer-${a.drawer}.png`); console.log("drawer", a.drawer);
    }
    if (a.record) {   // 핵심 장면 녹화: 버튼을 번갈아 누르며 화면을 계속 찍는다 → <out>-<이름>-frames/fNNN.png, frames.json(찍은 시각)
      const r = await simRect(); const fd = `${out}-${a.record}-frames`; mkdirSync(fd, { recursive: true });
      const P = { z: [267, 278], x: [228, 323], ArrowRight: [95, 298], ArrowLeft: [25, 298], ArrowUp: [60, 263], ArrowDown: [60, 333] };
      const ins = a.inputs || []; const t0 = Date.now(); let k = 0, held = null, heldAt = 0, next = 400; const times = [];
      const press = async (type, key) => { const [px, py] = P[key]; const X = r.x + px * r.width / 311, Y = r.y + py * r.height / 366; if (type === "mousePressed") await b.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: X, y: Y }); await b.send("Input.dispatchMouseEvent", { type, x: X, y: Y, button: "left", clickCount: 1 }); };
      while (Date.now() - t0 < (a.ms || 5000)) {
        const t = Date.now() - t0;
        if (held && t - heldAt > (held === "z" || held === "x" ? 150 : 450)) { await press("mouseReleased", held); held = null; }
        if (!held && ins.length && t > next) { held = ins[k++ % ins.length]; heldAt = t; next = t + (a.every || 700); await press("mousePressed", held); }
        const s = await b.send("Page.captureScreenshot", { format: "png", clip: { ...r, scale: 1 } });
        writeFileSync(`${fd}/f${String(times.length).padStart(3, "0")}.png`, Buffer.from(s.data, "base64")); times.push(t);
      }
      if (held) await press("mouseReleased", held);
      writeFileSync(`${fd}/frames.json`, JSON.stringify(times)); console.log("record", a.record, times.length, "frames");
    }
    if (a.assets) {   // 애셋 탭: 이 프로젝트의 그림·타일·타일맵 모음
      await b.eval(`[...document.querySelectorAll('[role=menuitem],[role=tab],button,a,div.item')].filter(x=>x.textContent.includes('애셋')).pop().click();1`); await b.sleep(3000);
      const r = await b.eval(`(()=>{const e=document.querySelector('.asset-editor-gallery, .asset-gallery, #assetEditor, .asset-editor-outer');if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}})()`);
      console.log("assets tab");
      // 카드마다 눌러 왼쪽 미리 보기 칸을 찍는다
      const cards = await b.eval(`[...document.querySelectorAll('.asset-editor-card, .asset-card')].filter(c=>!c.querySelector('.fa-plus,.icon.plus')&&c.getBoundingClientRect().width>20).map(c=>{const r=c.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})`);
      console.log("cards", cards.length); var meta = [];
      for (const [i, [x, y]] of cards.entries()) {
        await b.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 }); await b.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 }); await b.sleep(700);
        // 미리 보기 그림을 원래 크기로 저장 (img 또는 canvas)
        const info = await b.eval(`(()=>{const e=document.querySelector('.asset-editor-sidebar, .asset-sidebar, .asset-editor-sidebar-info');if(!e)return null;const im=e.querySelector('img,canvas');const name=(e.querySelector('.asset-editor-sidebar-name, .name, h3, .asset-name')||{}).textContent||'';const meta=e.innerText.replace(/\\s+/g,' ').slice(0,200);let url=null,w=0,h=0;if(im){if(im.tagName==='IMG'){url=im.src;w=im.naturalWidth;h=im.naturalHeight}else{url=im.toDataURL();w=im.width;h=im.height}}return {name,meta,url,w,h}})()`);
        const m = info && info.url && info.url.match(/^data:image\/(png|bmp|gif|jpeg);base64,(.*)$/);
        if (m) writeFileSync(`${out}-raw${String(i).padStart(2, "0")}.${m[1]}`, Buffer.from(m[2], "base64"));
        if (info && /타일맵/.test(info.meta)) {   // 타일맵은 편집기를 열어 지도 전체를 찍는다
          await b.eval(`[...document.querySelectorAll('.asset-editor-sidebar button, .asset-editor-sidebar .ui.button')].find(x=>x.textContent.includes('편집')).click();1`); await b.sleep(2500);
          await b.shot(`${out}-editor.png`);
          const u = await b.eval(`(()=>{const c=document.querySelector('canvas.paint-surface.main');return c?c.toDataURL('image/png'):null})()`);
          if (u) writeFileSync(`${out}-tilemap${String(i).padStart(2, "0")}.png`, Buffer.from(u.split(",")[1], "base64"));
          await b.eval(`(()=>{const d=[...document.querySelectorAll('button,.ui.button')].find(x=>/^(완료|Done)$/.test(x.textContent.trim()));if(d)d.click();return !!d})()`); await b.sleep(1500);
        }
        if (a.assets === "map" && info && /타일맵/.test(info.meta) && existsSync(`${out}-tilemap${String(i).padStart(2, "0")}.png`)) break;   // 지도 하나만
        if (info) { meta.push({ i, meta: info.meta, w: info.w, h: info.h, src: (info.url || "").slice(0, 30) }); }
      }
      writeFileSync(`${out}-assets.json`, JSON.stringify(meta, null, 1));
    }
    if (a.shot) { const r = await simRect(); if (!r) { await b.shot(`${out}-${a.shot}-nosim.png`); console.log("시뮬레이터 못 찾음"); continue; } await b.shot(`${out}-${a.shot}.png`, r); console.log("shot", a.shot); }
  }
} finally { await b.close(); }
