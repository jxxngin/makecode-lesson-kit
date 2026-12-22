// 블록 사전: 블록 종류(parse.mjs의 key)마다 새 블록 설명, 목표 문장, 단계 제목에 쓸 말, 새 블록 칸 그림 코드.
// 사전에 없는 블록은 설명이 "TODO"로 나오고 check.mjs가 잡는다. 새 블록을 만나면 여기에 한 줄 더한다.
// 글 규칙(교안-설계-가이드.md 4장): 해요체, 설명은 "~하는 블록이에요.", 목표는 "~해요/~하기" 짧게.

export const splitArgs = s => { const out = []; let d = 0, cur = "", q = null;
  for (let i = 0; i < s.length; i++) { const c = s[i];
    if (q) { cur += c; if (c === "\\") { cur += s[++i]; continue; } if (c === q) q = null; continue; }
    if (c === "`" || c === '"' || c === "'") { q = c; cur += c; continue; }
    if ("([{".includes(c)) d++; if (")]}".includes(c)) d--;
    if (c === "," && d === 0) { out.push(cur.trim()); cur = ""; continue; } cur += c; }
  if (cur.trim()) out.push(cur.trim()); return out; };
export const argsOf = text => { const i = text.indexOf("("); if (i < 0) return []; let d = 0, j = i;
  for (; j < text.length; j++) { const c = text[j]; if (c === "`") { j = text.indexOf("`", j + 1); continue; } if (c === '"') { j = text.indexOf('"', j + 1); continue; } if (c === "(") d++; if (c === ")") { d--; if (!d) break; } }
  return splitArgs(text.slice(i + 1, j)); };

