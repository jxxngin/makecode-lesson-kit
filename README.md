# makecode-lesson-kit

MakeCode Arcade 예제 hex 하나를 넣으면 한 화면에 한 단계씩 넘기는 슬라이드 교안(웹 페이지)과 PPT(학생용·선생님용)를 만드는 도구예요.

- 실제 MakeCode 블록 그림(공식 렌더러), 학생이 채울 곳은 물음표 칸·회색 물음표 블록
- 시뮬레이터에서 녹화한 핵심 장면 GIF 미리보기, 게임에 나오는 배경·지도·그림
- 단계마다 위에서 아래로: 목표(왼쪽에 "이렇게 되면 성공" GIF) → 새 블록 → 퀴즈 → 제작하기
- 중요한 질문은 보기를 고르는 퀴즈로(웹 페이지에만, PPT에는 넣지 않음)
- 같은 hex에서 누가 만들어도 같은 교안이 나오도록 설계 파일(`lesson.json`)과 규칙 문서

```powershell
cd tools
node hex2lesson/make.mjs D:\예제\my-game.hex ..\lessons\my-game --no 1차시
```

- 만드는 법: [docs/HEX-교안-만들기.md](docs/HEX-교안-만들기.md)
- 나누는 법·가리는 법·글 규칙: [docs/교안-설계-가이드.md](docs/교안-설계-가이드.md)

필요한 것: Windows, Edge, Node.js 22+, Python 3.8+ (`pip install python-pptx pillow`), PowerPoint, 글꼴 Do Hyeon·Noto Sans KR, 인터넷(arcade.makecode.com).
