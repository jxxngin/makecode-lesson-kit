// 단계마다 "이렇게 되면 성공" GIF를 찍는다: 그 단계까지 쌓인 코드를 편집기에 넣고 시뮬레이터를 녹화한다.
// node hex2lesson/stepgifs.mjs <단원 폴더> [단계 번호,...]   → <단원 폴더>/stepgif/<단계 id>.gif
// 단계에 "gif": false 를 적으면 찍지 않고, "gif": {"inputs": ["ArrowRight","z"], "ms": 5000, "tail": "녹화할 때만 덧붙일 코드"} 로 바꿀 수 있다.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve, dirname } from "node:path";
import { parseMain } from "./parse.mjs";
import { fileURLToPath } from "node:url";
const TOOLS = resolve(dirname(fileURLToPath(import.meta.url)), ".."), dir = resolve(process.argv[2]), only = (process.argv[3] || "").split(",").filter(Boolean).map(Number);
const L = JSON.parse(readFileSync(join(dir, "lesson.json"), "utf8")), MAIN = readFileSync(join(dir, L.project || "project", "main.ts"), "utf8").replace(/\r\n/g, "\n"), P = parseMain(MAIN);
if (!L.sid) { console.error("먼저 build.mjs --only blocks 를 돌려요 (단계 id가 그때 정해져요)."); process.exit(1); }
// 새 종류와 변수 선언은 예제에서 그대로 가져온다
const head = ((MAIN.match(/^namespace SpriteKind \{[\s\S]*?^\}/m) || [""])[0] + "\n" + (MAIN.match(/^let \w+(?:: [^=\n]+)? = [^\n`]*$/gm) || []).join("\n"));
const st = new Set(), ev = new Set(), ps = [];
for (const s of L.steps) {
  for (const r of s.adds || []) { const m = r.match(/^(start|ev):(\d+)$/); if (m) (m[1] === "start" ? st : ev).add(+m[2]); }
  if (s.gif === false || s.final || !(s.adds || []).length || (only.length && !only.includes(s.n))) continue;
  const S = [...st].sort((a, b) => a - b).map(i => P.start[i]), E = [...ev].sort((a, b) => a - b).map(i => P.events[i]), g = s.gif || {}, has = b => E.some(e => e.head === `controller.${b}.onEvent`);
  const keys = [...(has("A") ? ["z"] : []), ...(S.some(x => x.key === "controller.moveSprite") ? ["ArrowRight", "ArrowUp", "ArrowLeft", "ArrowDown"] : ["right", "up"].filter(has).map(b => "Arrow" + b[0].toUpperCase() + b.slice(1))), ...(has("B") ? ["x"] : [])];
  ps.push({ id: `${L.sid}-${s.n}`, code: [head, ...E.map(e => e.text), ...S.map(x => x.text), g.tail || ""].join("\n"), ms: 3600, skip: S.filter(x => ["game.showLongText", "game.splash"].includes(x.key)).length, inputs: keys, ...g });
}
const W = join(dir, "stepgif-work"); mkdirSync(W, { recursive: true }); mkdirSync(join(dir, "stepgif"), { recursive: true });
writeFileSync(join(W, "programs.json"), JSON.stringify(ps, null, 1)); console.log("단계 GIF", ps.map(p => p.id.split("-")[1] + "단계").join(" "));
execFileSync("node", ["stepgif.mjs", resolve(L.hex), join(W, "programs.json"), join(W, "frames"), "9391"], { cwd: TOOLS, stdio: "inherit", timeout: 600000 });
const site = execFileSync("pip", ["show", "pillow"]).toString().match(/Location: (.*)/)[1].trim();
execFileSync("python", ["-I", join(TOOLS, "gifs.py"), site, join(W, "frames"), join(dir, "stepgif")], { stdio: "inherit" });
