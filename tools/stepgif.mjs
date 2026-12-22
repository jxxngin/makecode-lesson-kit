// 단계마다 그 단계까지 만든 코드로 시뮬레이터를 돌려 GIF 재료(프레임)를 찍는다. 한 차시에 브라우저 한 번.
// node stepgif.mjs <예제.hex> <programs.json> <출력폴더> [포트]
//   programs.json: [{ "id":"l7-3", "code":"…main.ts…"(없으면 hex 그대로), "ms":3500, "skip":안내글 수, "inputs":["ArrowRight","z"], "hold":450, "every":650, "wait":0 }]
//   결과: <출력폴더>/<id>/fNNN.png, frames.json  → gifs.py가 GIF로 묶는다
import { launch } from "./cdp.mjs";
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
const [hex, progFile, out, port = "9401"] = process.argv.slice(2);
const progs = JSON.parse(readFileSync(progFile, "utf8"));
const b = await launch({ profile: fileURLToPath(new URL("./.work/cap/profile-sg" + port, import.meta.url)), port: +port, w: 1400, h: 1000 });
// 화면 속 게임기 버튼 자리 (311×366 기준). 키보드 입력은 시뮬레이터에 들어가지 않는다
const P = { z: [267, 278], x: [228, 323], ArrowRight: [95, 298], ArrowLeft: [25, 298], ArrowUp: [60, 263], ArrowDown: [60, 333] };
const rect = () => b.eval(`(()=>{const f=[...document.querySelectorAll('#simulators iframe')].filter(f=>f.getBoundingClientRect().width>50).pop();if(!f)return null;const r=f.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}})()`);
const press = async (r, type, k) => { const x = r.x + P[k][0] * r.width / 311, y = r.y + P[k][1] * r.height / 366; if (type === "mousePressed") await b.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y }); await b.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }); };
const clickText = re => b.eval(`(()=>{const c=[...document.querySelectorAll('button,[role=button],[role=menuitem],[role=tab],.ui.card')].filter(x=>${re}.test(x.textContent.trim())&&x.getBoundingClientRect().width>0);const e=c.pop();if(e)e.click();return !!e})()`);
try {
  await b.goto("https://arcade.makecode.com/?lang=ko&nocookiebanner=1");
  await b.waitFor(`[...document.querySelectorAll('button,[role=button]')].some(x=>x.textContent.trim()==='가져오기')`, 120000);
  await b.eval(`[...document.querySelectorAll('button,[role=button]')].find(x=>x.textContent.trim()==='가져오기').click();1`); await b.sleep(1200);
  await b.eval(`(()=>{const c=[...document.querySelectorAll('.ui.card,button,[role=button]')].find(x=>/파일 가져오기|Import File/i.test(x.textContent));if(c)c.click();return !!c})()`);
  await b.waitFor(`!!document.querySelector('input[type=file]')`, 20000);
  const { root } = await b.send("DOM.getDocument", { depth: -1 });
  const { nodeId } = await b.send("DOM.querySelector", { nodeId: root.nodeId, selector: "input[type=file]" });
  await b.send("DOM.setFileInputFiles", { nodeId, files: [hex] }); await b.sleep(1000);
  await b.eval(`(()=>{const c=[...document.querySelectorAll('button,[role=button]')].find(x=>/(계속 진행|Go ahead)/.test(x.textContent)&&x.closest('.modal,.ui.modal,[role=dialog]'));if(c)c.click();return !!c})()`);
  await b.waitFor(`(()=>{const f=document.querySelector('#simulators iframe');return f&&f.getBoundingClientRect().width>50})()`, 120000);
  await b.sleep(6000);
  if (progs.some(p => p.code)) {
    await b.waitFor(`[...document.querySelectorAll('[role=menuitem],[role=tab],button,a,div.item')].some(x=>/JavaScript/.test(x.textContent)&&x.textContent.trim().length<20)`, 60000);
    await b.eval(`[...document.querySelectorAll('[role=menuitem],[role=tab],button,a,div.item')].filter(x=>/JavaScript/.test(x.textContent)&&x.textContent.trim().length<20).pop().click();1`);
    await b.waitFor(`typeof monaco!=='undefined'&&monaco.editor.getModels().some(m=>/main\\.ts$/.test(m.uri.path||m.uri.toString()))`, 40000);
  }
  for (const p of progs) {
    if (p.code) await b.eval(`(()=>{const m=monaco.editor.getModels().find(m=>/main\\.ts$/.test(m.uri.path||m.uri.toString()));m.setValue(${JSON.stringify(p.code)});return 1})()`);
    await b.sleep(p.code ? 2500 : 300);
    // 처음부터 다시 돌린다 (새로고침 단추)
    await b.eval(`(()=>{const e=document.querySelector('.restart-button,[aria-label*="다시 시작"],[title*="다시 시작"],[aria-label*="Restart"]');if(e)e.click();return !!e})()`);
    await b.sleep(2600);
    { const q = await rect(); if (q) { const x = q.x + q.width / 2, y = q.y + q.height * .32; for (const type of ["mousePressed", "mouseReleased"]) await b.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }); } }   // 소리 때문에 ▶ 화면이 뜨면 눌러서 시작
    await b.sleep(p.boot ?? 1600);
    const err = await b.eval(`(()=>{if(typeof monaco==='undefined')return [];return monaco.editor.getModelMarkers({}).filter(m=>m.severity>=8).map(m=>m.startLineNumber+': '+m.message).slice(0,3)})()`);
    if (err.length) console.log("코드 오류", p.id, err.join(" | "));
    let r = await rect();
    for (let i = 0; i < (p.skip || 0); i++) { await b.sleep(900); await press(r, "mousePressed", "z"); await b.sleep(200); await press(r, "mouseReleased", "z"); await b.sleep(1300); }
    if (p.wait) await b.sleep(p.wait);
    r = await rect(); const fd = `${out}/${p.id}`; rmSync(fd, { recursive: true, force: true }); mkdirSync(fd, { recursive: true });
    const ins = p.inputs || [], times = [], t0 = Date.now(); let k = 0, held = null, at = 0, next = p.first ?? 300;
    const clip = { x: r.x + r.width * .032, y: r.y + r.height * .03, width: r.width * .936, height: r.height * .59, scale: 1 };   // 게임기 화면만
    while (Date.now() - t0 < (p.ms || 3500)) {
      const t = Date.now() - t0;
      if (held && t - at > (held === "z" || held === "x" ? 150 : p.hold || 450)) { await press(r, "mouseReleased", held); held = null; }
      if (!held && ins.length && t > next) { held = ins[k++ % ins.length]; at = t; next = t + (p.every || 650); if (held === "-") held = null; else await press(r, "mousePressed", held); }
      const s = await b.send("Page.captureScreenshot", { format: "png", clip });
      writeFileSync(`${fd}/f${String(times.length).padStart(3, "0")}.png`, Buffer.from(s.data, "base64")); times.push(t);
      await b.sleep(30);
    }
    if (held) await press(r, "mouseReleased", held);
    writeFileSync(`${fd}/frames.json`, JSON.stringify(times)); console.log("녹화", p.id, times.length);
  }
  if (process.env.FULL) await b.shot(`${out}/full.png`);
} finally { await b.close(); }
