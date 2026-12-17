// 미리보기(GIF + 나오는 것들)를 만든다. 예제 코드를 읽어 누를 버튼을 정하고 시뮬레이터에서 녹화한다.
// node hex2lesson/preview.mjs <단원 폴더> [--ms 6000]
// lesson.json에 "preview": {"skip": 2, "inputs": ["ArrowRight","z"], "ms": 6000, "wait": 0} 를 적으면 그것을 쓴다.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve, dirname } from "node:path";
import { parseMain } from "./parse.mjs";
import { fileURLToPath } from "node:url";
const TOOLS = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const dir = resolve(argv.find(a => !a.startsWith("--")));
const L = JSON.parse(readFileSync(join(dir, "lesson.json"), "utf8"));
const P = parseMain(readFileSync(join(dir, L.project || "project", "main.ts"), "utf8"));
const pv = L.preview || {};
// 시작 안내 글(긴 텍스트·타이틀) 수만큼 A를 눌러 넘긴다
const skip = pv.skip ?? P.start.filter(s => ["game.showLongText", "game.splash"].includes(s.key)).length;
// 누를 버튼: 방향키 이동이 있으면 오른쪽·왼쪽·위·아래, 버튼 이벤트가 있으면 그 버튼
const ins = pv.inputs || (() => {
  const keys = []; const heads = P.events.map(e => e.head);
  const has = b => heads.some(h => h === `controller.${b}.onEvent`);
  const move = P.start.some(s => s.key === "controller.moveSprite");
  if (move) keys.push("ArrowRight", "ArrowRight", "ArrowUp", "ArrowLeft", "ArrowDown");
  if (has("right") && !move) keys.push("ArrowRight", "ArrowRight");
  if (has("up")) keys.splice(1, 0, "ArrowUp");
  if (has("A")) keys.splice(2, 0, "z");
  if (has("B")) keys.splice(4, 0, "x");
  return keys.length ? keys : ["z"];
})();
const acts = [{ wait: pv.wait || 500 }];
for (let i = 0; i < skip; i++) acts.push({ key: "z", ms: 250 }, { wait: 2600 });
acts.push({ wait: 600 }, { record: "play", ms: pv.ms || +(argv[argv.indexOf("--ms") + 1] || 0) || 6000, inputs: ins, every: pv.every || 650 }, { assets: 1 });
const D = join(dir, "pv"); rmSync(D, { recursive: true, force: true }); mkdirSync(D, { recursive: true });
writeFileSync(join(D, "acts.json"), JSON.stringify(acts));
console.log(`녹화: 안내 글 ${skip}개 넘기고, 버튼 ${ins.join(" ")}`);
execFileSync("node", ["sim-shot.mjs", resolve(L.hex), join(D, "sim"), join(D, "acts.json")], { cwd: TOOLS, stdio: "inherit", timeout: 600000 });
const site = execFileSync("pip", ["show", "pillow"]).toString().match(/Location: (.*)/)[1].trim();
execFileSync("python", ["-I", join(TOOLS, "hex2lesson", "pv.py"), site, dir], { stdio: "inherit" });
