# 인트로와 튜토리얼 편집

## 로컬에서 보기

저장소 루트에서 `python3 -m http.server 8000`을 실행한 뒤 `http://localhost:8000/trio/`를 여세요. p5.js, Tone.js, ml5.js와 악기 샘플은 외부 주소에서 불러오므로 인터넷 연결이 필요합니다. 트럼펫 손 인식은 카메라 권한을 허용해야 하며, 카메라가 준비되지 않아도 각 단계의 `SKIP`으로 앨범 선택에 갈 수 있습니다.

## 수정 위치

- 인트로 상태, 실제 악기 입력 연결, 화면 흐름: `sketch.js`의 `buildIntro`, `showTutorialStep`, `advanceTutorial`, `finishIntro`
- START, 질감, 튜토리얼 카드, 앨범 커버의 벡터형 CSS 그래픽과 배치: `style.css`의 `Black-and-ivory cartoon intro` 구역
- 한글 UI 폰트: `index.html`의 Google Fonts 연결(Gowun Dodum). 오프라인에서는 시스템 고딕으로 대체
- 로고 및 튜토리얼 캐릭터 원본: `assets/logo.png`, `assets/characters/{piano,trumpet,bass}/`
- 인트로 애니메이션 속도: `style.css`의 `tv-on`, `static-burst`, `title-pop`, `rubber`, `hit-pop` 애니메이션 지속 시간

앨범 커버와 START 버튼은 CSS 도형과 텍스트로 그려져 있어 글자, 색, 크기, 테두리를 코드에서 직접 바꿀 수 있습니다. 인트로와 튜토리얼 동안 공연 배경을 감추고 검은 화면을 유지합니다. 피아노는 왼손 자음 키로 화음, 오른손 모음 키로 멜로디를 연주합니다. 튜토리얼에서 피아노 네 번, 트럼펫 세 번, 베이스 네 번 입력하면 `NEXT`가 활성화됩니다. 악기와 샘플만 인트로 중 미리 준비하며, 반주 시퀀스와 공연 타임라인은 앨범을 선택한 뒤 시작합니다.
