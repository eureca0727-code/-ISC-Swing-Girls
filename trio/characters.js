// 타임스퀘어의 세 연주자 (빌딩 = 피아노, 아래쪽 인도 = 베이스, 도로 위쪽 극장 앞 인도 = 트럼펫)
//   피아노·베이스: 평소엔 가만히 서 있다가, 친 순간 강세 동작을 한 번 재생
//   트럼펫: 부는 동안에만 연주 동작을 반복하고(새로 불 때 강세), 안 불 때는 멈춰 있음
//   피아노: 건반을 누를 때마다 다른 건물 옥상으로 폴짝 뛰어감 (CITY_BUILDINGS, window-atlas.js)
//           도착한 건물에 불이 켜지고, 멀리 있는(화면 위쪽) 건물일수록 작아짐
// 위치는 무대 좌표(1500 × 1000)로 적음. x, y = 발끝 가운데, size = 그림 한 변 크기

const CHARACTER_SPECS = {
  // still: 평소엔 가만히 서 있고, 연주가 들어올 때만 강세 동작으로 움직임
  piano:   { idle: 1, accent: 96, folder: 'piano-human', extension: 'webp', digits: 3, frameMs: 1000 / 24, completeMotion: true, x: 140,  y: 728, size: 280, still: true },
  bass:    { idle: 1, accent: 96, folder: 'bass-human', extension: 'webp', digits: 3, frameMs: 1000 / 24, completeMotion: true, feet: .96, x: 1300, y: 900, size: 265, still: true },          // 아래쪽 인도 (가로등·화단 모퉁이)
  trumpet: { idle: 1, accent: 96, folder: 'trumpet-human', extension: 'webp', digits: 3, frameMs: 1000 / 24, completeMotion: true, loopWhilePlaying: true, feet: .92, x: 830,  y: 728, size: 225, onlyWhilePlaying: true }, // 도로 위쪽: 극장 앞 인도, 횡단보도 왼쪽 (멀어서 조금 작게)
};
const CHARACTER_FEET = 0.89;      // 그림 안에서 발끝이 있는 높이 (위에서부터 비율)
const CHARACTER_IDLE_PER_BEAT = 4; // 평소 동작: 한 박에 4장
const CHARACTER_ACCENT_MS = 42;    // 강세 동작: 한 장에 42ms (초당 24장)
// 피아노 캐릭터 점프 (만화처럼 과장): 웅크림 → 쭉 늘어나며 날아감(가끔 한 바퀴) → 찌부러지며 착지 → 띠용 튕김
const HOP_CROUCH_MS = 130; // 뛰기 전에 납작하게 웅크리는 시간
const HOP_AIR_MS = 520;    // 공중에 떠 있는 시간
const HOP_LAND_MS = 420;   // 착지 후 젤리처럼 출렁이는 시간
const CHARACTER_HOP_S = (HOP_CROUCH_MS + HOP_AIR_MS) / 1000; // 건반 → 착지까지(초). 착지하는 순간 그 건물에 불이 켜짐
const CITY_TO_SCENE = 1500 / 1536; // 그림 좌표(1536 × 1024) → 무대 좌표(1500 × 1000)

