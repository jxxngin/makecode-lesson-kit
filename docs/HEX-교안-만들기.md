# hex로 교안 만들기 (제작 문서)

MakeCode Arcade 예제 hex 하나를 넣으면 슬라이드 교안(웹 페이지)과 PPT(학생용·선생님용)가 나와요. 무엇을 어떻게 나누고 가릴지는 [교안-설계-가이드.md](교안-설계-가이드.md)를 따라요.

예제 hex는 각자 준비해요(MakeCode Arcade에서 만든 게임을 **다운로드**하면 .hex가 나와요). 만든 교안은 `lessons/` 아래에 생기고, 이 폴더는 git에 올리지 않아요(`.gitignore`).

## 1. 준비 (한 번)

| 필요한 것 | 까닭 |
|---|---|
| Windows | PowerPoint로 글꼴 포함 저장, Edge 헤드리스 사용 |
| Microsoft Edge (기본 위치) | MakeCode 렌더러와 시뮬레이터를 연다 |
| Node.js 22 이상 | 도구 실행 |
| Python 3.8 이상 + `pip install python-pptx pillow` | PPT 만들기, 그림 처리 |
| PowerPoint (데스크톱) | 글꼴 포함 저장, PPT 장 그림 뽑기 |
| 글꼴 Do Hyeon, Noto Sans KR (Google Fonts, 설치) | PPT 제목·본문 |
| 인터넷 | arcade.makecode.com (블록 그림, 시뮬레이터) |

## 2. 한 번에 만들기

```powershell
cd <이 저장소>\tools
```
```powershell
node hex2lesson/make.mjs D:\예제\눈-없애기.hex ..\lessons\snow --no 7차시
```

차례로 네 가지를 해요(한 단원에 5~10분).
1. **설계 파일** `lessons/snow/lesson.json` 초안: hex를 풀어 단계 나누기, 공개도, 제목·목표·새 블록 설명 초안
2. **미리보기**: 시뮬레이터에서 안내 글을 넘기고 조작하며 녹화해 `pv/preview.gif`를 만들고, 애셋 탭에서 배경·지도·그림을 뽑음
3. **만들기**: 블록 그림 → 본문 → 슬라이드 페이지 → PPT
4. **점검**: 남은 TODO, 규칙 위반, 빠진 결과물

## 3. 다듬기 (사람)

