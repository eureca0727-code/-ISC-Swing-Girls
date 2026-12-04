// 무대 위 캐릭터 3명: 구역마다 한 명씩 (빌딩 = 피아노, 도로 = 베이스, 숲 = 트럼펫)
//   피아노·베이스: 평소엔 가만히 서 있다가, 친 순간 강세 동작을 한 번 재생
//   트럼펫: 부는 동안에만 연주 동작을 반복하고(새로 불 때 강세), 안 불 때는 멈춰 있음
// 위치는 무대 좌표(1500 × 1000)로 적음. x, y = 발끝 가운데, size = 그림 한 변 크기

const CHARACTER_SPECS = {
  // still: 평소엔 가만히 서 있고, 연주가 들어올 때만 강세 동작으로 움직임
  piano:   { idle: 12, accent: 16, x: 560,  y: 700, size: 280, still: true },
  bass:    { idle: 12, accent: 16, x: 790,  y: 870, size: 265, still: true },
  trumpet: { idle: 6,  accent: 13, x: 1300, y: 790, size: 265, onlyWhilePlaying: true },
};
const CHARACTER_FEET = 0.89;      // 그림 안에서 발끝이 있는 높이 (위에서부터 비율)
const CHARACTER_IDLE_PER_BEAT = 4; // 평소 동작: 한 박에 4장
const CHARACTER_ACCENT_MS = 42;    // 강세 동작: 한 장에 42ms (초당 24장)

const CHARACTER_POS_KEY = 'swing-character-positions';
const CHARACTER_LABEL = { piano: '피아노', bass: '베이스', trumpet: '트럼펫' };

