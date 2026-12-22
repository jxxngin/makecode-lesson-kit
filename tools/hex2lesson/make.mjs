// hex 하나로 교안 한 벌을 만든다: 설계 파일 초안 → 미리보기 GIF → 단계 GIF → 블록 그림·페이지·PPT → 점검.
// node hex2lesson/make.mjs <예제.hex> <단원 폴더> [--no 7차시] [--course course.json]
//   단원 폴더에 lesson.json이 이미 있으면 그것을 쓴다(사람이 고친 글을 지키기 위해). 다시 만들려면 plan.mjs --force.
import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const TOOLS = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const [hex, dir] = argv.filter((a, i) => !a.startsWith("--") && !(i > 0 && argv[i - 1].startsWith("--")));
if (!hex || !dir) { console.error("쓰는 법: node hex2lesson/make.mjs <예제.hex> <단원 폴더> [--no 7차시] [--course course.json]"); process.exit(1); }
const pass = ["--no", "--course"].flatMap(k => argv.includes(k) ? [k, argv[argv.indexOf(k) + 1]] : []);
const run = (f, a) => execFileSync("node", [join("hex2lesson", f), ...a], { cwd: TOOLS, stdio: "inherit" });
const D = resolve(dir);
console.log("1/4 설계 파일");
if (existsSync(join(D, "lesson.json"))) console.log("  lesson.json이 있어서 그대로 써요"); else run("plan.mjs", [resolve(hex), D, ...pass]);
console.log("2/4 미리보기 GIF와 나오는 것들");
if (existsSync(join(D, "pv", "pv.json"))) console.log("  pv/pv.json이 있어서 그대로 써요 (다시 찍으려면 preview.mjs)"); else run("preview.mjs", [D]);
console.log("3/4 블록 그림·단계 GIF·페이지·PPT");
if (!existsSync(join(D, "stepgif"))) { run("build.mjs", [D, "--only", "blocks"]); try { run("stepgifs.mjs", [D]); } catch { console.log("  단계 GIF를 다 찍지 못했어요. stepgifs.mjs로 다시 찍을 수 있어요."); } run("build.mjs", [D, "--norender"]); }
else run("build.mjs", [D]);
console.log("4/4 점검");
try { run("check.mjs", [D]); } catch { console.log("점검에서 고칠 것이 나왔어요. 위 목록을 보고 lesson.json을 고친 뒤 build.mjs --norender 로 다시 만들어요."); }