const CHARACTER_POS_KEY = 'swing-character-positions:times-square-3'; // 기본 위치를 바꿔서 예전에 끌어 둔 위치는 버림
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
      const images = [];
      const load = (folder, count) => Array.from({ length: count }, (_, i) => {
        const img = new Image(); // 미리 불러둬야 프레임을 바꿀 때 깜빡이지 않음
        img.decoding = 'async';
        img.fetchPriority = 'low';
        img.dataset.source = new URL(`assets/characters/${folder}/${String(i + 1).padStart(spec.digits || 2, '0')}.${spec.extension || 'png'}?v=light-2`, location.href).href;
        images.push(img);
        return img.dataset.source;
      });
      const el = document.createElement('img');
      el.className = `character character-${name}`;
      el.alt = '';
      el.draggable = false;
      const idle = load(spec.folder || name, spec.idle);
      const accent = load(spec.folder || `${name}_accent`, spec.accent);
      el.src = idle[0];
      parent.append(el);
      spec.scale = 1; // 크기 배율 (피아노가 먼 건물에 가면 작아짐)
      const c = { spec, el, idle, accent, images, ready: new Set(), accentAt: -1e9, shown: idle[0], home: { x: spec.x, y: spec.y }, building: -1, hop: null };
      this.list[name] = c;
      // Only the resting pose is fetched before START; full motion never blocks the intro.
      images[0].fetchPriority = 'auto';
      images[0].onload = () => c.ready.add(idle[0]);
      images[0].src = idle[0];
      this.place(c);
      el.addEventListener('pointerdown', (e) => this.startDrag(name, e));
    }
    this.tip = document.createElement('div');
    this.tip.className = 'character-tip';
    this.tip.hidden = true;
    parent.append(this.tip);
  },

  preloadMotion() {
    if (this.warming) return this.warming;
    const queue = [];
    const characters = Object.values(this.list);
    // Interleave instruments so none has to wait for another instrument's entire sequence.
    for (let frame = 0; frame < 96; frame++) {
      for (const c of characters) {
        const url = c.accent[frame];
        const img = c.images.find(image => image.dataset.source === url);
        if (img && !c.ready.has(url)) queue.push({ c, img, url });
      }
    }
    const worker = async () => {
      while (queue.length) {
        const { c, img, url } = queue.shift();
        try {
          img.src = url;
          await img.decode();
          c.ready.add(url);
        } catch { /* Keep the previous decoded pose if a frame cannot load. */ }
      }
    };
    this.warming = Promise.all([worker(), worker()]);
    return this.warming;
  },

  // 발끝 위치(spec.x, spec.y)에 맞춰 그림을 놓음
  place(c) {
    const { x, y } = c.spec;
    const size = c.spec.size * c.spec.scale;
    c.el.style.left = `${((x - size / 2) / CityStage.width) * 100}%`;
    c.el.style.top = `${((y - size * (c.spec.feet || CHARACTER_FEET)) / CityStage.height) * 100}%`;
    c.el.style.width = `${(size / CityStage.width) * 100}%`;
    // A musician between the two lanes appears in front of inbound traffic and behind outbound traffic.
    const roadX = x / CITY_TO_SCENE, feetY = y / CITY_TO_SCENE;
    const behindBoth = feetY < TrafficRoad.atX(roadX, 'far').y;
    c.el.classList.toggle('behind-traffic', behindBoth);
    c.el.classList.toggle('between-traffic', !behindBoth && feetY < TrafficRoad.atX(roadX, 'near').y);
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
    this.stopHop(c); // 뛰는 중에 잡으면 그 자리에서 멈춤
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
      c.home = { x: c.spec.x, y: c.spec.y };
      c.building = -1;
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
    for (const [name, c] of Object.entries(this.list)) out[name] = { ...c.home }; // 건물 옥상 자리는 저장 안 함
    try { localStorage.setItem(CHARACTER_POS_KEY, JSON.stringify(out)); } catch (e) { /* 저장 안 돼도 이번 화면에선 그대로 */ }
    console.log('캐릭터 위치', JSON.stringify(out));
  },

  // 위치를 처음(코드에 적힌 값)으로 되돌림
  resetPositions() {
    try { localStorage.removeItem(CHARACTER_POS_KEY); } catch (e) { /* 무시 */ }
    for (const [name, c] of Object.entries(this.list)) {
      c.spec.x = CHARACTER_SPECS[name].x;
      c.spec.y = CHARACTER_SPECS[name].y;
      c.spec.scale = 1;
      c.home = { x: c.spec.x, y: c.spec.y };
      c.building = -1;
      this.stopHop(c);
      this.place(c);
    }
  },

  // 악기를 친 순간 호출. 강세 동작이 막 시작했으면 처음부터 다시 하지 않음 (빨리 연타해도 동작이 보이게)
  accent(name) {
    const c = this.list[name];
    if (!c) return;
    const now = performance.now();
    const age = now - c.accentAt;
    if (age < c.accent.length * (c.spec.frameMs || CHARACTER_ACCENT_MS) * (c.spec.completeMotion ? 1 : 0.4)) return;
    c.accentAt = now;
  },

  // 피아노 캐릭터가 다음에 갈 건물을 정함 (지금 있는/가는 건물 말고 아무 데나). 건물 번호를 돌려줌
  pickBuilding(name = 'piano') {
    const c = this.list[name];
    let i = Math.floor(Math.random() * (CITY_BUILDINGS.length - 1));
    if (c && i >= c.building && c.building >= 0) i++;
    if (c) c.building = i;
    return i;
  },

  // 정해 둔 건물 옥상으로 포물선을 그리며 뛰어감. 뛰는 도중이면 지금 있는 곳에서 바로 다시 뜀
  hopTo(name, index) {
    const c = this.list[name];
    const b = CITY_BUILDINGS[index];
    if (!c || !b || this.dragging === name) return;
    const from = { x: c.spec.x, y: c.spec.y, scale: c.spec.scale };
    const to = { x: b.roof[0] * CITY_TO_SCENE, y: b.roof[1] * CITY_TO_SCENE, scale: b.scale };
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const now = performance.now();
    // 이미 공중에 있으면 웅크리지 않고 바로 다시 뜀
    const airborne = c.hop && now - c.hop.start >= c.hop.crouch && now - c.hop.start < c.hop.crouch + HOP_AIR_MS;
    c.hop = {
      from, to, start: now,
      crouch: airborne ? 0 : HOP_CROUCH_MS,
      // 멀리 뛸수록 높이 붕. 단, 꼭대기에서 화면 위로 나가지 않게 제한
      arc: Math.max(50, Math.min(90 + dist * 0.3, 280, (from.y + to.y) / 2 - 150)),
      dir: to.x >= from.x ? 1 : -1,           // 뛰는 방향으로 몸을 기울임
      spin: dist > 300 && Math.random() < 0.4, // 멀리 뛸 때 가끔 공중에서 한 바퀴
      landed: false,
    };
  },

  stopHop(c) {
    c.hop = null;
    c.el.style.transform = '';
  },

  // 착지할 때 발밑에 퍼지는 먼지 구름
  dust(c) {
    const d = document.createElement('div');
    d.className = 'hop-dust';
    const w = c.spec.size * c.spec.scale * 0.7;
    d.style.left = `${((c.spec.x - w / 2) / CityStage.width) * 100}%`;
    d.style.top = `${((c.spec.y - w * 0.12) / CityStage.height) * 100}%`;
    d.style.width = `${(w / CityStage.width) * 100}%`;
    this.parent.append(d);
    setTimeout(() => d.remove(), 600);
  },

  // 점프 한 프레임: 위치·크기 + 늘어남/찌부러짐/기울기(transform)
  stepHop(c, now) {
    const h = c.hop;
    const e = now - h.start;
    let sx = 1, sy = 1, rot = 0, origin = '50% 89%'; // 기본: 발끝 기준으로 찌부러짐
    if (e < h.crouch) {
      // 1) 웅크림: 옆으로 퍼지고 납작해짐
      const k = Math.sin((e / h.crouch) * Math.PI / 2);
      sx = 1 + 0.25 * k;
      sy = 1 - 0.3 * k;
      rot = -h.dir * 6 * k; // 뒤로 살짝 젖힘 (반동)
    } else if (e < h.crouch + HOP_AIR_MS) {
      // 2) 공중: 포물선. 뜰 때·내려올 때 세로로 쭉 늘어나고, 꼭대기에선 원래 모양
      const p = (e - h.crouch) / HOP_AIR_MS;
      c.spec.x = h.from.x + (h.to.x - h.from.x) * p;
      c.spec.y = h.from.y + (h.to.y - h.from.y) * p - h.arc * 4 * p * (1 - p);
      c.spec.scale = h.from.scale + (h.to.scale - h.from.scale) * p;
      const st = Math.abs(1 - 2 * p);
      sx = 1 - 0.18 * st;
      sy = 1 + 0.3 * st;
      origin = '50% 55%'; // 공중에선 몸 가운데를 기준으로 돎
      rot = h.dir * 16 * Math.sin(Math.PI * p);
      if (h.spin) rot += h.dir * 360 * (p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p));
    } else {
      // 3) 착지: 확 찌부러졌다가 띠용띠용 줄어드는 출렁임
      if (!h.landed) {
        h.landed = true;
        c.spec.x = h.to.x;
        c.spec.y = h.to.y;
        c.spec.scale = h.to.scale;
        this.dust(c);
      }
      const q = (e - h.crouch - HOP_AIR_MS) / HOP_LAND_MS;
      if (q >= 1) {
        this.place(c);
        this.stopHop(c);
        return;
      }
      const a = 0.35 * Math.exp(-4 * q) * Math.cos(3 * Math.PI * q);
      sx = 1 + a * 0.8;
      sy = 1 - a;
    }
    this.place(c);
    c.el.style.transformOrigin = origin;
    c.el.style.transform = `rotate(${rot.toFixed(1)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  },

  tick() {
    const now = performance.now();
    for (const c of Object.values(this.list)) {
      if (c.hop) this.stepHop(c, now);
    }
    const running = typeof Tone !== 'undefined' && Tone.Transport.state === 'started' && !Band.ended;
    const beat = running ? Tone.Transport.ticks / Tone.Transport.PPQ : 0;
    for (const [name, c] of Object.entries(this.list)) {
      const accentFrame = Math.floor((now - c.accentAt) / (c.spec.frameMs || CHARACTER_ACCENT_MS));
      let src;
      if (c.spec.loopWhilePlaying && Trumpet.playing) {
        src = c.accent[Math.max(0, accentFrame) % c.accent.length];
      } else if (c.spec.loopWhilePlaying && humanInstrument('trumpet')) {
        src = c.idle[0]; // Opening the hands stops the human player's blowing motion.
      } else if (accentFrame >= 0 && accentFrame < c.accent.length) src = c.accent[accentFrame];
      else {
        const moving = running && !c.spec.still && (!c.spec.onlyWhilePlaying || Trumpet.playing);
        src = moving ? c.idle[Math.floor(beat * CHARACTER_IDLE_PER_BEAT) % c.idle.length] : c.idle[0];
      }
      if (src !== c.shown && c.ready.has(src)) {
        c.el.src = src;
        c.shown = src;
      }
    }
  },
};
