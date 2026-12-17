// 최소 CDP 헬퍼: Edge 헤드리스를 띄우고 한 탭을 조종한다 (탭이 바뀌면 다시 붙음)
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
export async function launch({ port = 9333, profile, w = 1600, h = 1000 } = {}) {
  mkdirSync(profile, { recursive: true });
  const proc = spawn(EDGE, [`--headless=new`, `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    `--window-size=${w},${h}`, "--no-first-run", "--no-default-browser-check", "--lang=ko-KR", "about:blank"], { stdio: "ignore" });
  const keep = setInterval(() => {}, 1000);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const list = async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).filter(t => t.type === "page");
  let closing = false, ws, id = 0, pending = new Map(), seen = new Set(), ready;
  async function connect() {
    let pages = [];
    for (let i = 0; i < 150; i++) { try { pages = await list(); if (pages.length) break; } catch {} await sleep(200); }
    if (!pages.length) { await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" }); await sleep(500); pages = await list(); }
    const page = pages.find(p => !seen.has(p.id)) || pages[pages.length - 1];
    seen.add(page.id); console.log("[cdp] attach", page.id.slice(0,6), page.url.slice(0,60));
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise(r => ws.addEventListener("open", r, { once: true }));
    ws.addEventListener("message", ev => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); }
    });
    ws.addEventListener("close", () => { if (closing) return; for (const { rej } of pending.values()) rej(new Error("closed")); pending.clear(); ready = sleep(1500).then(connect); });
    await raw("Page.enable"); await raw("Runtime.enable"); await raw("DOM.enable");
    await raw("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  }
  const raw = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const send = async (method, params) => { await ready; return raw(method, params); };
  ready = connect(); await ready;
  const api = {
    send, sleep,
    async eval(expr) { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400)); return r.result.value; },
    async goto(url) { await send("Page.navigate", { url }); await api.waitFor("document.readyState==='complete'", 60000); },
    async waitFor(expr, t = 30000) { const end = Date.now() + t; while (Date.now() < end) { try { if (await api.eval(expr)) return true; } catch {} await sleep(400); } throw new Error("timeout: " + expr); },
    async shot(file, clip) { const r = await send("Page.captureScreenshot", { format: "png", ...(clip ? { clip: { ...clip, scale: 1 } } : {}) }); writeFileSync(file, Buffer.from(r.data, "base64")); },
    async resize(W, H) { await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false }); await sleep(900); },
    async rect(sel) { return api.eval(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}})()`); },
    async close() { closing = true; clearInterval(keep); try { const v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); const b = new WebSocket(v.webSocketDebuggerUrl); await new Promise(r => b.addEventListener("open", r, { once: true })); b.send(JSON.stringify({ id: 1, method: "Browser.close" })); await sleep(500); } catch {} try { ws.close(); } catch {} proc.kill(); }
  };
  return api;
}
