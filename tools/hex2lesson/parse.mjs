// MakeCode Arcade main.ts를 블록 단위로 나눈다.
// 결과: { kinds:[새 종류], vars:{이름:"Sprite"|...}, start:[문장], events:[{head, key, args, body:[문장], text}] }
// 문장: { text, key(블록 종류), keys(안에 든 모든 블록 종류), target(대상 변수), assign(저장 변수), children(안쪽 문장, if/for) }

// 괄호·중괄호·대괄호와 `템플릿`, "문자열"을 건너뛰며 깊이 0에서 문장을 나눈다
export function splitStatements(src) {
  const out = []; let depth = 0, cur = "", i = 0;
  const push = () => { const t = cur.trim(); if (t) out.push(t); cur = ""; };
  while (i < src.length) {
    const c = src[i];
    if (c === "`" || c === '"' || c === "'") { const j = endOfString(src, i); cur += src.slice(i, j + 1); i = j + 1; continue; }
    if (c === "/" && src[i + 1] === "/") { const j = src.indexOf("\n", i); i = j < 0 ? src.length : j; continue; }
    if ("({[".includes(c)) depth++;
    if (")}]".includes(c)) depth--;
    cur += c; i++;
    if (depth === 0 && (c === "\n" || c === ";")) {
      // 다음 줄이 else로 이어지면 끊지 않는다
      const rest = src.slice(i).trimStart();
      if (/^else\b/.test(rest)) continue;
      push();
    }
  }
  push();
  return out;
}
function endOfString(s, i) { const q = s[i]; let j = i + 1; while (j < s.length) { if (s[j] === "\\") { j += 2; continue; } if (s[j] === q) return j; j++; } return s.length - 1; }

// 문장 안의 함수 호출 이름들 (그림·문자열은 건너뜀)
export function callKeys(text, vars) {
  const t = stripLiterals(text); const keys = [];
  for (const m of t.matchAll(/\b([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)+)\s*\(/g)) keys.push(normKey(m[1], vars));
  for (const m of t.matchAll(/\b(randint)\s*\(/g)) keys.push("randint");
  return keys;
}
export function stripLiterals(t) { return t.replace(/`[^`]*`/g, "``").replace(/"(?:\\.|[^"\\])*"/g, '""'); }
// 변수.메서드 → sprite.메서드, controller.A.onEvent → controller.onEvent
export function normKey(k, vars) {
  const p = k.split(".");
  if (vars && vars[p[0]]) return "sprite." + p.slice(1).join(".");
  if (p[0] === "controller" && p.length === 3 && p[2] === "onEvent") return "controller.onEvent";
  if (p[0] === "effects" && p.length === 3) return "effects." + p[2];
  return k;
}

export function parseStatement(text, vars) {
  const t = stripLiterals(text);
  const st = { text, keys: callKeys(text, vars) };
  let m;
  if (/^if\s*\(/.test(t)) {
    st.key = /\belse\b/.test(t) ? "ifelse" : "if";
    const cond = text.slice(text.indexOf("(") + 1, matchParen(text, text.indexOf("(")));
    st.cond = cond;
    st.children = bodiesOf(text).flatMap(b => splitStatements(b).map(s => parseStatement(s, vars)));
    st.keys = [st.key, ...callKeys(cond, vars), ...st.children.flatMap(c => c.keys)];
    if (/[<>]=?|==|!=/.test(stripLiterals(cond))) st.keys.push("compare");
    return st;
  }
  if (/^for\s*\(/.test(t)) {
    st.key = "for"; st.children = bodiesOf(text).flatMap(b => splitStatements(b).map(s => parseStatement(s, vars)));
    st.keys = ["for", ...st.children.flatMap(c => c.keys)]; return st;
  }
  if ((m = t.match(/^(?:let\s+)?([A-Za-z_]\w*)\s*=\s*([A-Za-z_][\w.]*)\s*\(/))) {   // v = sprites.create(...)
    st.assign = m[1]; st.key = normKey(m[2], vars); return st;
  }
  if ((m = t.match(/^([A-Za-z_]\w*)\.([A-Za-z_]\w*)\s*(\+|-)?=/))) {               // v.y = ..., v.x += ...
    st.target = m[1]; st.key = "sprite.prop." + m[2] + (m[3] ? "+=" : ""); return st;
  }
  if ((m = t.match(/^([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)+)\s*\(/))) {
    const full = m[1]; st.key = normKey(full, vars);
    if (vars[full.split(".")[0]]) st.target = full.split(".")[0];
    const am = text.match(/\(\s*([A-Za-z_]\w*)\s*[,)]/); if (!st.target && am && vars[am[1]]) st.target = am[1];   // controller.moveSprite(mySprite)
    return st;
  }
  st.key = "other"; return st;
}
function matchParen(s, i) { let d = 0; for (let j = i; j < s.length; j++) { const c = s[j]; if (c === "`" || c === '"') { j = endOfString(s, j); continue; } if (c === "(") d++; if (c === ")") { d--; if (!d) return j; } } return -1; }
// if/for/function의 { … } 몸통들
export function bodiesOf(s) {
  const out = []; let i = 0;
  while ((i = s.indexOf("{", i)) >= 0) {
    let d = 0, j = i;
    for (; j < s.length; j++) { const c = s[j]; if (c === "`" || c === '"') { j = endOfString(s, j); continue; } if (c === "{") d++; if (c === "}") { d--; if (!d) break; } }
    out.push(s.slice(i + 1, j)); i = j + 1;
  }
  return out;
}

export function parseMain(src) {
  src = src.replace(/\r\n/g, "\n");
  const kinds = [...src.matchAll(/export const (\w+) = SpriteKind\.create\(\)/g)].map(m => m[1]);
  const vars = {};
  for (const m of src.matchAll(/^let (\w+)(?::\s*(\w+))?\s*=/gm)) vars[m[1]] = m[2] || "Sprite";
  for (const m of src.matchAll(/^(\w+)\s*=\s*sprites\.(?:create|createProjectile\w*)\(/gm)) vars[m[1]] = vars[m[1]] || "Sprite";
  // 이벤트 함수의 매개변수(sprite, otherSprite, location)도 스프라이트처럼 다룬다
  for (const v of ["sprite", "otherSprite"]) vars[v] = "Sprite";
  const res = { kinds, vars, start: [], events: [] };
  for (const s of splitStatements(src)) {
    const t = stripLiterals(s);
    if (/^namespace\s/.test(t)) continue;
    if (/^let \w+(?::\s*\w+)?\s*=\s*null\s*;?$/.test(t)) continue;                    // let x: Sprite = null
    const ev = t.match(/^([A-Za-z_][\w.]*)\s*\(([\s\S]*?)function\s*\(([^)]*)\)\s*\{/);
    if (ev) {
      const head = ev[1]; const body = bodiesOf(s)[0] || "";
      const argText = s.slice(s.indexOf("(") + 1, s.indexOf("function")).replace(/,\s*$/, "").trim();
      res.events.push({ head, key: normKey(head, vars), args: argText, params: ev[3], text: s, body: splitStatements(body).map(b => parseStatement(b, vars)) });
      continue;
    }
    res.start.push(parseStatement(s.replace(/^let\s+/, ""), vars));
  }
  return res;
}
