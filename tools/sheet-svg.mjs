// 블록 그림 모음(contact sheet): node sheet-svg.mjs <clean.json> <출력.png>  — 이름표를 붙여 한 장에 모두 그린다
import { launch } from "./cdp.mjs";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const [file, out] = process.argv.slice(2);
const J = JSON.parse(readFileSync(file, "utf8"));
const b = await launch({ profile: fileURLToPath(new URL("./.work/cap/profile-sheet" + (process.env.PN || ""), import.meta.url)), port: 9361 + 20 * (+process.env.PN || 0), w: 1600, h: 900 });
try {
  await b.goto("about:blank");
  const html = Object.entries(J).map(([k, v]) => `<div style="margin:8px;display:inline-block;vertical-align:top;border:1px solid #ccc;padding:4px;background:#fff"><div style="font:bold 14px sans-serif;color:#c00">${k}</div><div style="zoom:.6">${v}</div></div>`).join("");
  await b.eval(`document.body.style.background='#f4f5f7';document.body.style.margin='0';document.body.innerHTML=${JSON.stringify(html)};1`);
  await b.sleep(600);
  const h = await b.eval("document.documentElement.scrollHeight");
  await b.resize(1600, Math.min(h, 12000)); await b.sleep(400);
  await b.shot(out);
} finally { await b.close(); }
console.log("sheet", out);
