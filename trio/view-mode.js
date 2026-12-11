// 화면 모드: 게임 화면 ↔ 개발자 화면
//   게임 화면(기본): 무대 그림만 화면에 꽉 차게. 바깥 칸(조작 버튼·악기 칸·카메라)은 모두 숨김
//                   트랙패드 베이스 줄은 무대 그림 아래쪽에 반투명하게 겹쳐서 남김 (줄을 그어 연주)
//                   카메라 영상은 안 보여도 손 인식은 그대로 돌아감
//   개발자 화면: 모든 조작 버튼과 악기 칸을 그대로 보여줌
// 바꾸는 법: 화면 오른쪽 위 작은 버튼, 또는 ` 키 (숫자 1 왼쪽. 피아노 건반에 안 쓰는 키)
// 고른 모드는 이 브라우저에 저장됨. 주소 뒤에 ?dev 를 붙이면 개발자 화면으로 열림
// 전체화면: 오른쪽 위 '전체화면' 버튼, 또는 \ 키 (한글 자판의 ₩ 키, Enter 위). 나갈 때는 같은 키나 Esc

const VIEW_MODE_KEY = 'swing-view-mode';

const ViewMode = {
  mode: 'game',
  button: null,
  fullButton: null,
  fullscreenChangedAt: -Infinity, // Esc로 전체화면을 나갈 때 메인 화면으로 가지 않게 (sketch.js)

  init() {
    let saved = null;
    try { saved = localStorage.getItem(VIEW_MODE_KEY); } catch (e) { /* 저장 못 해도 기본값으로 */ }
    const params = new URLSearchParams(location.search);
    this.mode = params.has('dev') ? 'dev' : (saved === 'dev' ? 'dev' : 'game');

    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'view-mode-toggle';
    this.button.addEventListener('click', () => {
      this.set(this.mode === 'game' ? 'dev' : 'game');
      this.button.blur(); // Space(반주 켜기/끄기)가 이 버튼을 누르지 않게
    });
    this.fullButton = document.createElement('button');
    this.fullButton.type = 'button';
    this.fullButton.className = 'view-mode-toggle fullscreen-toggle';
    this.fullButton.addEventListener('click', () => {
      this.toggleFullscreen();
      this.fullButton.blur();
    });
    const tools = document.createElement('div');
    tools.className = 'corner-tools';
    tools.append(this.fullButton, this.button);
    document.body.append(tools);
    document.addEventListener('fullscreenchange', () => {
      this.fullscreenChangedAt = performance.now();
      this.updateFullButton();
      requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    });
    this.updateFullButton();

    window.addEventListener('keydown', (event) => {
      if ((event.code === 'Backslash' || event.code === 'IntlYen' || event.code === 'IntlBackslash') && !event.repeat) {
        event.preventDefault();
        this.toggleFullscreen();
        return;
      }
      if (event.code !== 'Backquote' || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      this.set(this.mode === 'game' ? 'dev' : 'game');
    });
    this.apply();
    // 베이스 줄 칸(stageBassEl)은 p5 setup()에서 만들어짐 → 생기면 한 번 더 제자리에 놓음
    const waitForBass = () => {
      if (typeof stageBassEl !== 'undefined' && stageBassEl) this.placeBass();
      else requestAnimationFrame(waitForBass);
    };
    waitForBass();
  },

  toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else {
      if (this.mode !== 'game') this.set('game'); // 전체화면은 게임 화면으로 (무대가 꽉 차게)
      document.documentElement.requestFullscreen().catch(() => {});
    }
  },

  updateFullButton() {
    const on = !!document.fullscreenElement;
    document.body.classList.toggle('is-fullscreen', on); // 전체화면이면 무대를 화면에 꽉 차게 (style.css)
    this.fullButton.textContent = on ? '전체화면 끄기' : '⛶ 전체화면';
    this.fullButton.title = on ? '전체화면 나가기 ( \\ 키 또는 Esc)' : '전체화면으로 보기 ( \\ 키)';
  },

  set(mode) {
    this.mode = mode;
    try { localStorage.setItem(VIEW_MODE_KEY, mode); } catch (e) { /* 이번 화면에서만 적용 */ }
    this.apply();
  },

  // 게임 화면: 베이스 줄 칸을 무대 안(아래쪽)으로 / 개발자 화면: 무대 바로 아래 원래 자리로
  placeBass() {
    if (typeof stageBassEl === 'undefined' || !stageBassEl) return;
    const target = this.mode === 'game'
      ? document.getElementById('stage-shell')
      : document.getElementById('play-ui');
    if (stageBassEl.parentElement === target) return;
    if (this.mode === 'game') target.append(stageBassEl);
    else target.prepend(stageBassEl);
  },

  apply() {
    const game = this.mode === 'game';
    document.body.classList.toggle('game-view', game);
    this.button.textContent = game ? '개발자 화면' : '게임 화면';
    this.button.title = game ? '조작 버튼과 악기 칸 보기 ( ` 키)' : '게임만 크게 보기 ( ` 키)';
    this.placeBass();
    // 무대·베이스 칸 크기가 바뀌므로 위치를 다시 잼 (베이스 줄 판정, 카메라 캔버스 해상도)
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  },
};

ViewMode.init();
