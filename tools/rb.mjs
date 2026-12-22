// MakeCode 공식 렌더러로 블록 SVG를 받아 온다: node rb.mjs specs.json out.json
import { launch } from "./cdp.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
const S = fileURLToPath(new URL("./.work", import.meta.url)); mkdirSync(S + "/cap", { recursive: true }); mkdirSync(S + "/cap2", { recursive: true });
const [specFile, outFile] = process.argv.slice(2);
const specs = JSON.parse(readFileSync(specFile, "utf8"));
const T = { a: { host: "https://arcade.makecode.com", pkg: "radio,arcade-text=github:microsoft/arcade-text#v1.3.0,carnival=github:microsoft/arcade-carnival#v0.0.7" },
            m: { host: "https://makecode.microbit.org", pkg: "radio,pxt-cutebotpro=github:elecfreaks/pxt-cutebot-pro#v1.0.55" } };
const out = {};
for (const t of ["a", "m"]) {
  const list = specs.filter(s => (s.t || "a") === t); if (!list.length) continue;
  const b = await launch({ profile: S + "/cap/profile-render-" + t + (process.env.PN || ""), port: (t === "a" ? 9351 : 9352) + 20 * (+process.env.PN || 0), w: 1400, h: 900 });
  try {
    await b.goto(T[t].host + "/404probe");
    await b.eval(`(()=>{document.body.innerHTML='<div id=host></div>';window.__m=[];addEventListener('message',e=>__m.push(e.data));const f=document.createElement('iframe');f.id='r';f.src='${T[t].host}/---docs?render=1&lang=ko';document.body.appendChild(f);return 1})()`);
    await b.waitFor(`__m.some(m=>m&&m.type==='renderready')`, 120000);
    for (const s of list) {
      await b.eval(`document.getElementById('r').contentWindow.postMessage({type:'renderblocks',id:${JSON.stringify(s.id)},code:${JSON.stringify(s.code)},options:Object.assign({package:${JSON.stringify(T[t].pkg)}},${JSON.stringify(s.opts||{})})},'*')`);
      await b.waitFor(`__m.some(m=>m&&m.type==='renderblocks'&&m.id===${JSON.stringify(s.id)})`, 180000);
      const svg = await b.eval(`__m.find(m=>m.type==='renderblocks'&&m.id===${JSON.stringify(s.id)}).svg||''`);
      out[s.id] = svg; console.log(s.id, svg.length);
    }
  } finally { await b.close(); }
}
writeFileSync(outFile, JSON.stringify(out));