const Characters = {
  list: {},
  parent: null,
  dragging: null, // 마우스로 끌어서 옮기는 중인 캐릭터
  tip: null,

  init(parent) {
    this.parent = parent;
    // 마우스로 옮겨 둔 위치가 있으면 그걸 씀 (이 브라우저에만 저장됨)
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(CHARACTER_POS_KEY) || '{}'); } catch (e) { saved = {}; }
    for (const [name, base] of Object.entries(CHARACTER_SPECS)) {
      const spec = { ...base, ...(saved[name] || {}) };
      const load = (folder, count) => Array.from({ length: count }, (_, i) => {
        const img = new Image(); // 미리 불러둬야 프레임을 바꿀 때 깜빡이지 않음
        img.src = `assets/characters/${folder}/${String(i + 1).padStart(2, '0')}.png`;
        return img.src;
      });
      const el = document.createElement('img');
      el.className = `character character-${name}`;
      el.alt = '';
      el.draggable = false;
      const idle = load(name, spec.idle);
      const accent = load(`${name}_accent`, spec.accent);
      el.src = idle[0];
      parent.append(el);
      const c = { spec, el, idle, accent, accentAt: -1e9, shown: idle[0] };
      this.list[name] = c;
      this.place(c);
      el.addEventListener('pointerdown', (e) => this.startDrag(name, e));
    }
    this.tip = document.createElement('div');
    this.tip.className = 'character-tip';
    this.tip.hidden = true;
    parent.append(this.tip);
    const loop = () => {
      this.tick();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  },

  // 발끝 위치(spec.x, spec.y)에 맞춰 그림을 놓음
  place(c) {
    const { x, y, size } = c.spec;
    c.el.style.left = `${((x - size / 2) / CityStage.width) * 100}%`;
    c.el.style.top = `${((y - size * CHARACTER_FEET) / CityStage.height) * 100}%`;
    c.el.style.width = `${(size / CityStage.width) * 100}%`;
  },

  // 화면 좌표 → 무대 좌표 (1500 × 1000)
  toScene(clientX, clientY) {
    const r = this.parent.getBoundingClientRect();
    return {
      x: ((clientX - r.left) / r.width) * CityStage.width,
      y: ((clientY - r.top) / r.height) * CityStage.height,
    };
  },

  // 캐릭터를 마우스로 잡아서 끌기 → 놓으면 위치 저장
  startDrag(name, e) {
    const c = this.list[name];
    e.preventDefault();
    e.stopPropagation();
    c.el.setPointerCapture(e.pointerId);
    const p = this.toScene(e.clientX, e.clientY);
    const grab = { dx: c.spec.x - p.x, dy: c.spec.y - p.y };
    this.dragging = name;
    c.el.classList.add('is-dragging');
    const move = (ev) => {
      const q = this.toScene(ev.clientX, ev.clientY);
      c.spec.x = Math.round(Math.min(CityStage.width, Math.max(0, q.x + grab.dx)));
      c.spec.y = Math.round(Math.min(CityStage.height, Math.max(0, q.y + grab.dy)));
      this.place(c);
      this.showTip(name);
    };
    const up = () => {
      c.el.removeEventListener('pointermove', move);
      c.el.removeEventListener('pointerup', up);
      c.el.removeEventListener('pointercancel', up);
      c.el.classList.remove('is-dragging');
      this.dragging = null;
      this.save();
      setTimeout(() => { if (!this.dragging) this.tip.hidden = true; }, 1500);
    };
    c.el.addEventListener('pointermove', move);
    c.el.addEventListener('pointerup', up);
    c.el.addEventListener('pointercancel', up);
    this.showTip(name);
  },

  // 끄는 동안 캐릭터 위에 지금 좌표 표시 (characters.js에 옮겨 적을 때 사용)
  showTip(name) {
    const { x, y } = this.list[name].spec;
    this.tip.hidden = false;
    this.tip.textContent = `${CHARACTER_LABEL[name]}  x ${x} · y ${y}`;
    this.tip.style.left = `${(x / CityStage.width) * 100}%`;
    this.tip.style.top = `${(y / CityStage.height) * 100}%`;
  },

  save() {
    const out = {};
    for (const [name, c] of Object.entries(this.list)) out[name] = { x: c.spec.x, y: c.spec.y };
    try { localStorage.setItem(CHARACTER_POS_KEY, JSON.stringify(out)); } catch (e) { /* 저장 안 돼도 이번 화면에선 그대로 */ }
    console.log('캐릭터 위치', JSON.stringify(out));
  },

  // 위치를 처음(코드에 적힌 값)으로 되돌림
  resetPositions() {
    try { localStorage.removeItem(CHARACTER_POS_KEY); } catch (e) { /* 무시 */ }
    for (const [name, c] of Object.entries(this.list)) {
      c.spec.x = CHARACTER_SPECS[name].x;
      c.spec.y = CHARACTER_SPECS[name].y;
      this.place(c);
    }
  },

  // 악기를 친 순간 호출. 강세 동작이 막 시작했으면 처음부터 다시 하지 않음 (빨리 연타해도 동작이 보이게)
  accent(name) {
    const c = this.list[name];
    if (!c) return;
    const now = performance.now();
    const age = now - c.accentAt;
    if (age < c.accent.length * CHARACTER_ACCENT_MS * 0.4) return;
    c.accentAt = now;
  },

  tick() {
    const now = performance.now();
    const running = typeof Tone !== 'undefined' && Tone.Transport.state === 'started' && !Band.ended;
    const beat = running ? Tone.Transport.ticks / Tone.Transport.PPQ : 0;
    for (const [name, c] of Object.entries(this.list)) {
      const accentFrame = Math.floor((now - c.accentAt) / CHARACTER_ACCENT_MS);
      let src;
      if (accentFrame < c.accent.length) src = c.accent[accentFrame];
      else {
        const moving = running && !c.spec.still && (!c.spec.onlyWhilePlaying || Trumpet.playing);
        src = moving ? c.idle[Math.floor(beat * CHARACTER_IDLE_PER_BEAT) % c.idle.length] : c.idle[0];
      }
      if (src !== c.shown) {
        c.el.src = src;
        c.shown = src;
      }
    }
  },
};