// 값 읽기 (목표 문장용)
const B = v => `<b>${v}</b>`;
export const val = a => {
  if (a == null) return "";
  if (/^img`/.test(a)) return "그림";
  if (/^assets\.(image|tile|animation)`([^`]*)`/.test(a)) return a.match(/`([^`]*)`/)[1] || "그림";
  if (/^tilemap`/.test(a)) return a.match(/`([^`]*)`/)[1];
  if (/^SpriteKind\./.test(a)) return a.split(".")[1];
  if (/^sprites\.\w+\.\w+$/.test(a)) return a.split(".")[2] + " 타일";
  if (/^".*"$/.test(a)) return a.slice(1, -1);
  if (/^randint\(/.test(a)) { const [x, y] = argsOf(a); return `${val(x)}~${val(y)} 랜덤`; }
  if (/^scene\.screenHeight\(\)$/.test(a)) return "화면 높이";
  if (/^scene\.screenWidth\(\)$/.test(a)) return "화면 너비";
  if (/^-?\d+(\.\d+)?$/.test(a)) return a;
  return a.replace(/\b\w+\.(\w+)$/, "$1");
};
const btn = head => (head.match(/controller\.(\w+)\.onEvent/) || [])[1] || "";
const BTN = { A: "A 버튼", B: "B 버튼", up: "위 버튼", down: "아래 버튼", left: "왼쪽 버튼", right: "오른쪽 버튼", any: "아무 버튼" };
const DIR = { Bottom: "아래", Top: "위", Left: "왼쪽", Right: "오른쪽" };
const PROP = { x: "x", y: "y", vx: "가로 속도 vx", vy: "세로 속도 vy", ax: "가로 가속도 ax", ay: "세로 가속도 ay", bottom: "아래쪽 끝", top: "위쪽 끝", left: "왼쪽 끝", right: "오른쪽 끝", z: "z(겹치는 순서)" };
const sec = ms => (+ms % 1000 === 0 ? `${+ms / 1000}초` : `${+ms / 1000}초`);

// d: 새 블록 설명, goal(st, a): 목표 문장, act(st, a): 제목에 쓰는 할 일, chip: 새 블록 칸 그림 코드(없으면 문장 그대로), drawer: 서랍
export const DICT = {
  "sprites.create": { drawer: "스프라이트", d: "스프라이트(캐릭터)를 만들어 변수에 저장하는 블록이에요.", goal: (st, a) => `\`${st.assign}\` 스프라이트 만들기 (종류 ${B(val(a[1]))})`, act: st => `${st.assign} 스프라이트 만들기`, chip: "mySprite = sprites.create(img``, SpriteKind.Player)", chipQimg: 1 },
  "sprite.setPosition": { drawer: "스프라이트", d: "스프라이트를 x, y 자리에 놓는 블록이에요.", goal: (st, a) => `\`${st.target}\` 위치를 x ${B(val(a[0]))}, y ${B(val(a[1]))}에 놓기`, act: () => "위치 정하기", chip: "mySprite.setPosition(0, 0)" },
  "controller.moveSprite": { drawer: "컨트롤러", d: "방향키로 스프라이트를 움직이게 하는 블록이에요.", goal: (st, a) => `방향키로 \`${val(a[0])}\` 움직이기${a.length > 1 ? ` (속도 vx ${B(val(a[1]))}, vy ${B(val(a[2]))})` : ""}`, act: st => `방향키로 움직이기`, chip: "controller.moveSprite(mySprite)" },
  "sprite.setStayInScreen": { drawer: "스프라이트", d: "스프라이트가 화면 밖으로 나가지 않게 하는 블록이에요.", goal: st => `\`${st.target}\` 스프라이트가 화면 밖으로 나가지 않게 하기`, act: () => "화면 밖으로 못 나가게 하기", chip: "mySprite.setStayInScreen(true)" },
  "sprite.setVelocity": { drawer: "스프라이트", d: "스프라이트의 속도를 정하는 블록이에요.", goal: (st, a) => `\`${st.target}\` 속도 vx ${B(val(a[0]))}, vy ${B(val(a[1]))}`, act: () => "속도 정하기", chip: "mySprite.setVelocity(50, 50)" },
  "sprite.setFlag": { drawer: "스프라이트", d: "스프라이트의 특별한 성질(벽 통과, 자동 삭제 등)을 켜고 끄는 블록이에요.", goal: (st, a) => `\`${st.target}\`의 ${B(FLAG[val(a[0])] || val(a[0]))} 켜기`, act: (st, a) => FLAG[val(a[0])] || "성질 켜기" },
  "sprite.sayText": { drawer: "스프라이트", d: "스프라이트가 말풍선으로 말하게 하는 블록이에요.", goal: (st, a) => `\`${st.target}\` 스프라이트가 "${val(a[0])}" 말하기`, act: () => "말하기", chip: 'mySprite.sayText(":)")' },
  "sprite.isHittingTile": { drawer: "타일", d: "스프라이트가 고른 쪽 벽에 닿아 있는지 알려 주는 블록이에요.", chip: "mySprite.isHittingTile(CollisionDirection.Bottom)" },
  "sprites.destroy": { drawer: "스프라이트", d: "스프라이트를 없애는 블록이에요.", goal: (st, a) => `${B(val(a[0]) === "otherSprite" ? "닿은 상대(otherSprite)" : val(a[0]))} 없애기${a[1] ? " (이펙트와 함께)" : ""}`, act: (st, a) => `${val(a[0]) === "otherSprite" ? "닿은 것" : val(a[0])} 없애기`, chip: "sprites.destroy(mySprite)" },
  "sprites.createProjectileFromSprite": { drawer: "스프라이트", d: "스프라이트 자리에서 날아가는 발사체를 만드는 블록이에요.", goal: (st, a) => `\`${val(a[1])}\` 스프라이트에서 발사체 쏘기 (vx ${B(val(a[2]))}, vy ${B(val(a[3]))})`, act: () => "발사체 쏘기", chip: "projectile = sprites.createProjectileFromSprite(img``, mySprite, 50, 50)", chipQimg: 1 },
  "sprites.createProjectileFromSide": { drawer: "스프라이트", d: "화면 옆에서 정한 속도로 날아가는 발사체를 만드는 블록이에요.", goal: (st, a) => `화면 옆에서 \`${st.assign}\` 발사체 날리기 (vx ${B(val(a[1]))}, vy ${B(val(a[2]))})`, act: () => "발사체 날리기", chip: "projectile = sprites.createProjectileFromSide(img``, 50, 50)", chipQimg: 1 },
  "sprites.onOverlap": { drawer: "스프라이트", d: "두 종류의 스프라이트가 닿을 때마다 실행되는 블록이에요.", head: a => `${val(a[0])} 종류가 ${val(a[1])}에 닿으면`, chip: "sprites.onOverlap(SpriteKind.Player, SpriteKind.Player, function (sprite, otherSprite) {\n})" },
  "scene.onOverlapTile": { drawer: "장면", d: "스프라이트가 고른 타일에 닿으면 실행되는 블록이에요.", head: a => `${val(a[0])} 종류가 ${val(a[1])}에 닿으면`, chip: "scene.onOverlapTile(SpriteKind.Player, assets.tile`transparency16`, function (sprite, location) {\n})", chipQimg: 1, chipQimgCls: ["tileset_tile_picker"] },
  "scene.setBackgroundImage": { drawer: "장면", d: "화면의 배경 그림을 정하는 블록이에요.", goal: () => "배경 그림 정하기", act: () => "배경 그림 정하기", chip: "scene.setBackgroundImage(img``)", chipQimg: 1 },
  "scene.setBackgroundColor": { drawer: "장면", d: "화면 뒤의 배경색을 정하는 블록이에요.", goal: () => "배경색 정하기", act: () => "배경색 정하기", chip: "scene.setBackgroundColor(9)" },
  "scene.cameraFollowSprite": { drawer: "장면", d: "화면(카메라)이 스프라이트를 따라가게 하는 블록이에요.", goal: (st, a) => `카메라가 \`${val(a[0])}\` 스프라이트를 따라가기`, act: () => "카메라가 따라가게 하기", chip: "scene.cameraFollowSprite(mySprite)" },
  "scene.cameraShake": { drawer: "장면", d: "화면을 흔드는 블록이에요.", goal: () => "화면 흔들기", act: () => "화면 흔들기", chip: "scene.cameraShake(4, 500)" },
  "scene.screenHeight": { drawer: "장면", d: "화면의 세로 길이를 알려 주는 블록이에요.", chip: "scene.screenHeight()" },
  "scene.screenWidth": { drawer: "장면", d: "화면의 가로 길이를 알려 주는 블록이에요.", chip: "scene.screenWidth()" },
  "tiles.setCurrentTilemap": { drawer: "장면", d: "게임에 쓸 지도(타일맵)를 정하는 블록이에요.", goal: (st, a) => `지도(타일맵) ${B(val(a[0]))} 정하기`, act: () => "지도 정하기" },
  "tiles.placeOnTile": { drawer: "장면", d: "스프라이트를 지도의 열·행 칸 위에 놓는 블록이에요.", goal: (st, a) => `\`${val(a[0])}\` 스프라이트를 지도 칸 위에 놓기`, act: () => "칸에 놓기", chip: "tiles.placeOnTile(mySprite, tiles.getTileLocation(0, 0))" },
  "tiles.placeOnRandomTile": { drawer: "장면", d: "고른 타일 가운데 한 곳에 스프라이트를 놓는 블록이에요.", goal: (st, a) => `\`${val(a[0])}\` 스프라이트를 ${val(a[1])} 중 아무 곳에 놓기`, act: () => "아무 칸에 놓기", chipQimg: 1, chipQimgCls: ["tileset_tile_picker"] },
  "tiles.getTileLocation": { drawer: "장면", d: "지도의 열·행 칸 위치를 알려 주는 블록이에요.", chip: "tiles.getTileLocation(0, 0)" },
  "tiles.setTileAt": { drawer: "장면", d: "그 자리의 타일을 바꾸는 블록이에요.", goal: (st, a) => `그 자리를 ${B(val(a[1]))}로 바꾸기`, act: () => "타일 바꾸기", chipQimg: 1, chipQimgCls: ["tileset_tile_picker"] },
  "tiles.setWallAt": { drawer: "장면", d: "고른 칸을 벽으로 만들거나 벽을 없애는 블록이에요.", goal: (st, a) => `그 칸을 벽으로 ${val(a[1]) === "false" ? "없애기" : "만들기"}`, act: () => "벽 만들기" },
  "tiles.locationOfSprite": { drawer: "타일", ext: "tilemaps", d: "스프라이트가 있는 칸을 알려 주는 블록이에요." },
  "tiles.locationInDirection": { drawer: "타일", ext: "tilemaps", d: "고른 칸의 바로 옆(위·아래·왼쪽·오른쪽) 칸을 알려 주는 블록이에요." },
  "info.changeScoreBy": { drawer: "정보", d: "점수를 올리거나 내리는 블록이에요.", goal: (st, a) => `점수 ${B((+a[0] > 0 ? "+" : "") + val(a[0]))}`, act: (st, a) => `점수 ${(+a[0] > 0 ? "+" : "") + val(a[0])}`, chip: "info.changeScoreBy(1)" },
  "info.setScore": { drawer: "정보", d: "점수를 정한 값으로 바꾸는 블록이에요.", goal: (st, a) => `점수 ${B(val(a[0]))}에서 시작하기`, act: () => "점수 정하기", chip: "info.setScore(0)" },
  "info.score": { drawer: "정보", d: "지금 점수를 알려 주는 블록이에요.", chip: "info.score()" },
  "info.changeLifeBy": { drawer: "정보", d: "생명(하트)을 늘리거나 줄이는 블록이에요.", goal: (st, a) => `생명 ${B((+a[0] > 0 ? "+" : "") + val(a[0]))}`, act: (st, a) => `생명 ${(+a[0] > 0 ? "+" : "") + val(a[0])}`, chip: "info.changeLifeBy(-1)" },
  "info.setLife": { drawer: "정보", d: "생명(하트) 수를 정하는 블록이에요.", goal: (st, a) => `생명(하트) ${B(val(a[0]))}개로 시작하기`, act: () => "생명 정하기", chip: "info.setLife(3)" },
  "info.startCountdown": { drawer: "정보", d: "남은 시간을 보여 주고 0까지 세는 블록이에요.", goal: (st, a) => `${B(val(a[0]))}초 카운트다운`, act: (st, a) => `${val(a[0])}초 카운트다운`, chip: "info.startCountdown(10)" },
  "info.onScore": { drawer: "정보", d: "점수가 정한 값이 되면 저절로 실행되는 블록이에요.", head: a => `점수가 ${val(a[0])}이 되면`, chip: "info.onScore(100, function () {\n})" },
  "info.onCountdownEnd": { drawer: "정보", d: "카운트다운이 0이 되면 실행되는 블록이에요.", head: () => "카운트다운이 끝나면", chip: "info.onCountdownEnd(function () {\n})" },
  "info.onLifeZero": { drawer: "정보", d: "생명이 0이 되면 실행되는 블록이에요.", head: () => "생명이 0이 되면", chip: "info.onLifeZero(function () {\n})" },
  "game.gameOver": { drawer: "게임", d: "게임을 끝내고 이기거나 지게 하는 블록이에요.", goal: (st, a) => `게임 오버 (${B(val(a[0]) === "true" ? "승리" : "패배")})`, act: (st, a) => (val(a[0]) === "true" ? "이기기" : "지기"), chip: "game.gameOver(true)" },
  "game.onUpdateInterval": { drawer: "게임", d: "정한 시간마다 안의 블록을 되풀이하는 블록이에요.", head: a => `${sec(a[0])}마다`, chip: "game.onUpdateInterval(500, function () {\n})" },
  "game.onUpdate": { drawer: "게임", d: "아주 짧은 시간마다 계속 실행되는 블록이에요.", head: () => "게임이 도는 동안 계속", chip: "game.onUpdate(function () {\n})" },
  "game.showLongText": { drawer: "게임", d: "긴 글을 대화 상자로 보여 주는 블록이에요.", goal: (st, a) => `"${val(a[0])}" 보여 주기`, act: () => "안내 글 보여 주기", chip: 'game.showLongText("", DialogLayout.Bottom)' },
  "game.splash": { drawer: "게임", d: "화면 가운데에 글을 두 줄로 띄우는 블록이에요.", goal: (st, a) => `"${val(a[0])} ${val(a[1] || '""')}" 띄우기`, act: () => "시작 문구 띄우기", chip: 'game.splash("", "")' },
  "game.setDialogFrame": { drawer: "게임", d: "대화 상자의 테두리 그림을 정하는 블록이에요.", goal: () => "대화 상자 꾸미기", act: () => "대화 상자 꾸미기", chipQimg: 1, chipQimgCls: ["dialog_image_picker", "screen_image_picker", "background_image_picker"] },
  "game.setGameOverEffect": { drawer: "게임", d: "게임이 끝날 때의 화면 효과를 정하는 블록이에요.", goal: () => "게임이 끝날 때 효과 정하기", act: () => "끝날 때 효과 넣기", chip: "game.setGameOverEffect(true, effects.dissolve)" },
  "controller.onEvent": { drawer: "컨트롤러", d: "버튼을 누를 때마다 실행되는 블록이에요.", head: (a, e) => `${BTN[btn(e.head)] || "버튼"}을 누르면`, chip: "controller.A.onEvent(ControllerButtonEvent.Pressed, function () {\n})" },
  "music.play": { drawer: "음악", d: "멜로디나 효과음을 재생하는 블록이에요.", goal: () => "소리 재생하기", act: () => "소리 내기" },
  "music.stringPlayable": { drawer: "음악", d: "음표로 만든 멜로디예요." },
  "music.melodyPlayable": { drawer: "음악", d: "고를 수 있는 효과음이에요." },
  "effects.startScreenEffect": { drawer: "장면", d: "화면 전체에 날씨 같은 효과를 보여 주는 블록이에요.", goal: () => "화면 효과 시작하기", act: () => "화면 효과 넣기", chip: "effects.blizzard.startScreenEffect()" },
  "animation.runImageAnimation": { drawer: "애니메이션", d: "그림 여러 장을 차례로 보여 주는 블록이에요.", goal: (st, a) => `그림 ${(a[1] || "").split("img`").length - 1}장을 ${B(val(a[2]))}ms마다 보여 주기`, act: () => "움직이는 그림 보여 주기" },
  "animation.runMovementAnimation": { drawer: "애니메이션", d: "정해진 움직임으로 스프라이트를 움직이는 블록이에요.", goal: () => "정해진 움직임으로 움직이기", act: () => "움직임 넣기" },
  "animation.animationPresets": { drawer: "애니메이션", d: "미리 만들어 둔 움직임을 고르는 블록이에요." },
  "scroller.scrollBackgroundWithSpeed": { drawer: "Scroller", ext: "scroller", d: "배경 그림을 정한 속도로 계속 흐르게 하는 블록이에요.", goal: (st, a) => `배경이 vx ${B(val(a[0]))}, vy ${B(val(a[1]))}로 흐르게 하기`, act: () => "배경 흐르게 하기" },
  "randint": { drawer: "계산", d: "두 수 사이의 정수 하나를 아무렇게나 고르는 블록이에요.", chip: "randint(0, 10)" },
  "Math.percentChance": { drawer: "계산", d: "정한 확률로 참이 되는 블록이에요.", chip: "Math.percentChance(50)" },
  "if": { drawer: "논리", d: "조건이 참일 때만 안의 블록을 실행하는 블록이에요.", goal: () => "만약 조건이 맞으면", act: () => "조건 확인하기", chip: "if (true) {\n}" },
  "ifelse": { drawer: "논리", d: "조건이 참이면 위, 아니면 아래 블록을 실행하는 블록이에요.", goal: () => "만약 ~이면 / 아니면", act: () => "조건에 따라 나누기", chip: "if (true) {\n} else {\n}" },
  "for": { drawer: "반복", d: "index를 0부터 정한 수까지 1씩 늘리며 안의 블록을 되풀이하는 블록이에요.", goal: (st) => { const n = (st.text.match(/<=\s*(\d+)/) || [])[1]; return `${n != null ? B(+n + 1) + "번" : "여러 번"} 되풀이하기`; }, act: () => "반복하기", chip: "for (let index = 0; index <= 4; index++) {\n}" },
  "compare": { drawer: "논리", d: "두 값을 비교하는 블록이에요." },
};
const FLAG = { "AutoDestroy": "화면 밖에서 자동 삭제", "DestroyOnWall": "벽에 닿으면 삭제", "GhostThroughWalls": "벽 통과", "Ghost": "닿지 않기", "StayInScreen": "화면에 머무르기" };
// 속성 바꾸기 (v.y = …)
export function propEntry(key) {
  const m = key.match(/^sprite\.prop\.(\w+)(\+=)?$/); if (!m) return null;
  const p = PROP[m[1]] || m[1];
  return { drawer: "스프라이트", d: "스프라이트의 위치·속도 같은 값을 정하거나 바꾸는 블록이에요.",
    goal: st => { const v = st.text.split(/(\+|-)?=/).pop().trim(); return `\`${st.target}\`의 ${p}${m[2] ? "를 " + B(val(v)) + "만큼 바꾸기" : "를 " + B(val(v)) + "로 정하기"}`; },
    act: () => `${p} 정하기`, chip: `mySprite.${m[1]} ${m[2] ? "+=" : "="} 0` };
}
// 확장 기능 블록이 처음 나오는 단계에 붙일 안내 (교안-설계-가이드 4장)
export const extNote = (k) => { const d = DICT[k]; if (!d || !d.ext) return null;
  return `이 블록은 <b>${d.drawer}</b> 서랍에 있어요. <b>${d.ext}</b> 확장 기능이라 블록 이름이 영어일 수 있어요. 서랍 목록에 ${d.drawer}이(가) 없으면 맨 아래 <b>확장</b>에서 ${d.ext}를 검색해 추가해요.`; };
export const dict = key => DICT[key] || propEntry(key) || null;