1. `lesson.json`을 열어 [가이드 5장](교안-설계-가이드.md#5-사람이-정할-것-단원마다)의 항목을 정해요(소개, 제목, 목표, 가릴 곳, 질문).
2. 다시 만들어요.
   - 글만 고쳤을 때: `node hex2lesson/build.mjs ..\lessons\snow --norender` (블록 그림은 그대로)
   - 단계 나눔·공개도를 고쳤을 때: `node hex2lesson/build.mjs ..\lessons\snow`
3. 점검해요: `node hex2lesson/check.mjs ..\lessons\snow` → 오류 0개가 될 때까지.
4. PPT를 장마다 그림으로 확인해요: `powershell -File ppt-check\pptpng.ps1 <pptx> <폴더>` (모아 보기: `python -I ppt-check\sheet.py <폴더> <모음.png> <pillow 경로>`)

## 4. 과정 (여러 차시를 이어서)

뒤 차시일수록 더 가리려면, 차시 순서를 적은 과정 파일을 두고 `--course`로 넘겨요. 앞 차시부터 차례로 만들어야 해요(앞 차시의 `lesson.json`에 적힌 블록 사용 기록을 읽음).

```json
{ "title": "아케이드 게임 만들기", "lessons": [
  { "dir": "lessons/name" }, { "dir": "lessons/dog" }, { "dir": "lessons/fish" } ] }
```
```powershell
node hex2lesson/make.mjs D:\예제\강아지와-음식들.hex ..\lessons\dog --no 2차시 --course ..\course.json
```

## 5. 설계 파일 `lesson.json`

| 필드 | 뜻 |
|---|---|
| `draft` | 초안이면 true. 다 다듬으면 false |
| `title`, `no`, `lead` | 제목(예제 이름), 차시 번호, 소개 |
| `file` | PPT 파일 이름 앞부분(없으면 `<no>-<title>`) |
| `partStart`, `partEvent`, `partFinal` | 단계 묶음 이름(기본: ① 게임 화면 준비하기 / ② 게임 규칙 만들기 / ③ 완성하고 다듬기) |
| `preview` | 미리보기 녹화: `skip`(넘길 안내 글 수), `inputs`(누를 버튼: `ArrowRight`, `ArrowLeft`, `ArrowUp`, `ArrowDown`, `z`=A, `x`=B), `ms`(녹화 시간), `every`(누르는 간격), `wait` |
| `previewCaption` | GIF 아래 설명 |
| `uses` | 이 단원에서 쓴 블록 횟수(도구가 씀, 과정의 다음 차시가 읽음) |
| `steps[]` | 단계 (아래) |

| 단계 필드 | 뜻 |
|---|---|
| `n`, `title`, `part` | 번호, 제목, 묶음 이름(없으면 기본) |
| `goals[]` | 목표 줄. `:`로 끝나는 줄은 머리 문장, `<b>값</b>`은 굵게 |
| `note`, `ask`, `answerNote` | 설명 한 줄, 생각해 보기 질문, 질문의 답(선생님용) |
| `quiz` | 꼭 짚을 질문: `{"q":"질문?","choices":["보기","보기"],"answer":2,"why":"까닭","hints":["틀린 보기를 눌렀을 때"]}`. `answer`는 1부터. 웹 페이지에만 나와요. PPT에도 넣으려면 환경변수 `PPT_QUIZ=1`로 만들어요(문제 장 다음에 답 장) |
| `gif` | "이렇게 되면 성공" GIF 바꾸기: `false`(찍지 않음) 또는 `{"inputs":["ArrowRight","z"],"ms":5000,"tail":"녹화할 때만 덧붙일 코드"}` |
| `newBlocks[]` | 새 블록 칸: `key`, `d`(설명), `code`(그림으로 그릴 코드), `qimg`(그림 칸을 물음표로) |
| `adds[]` | 이 단계에서 더하는 블록: `start:N`(시작하면 N번째), `ev:N`(N번째 이벤트) |
| `levels` | 블록 위치별 공개도 0·1·2 (`start:3`, `ev:2`, `ev:2.1`, `ev:2.1/0`) |
| `final` | 마지막 '완성하고 다듬기' 단계 |

## 6. 결과물 (단원 폴더)

| 파일 | 내용 |
|---|---|
| `project/` | hex에서 꺼낸 예제 프로젝트(main.ts, 타일맵·그림) |
| `lesson.json` | 설계 파일 — **사람이 고치는 곳** |
| `pv/` | 미리보기 GIF(`preview.gif`), 나오는 것들(`el-NN.png`), `pv.json` |
| `specs.json`, `raw.json`, `blocks.json`, `blocks-sheet.png` | 블록 그림 스펙, 렌더러 결과, 다듬은 그림, 한눈에 보기 |
| `src.html` | 본문 |
| `student.html`, `teacher.html`, `page.html` | 학생용·선생님용·확인용(키보드 `teacher`로 정답) 슬라이드 페이지 |
| `<이름>-학생용.pptx`, `<이름>-선생님용.pptx` | PPT (글꼴 포함) |

## 7. 도구 (tools/hex2lesson)

| 파일 | 하는 일 |
|---|---|
| `make.mjs` | 아래를 차례로 돌림 |
| `plan.mjs` | hex → `lesson.json` 초안 (가이드 2·3장 규칙) |
| `parse.mjs` | main.ts를 블록(문장·이벤트) 단위로 나눔 |
| `blocks-ko.mjs` | 블록 사전: 새 블록 설명, 목표 문장, 새 블록 칸 그림 코드 |
| `preview.mjs`, `pv.py` | 시뮬레이터 녹화 → GIF, 애셋 → 나오는 것들 (`../sim-shot.mjs` 사용) |
| `stepgifs.mjs` | 단계마다 쌓인 코드를 돌려 "이렇게 되면 성공" GIF (`../stepgif.mjs`, `../gifs.py` 사용) |
| `build.mjs` | 가리기 → 블록 그림(`../rb.mjs`, `../post.mjs`) → 본문 → 슬라이드(`../slides.mjs`) → PPT(`../build-pptx.mjs`) |
| `check.mjs` | 점검 |

## 8. 문제 해결

| 증상 | 할 일 |
|---|---|
| `블록으로 바뀌지 않은 코드(회색 typescript 블록)` | `blocks-sheet.png`에서 그 블록을 찾아요. 새 블록 칸이면 `blocks-ko.mjs`의 `chip` 코드를 고쳐요. 변수·종류 선언이 빠진 경우가 많아요 |
| 사전에 없는 블록 (`TODO: <블록>`) | `blocks-ko.mjs`의 `DICT`에 한 줄 더해요(`d`, `goal`, `act`, 필요하면 `chip`) |
| 렌더러가 멈춤(`timeout: … renderblocks`) | 한 번은 저절로 다시 그려요. 그래도 멈추면 잠시 뒤 `build.mjs`를 다시 돌려요 |
| GIF가 안내 글만 보이거나 아무것도 안 움직임 | `lesson.json`의 `preview.skip`(안내 글 수)을 늘리거나 `wait`를 주고, `preview.mjs`를 다시 돌려요 |
| PPT가 0장 | html 경로 문제예요. `build.mjs`가 절대경로로 넘기니 `build-pptx.mjs`를 직접 돌릴 때도 절대경로를 써요 |
| 글꼴이 맑은 고딕으로 나옴 | 이 PC에 Do Hyeon·Noto Sans KR이 설치돼 있어야 해요 |
