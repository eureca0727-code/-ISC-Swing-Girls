// Swing Girls & Boys — 연주가 포스터가 되는 재즈 잼 (p5.js)
// 트리오: 피아노(키보드) · 트럼펫(웹캠 손동작) · 베이스(트랙패드). 드럼은 자동 반주
// 화면: 스위스 모더니즘 공연 포스터처럼, 치는 음마다 기하 도형이 생겨 포스터 한 장이 완성됨
//   피아노 모음(멜로디) → 검은 점 (높이 = 음높이, 앞 음과 선으로 이어짐)
//   피아노 자음(코드)   → 큰 도형 (코드마다 모양이 다름)
//   길게 누르기         → 노란 / 흰 사선 막대
//   트럼펫              → 빨간 띠 (나팔 모양으로 시작, 음이 바뀌면 계단처럼 꺾임)
//   베이스              → 아래에서 솟는 검은 기둥 (높이 = 음높이)
//   8마디 = 포스터 한 장. 다 차면 오른쪽 아래 "지난 포스터"로 붙고 새 포스터 시작
// 화면 오른쪽: 트럼펫 연주자 카메라(손 노드·마디 표시) + 베이스 줄
// 소리: Tone.js (piano.js, audio.js, trumpet.js, bass.js)

const POSTER_BEATS = 32; // 8마디
const COL = {
  black: "#111214",
  yellow: "#f2cf3a",
  white: "#f6f4ec",
  red: "#e2412b",
  ink: "#0c1626",
  blueTop: "#2459bd",
  blueBottom: "#a9c9ec",
};
// 코드마다 도형 모양
const CHORD_SHAPE = { Dm7: "triangle", G7: "half", Cmaj7: "circle", Am7: "square" };

let scene = "opening";   // opening → loading → play
let openT0 = null;       // 시작 화면이 사라지기 시작한 시각(ms)
let statusMsg = "";
let sourceNote = "";
let currentChord = PROGRESSION[0].name;
let nextChord = PROGRESSION[1].name;
let mouseKey = null;

let ui, bpmSlider, bpmLabel, drumBtn, quantBtn;
let L = {};
let S = 1;               // 화면 크기에 따른 배율

let posterStart = 0;     // 지금 포스터가 시작된 박
let posterNo = 1;
let elements = [];       // 지금 포스터 위의 도형들
let posters = [];        // 완성된 포스터 썸네일
let typed = [];          // 이번 포스터에서 친 자모 (포스터 제목이 됨)
let lastMelody = null;
let hornEl = null;       // 지금 울리고 있는 트럼펫 음의 도형

const held = new Map();  // 누르고 있는 키 code → { notes, strong, time, el }

const chordByCode = Object.fromEntries(CHORD_KEYS.map((k) => [k.code, k]));
const melodyByCode = Object.fromEntries(MELODY_KEYS.map((k) => [k.code, k]));

// ================= p5 기본 =================
function setup() {
  createCanvas(windowWidth, windowHeight);
  buildControls();
  layout();
  // 주소 끝에 ?start 를 붙이면 시작 화면을 건너뜀 (테스트용)
  if (new URLSearchParams(location.search).has("start")) startShow();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  layout();
}

function draw() {
  drawBackground();
  if (scene === "play") {
    drawStaff();
    drawElements();
    drawTypography();
    checkPosterDone(); // 여기까지가 포스터 한 장 (썸네일로 찍히는 부분)
    drawPlayhead();
    drawCamPanel();
    drawBassPanel();
    drawWall();
  }
  drawOpening();
}

// ================= 레이아웃 =================
// 왼쪽 = 포스터, 오른쪽 세로 칸 = 트럼펫 카메라 / 베이스 줄 / 지난 포스터
function layout() {
  S = min(width, height) / 800;
  const m = max(24, width * 0.035);
  const colW = constrain(width * 0.27, 220, 440);
  const top = m + 56;               // 위쪽 버튼 자리
  const typoTop = height * 0.75;    // 아래쪽 글자 영역
  const gh = typoTop - 24 - top;    // 그림 영역 높이
  const colX = width - m - colW;
  L = { m, x0: m, x1: colX - m * 1.2, top, typoTop, gh, colX, colW };
  L.posterW = L.x1 + m * 0.6;       // 썸네일로 찍을 폭
  const label = 22 * S;
  // 카메라는 4:3 그대로 (손 높이 → 음 높이 칸이 화면과 정확히 맞도록)
  L.cam = { x: colX, y: top + label, w: colW, h: colW * 0.75 };
  const by = L.cam.y + L.cam.h + 18 * S + label;
  L.bass = { x: colX, y: by, w: colW, h: max(110 * S, typoTop - 24 - by) };
  BassPad.rect = L.bass;
}

const xAt = (beat) => L.x0 + ((beat - posterStart) / POSTER_BEATS) * (L.x1 - L.x0);
const gy = (f) => L.top + f * L.gh; // 그림 영역 안의 세로 위치 (0 = 위, 1 = 아래)
const yMelody = (midi) => gy(map(midi, 67, 93, 0.62, 0.08)); // G4~A6
const yHorn = (midi) => gy(map(midi, 62, 79, 0.7, 0.16));    // 트럼펫 D4~G5

function nowBeat() {
  if (scene !== "play") return posterStart;
  return Tone.Transport.getTicksAtTime(Tone.immediate()) / Tone.Transport.PPQ;
}
const beatAtTime = (t) => Tone.Transport.getTicksAtTime(t) / Tone.Transport.PPQ;

function popScale(born) {
  const k = constrain((millis() - born) / 240, 0, 1);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * pow(k - 1, 3) + c1 * pow(k - 1, 2); // 살짝 튀어나왔다 자리 잡기
}

// ================= 배경 =================
function drawBackground() {
  const ctx = drawingContext;
  const g = ctx.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, COL.blueTop);
  g.addColorStop(1, COL.blueBottom);
  // save/restore 필수: 안 하면 p5가 기억하는 fill 색과 실제 색이 어긋나서
  // 다음 fill(검정)이 무시되고 글자·점이 배경색으로 그려짐
  ctx.save();
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

// 오선: 시간이 흐르면서 왼쪽부터 그려짐
function drawStaff() {
  const xEnd = constrain(xAt(nowBeat()), L.x0, L.x1);
  stroke(17, 18, 20, 70);
  strokeWeight(1);
  for (let k = 0; k < 5; k++) {
    const y = gy(0.28 + k * 0.045);
    line(L.x0, y, xEnd, y);
  }
}

// ================= 도형 만들기 =================
function addMelody(note, strong, beat) {
  const midi = Tone.Frequency(note).toMidi();
  const el = {
    type: "dot",
    beat,
    y: yMelody(midi),
    r: (strong ? 15 : 10) * S,
    strong,
    born: millis(),
    holdStart: beat,
    holdEnd: null,
    angle: radians(random([-14, -9, -5, 6])),
    stem: random() < 0.45,
    prev: lastMelody && beat - lastMelody.beat <= 3 ? lastMelody : null,
  };
  lastMelody = el;
  elements.push(el);
  return el;
}

function addChord(chord, register, strong, beat) {
  const band = { high: [0.12, 0.3], mid: [0.32, 0.5], low: [0.52, 0.7] }[register];
  const size = { high: 60, mid: 88, low: 124 }[register] * S * (strong ? 1.3 : 1);
  const shape = CHORD_SHAPE[chord.name] || "circle";
  const el = {
    type: "shape",
    shape,
    beat,
    y: gy(random(band[0], band[1])),
    size,
    rot: radians(random([0, 15, 30, 45, 90, 180, -30])),
    fill: strong ? COL.yellow : shape === "circle" ? COL.white : COL.black,
    born: millis(),
    holdStart: beat,
    holdEnd: null,
    strong,
    angle: radians(random([-12, -6, 8])),
  };
  elements.push(el);
  return el;
}

// 트럼펫 음 하나 = 빨간 띠. 주먹을 쥔 채 음이 바뀌면(legato) 앞 띠에서 계단처럼 이어짐
function addHorn(note, velocity, beat, legato) {
  const prev = legato ? hornEl : null;
  if (prev) prev.holdEnd = beat;
  const el = {
    type: "horn",
    beat,
    y: yHorn(Tone.Frequency(note).toMidi()),
    vel: velocity,
    born: millis(),
    holdStart: beat,
    holdEnd: null,
    prev,
  };
  hornEl = el;
  elements.push(el);
  return el;
}

function endHorn(beat) {
  if (hornEl) hornEl.holdEnd = beat;
  hornEl = null;
}

// 베이스 음 하나 = 아래에서 솟는 검은 기둥
function addBass(midi, velocity, beat) {
  const el = { type: "bass", beat, midi, vel: velocity, born: millis() };
  elements.push(el);
  return el;
}

// ================= 도형 그리기 =================
// 그리는 순서 = 겹치는 순서: 코드 → 베이스 → 트럼펫 → 멜로디(항상 맨 위)
function drawElements() {
  const chords = elements.filter((e) => e.type === "shape");
  const melody = elements.filter((e) => e.type === "dot");
  const horns = elements.filter((e) => e.type === "horn");
  const basses = elements.filter((e) => e.type === "bass");

  // ---- 아래층: 코드 ----
  noStroke();
  for (const e of chords) drawBar(e);
  for (const e of chords) {
    const s = e.size * popScale(e.born);
    push();
    translate(xAt(e.beat), e.y);
    rotate(e.rot);
    fill(e.fill);
    if (e.shape === "triangle") triangle(-s / 2, s / 2, s / 2, s / 2, 0, -s / 2);
    else if (e.shape === "half") arc(0, 0, s, s, PI, TWO_PI, CHORD);
    else if (e.shape === "square") rect(-s / 2, -s / 2, s, s);
    else circle(0, 0, s);
    pop();
  }

  // ---- 베이스: 아래에서 솟는 기둥 ----
  const beatW = (L.x1 - L.x0) / POSTER_BEATS;
  for (const e of basses) {
    const p = popScale(e.born);
    const h = map(e.midi, 33, 55, 46 * S, L.gh * 0.26) * p;
    const w = max(6 * S, beatW * 0.32);
    const x = xAt(e.beat);
    fill(COL.black);
    rect(x - w / 2, gy(1) - h, w, h);
    if (e.vel > 0.85) {
      fill(COL.yellow);
      rect(x - w / 2, gy(1) - h - w, w, w * 0.6);
    }
  }

  // ---- 트럼펫: 빨간 띠 ----
  fill(COL.red);
  for (const e of horns) {
    const th = (5 + 7 * e.vel) * S;
    const x0 = xAt(e.holdStart);
    const end = e.holdEnd ?? nowBeat();
    const len = max(xAt(end) - x0, beatW * 0.5) * min(1, popScale(e.born) + 0.2);
    rect(x0, e.y - th / 2, len, th);
    if (e.prev) {
      // 앞 음에서 꺾여 내려오거나 올라오는 계단
      rect(x0 - th / 2, min(e.prev.y, e.y) - th / 2, th, abs(e.prev.y - e.y) + th);
    } else {
      // 첫 음은 나팔 모양으로 시작
      const b = (12 + 10 * e.vel) * S * popScale(e.born);
      quad(x0 - b * 1.1, e.y - b, x0, e.y - th / 2, x0, e.y + th / 2, x0 - b * 1.1, e.y + b);
    }
  }

  // ---- 위층: 멜로디 ----
  for (const e of melody) drawBar(e);
  // 멜로디를 잇는 선, 음표 기둥
  stroke(COL.black);
  strokeWeight(1.5 * S);
  for (const e of melody) {
    const x = xAt(e.beat);
    if (e.prev) line(xAt(e.prev.beat), e.prev.y, x, e.y);
    if (e.stem) {
      line(x + e.r * 0.9, e.y, x + e.r * 0.9, e.y - 34 * S);
      line(x + e.r * 0.9, e.y - 34 * S, x + e.r * 0.9 + 10 * S, e.y - 26 * S);
    }
  }
  noStroke();
  // 멜로디 점
  for (const e of melody) {
    const x = xAt(e.beat);
    const p = popScale(e.born);
    if (e.strong) {
      fill(COL.yellow);
      circle(x, e.y, e.r * 2 * p + 8 * S);
    }
    fill(COL.black);
    circle(x, e.y, e.r * 2 * p);
  }
}

// 사선 막대: 기본 길이가 있고, 길게 누를수록 늘어남. 세게 치면 포스터를 가로지르는 긴 사선
// 멜로디는 노랑, 코드는 흰색
function drawBar(e) {
  const beatW = (L.x1 - L.x0) / POSTER_BEATS;
  const isMelody = e.type === "dot";
  const end = e.holdEnd ?? nowBeat();
  let len = max(xAt(end) - xAt(e.holdStart), (isMelody ? 0.7 : 1.2) * beatW);
  if (e.strong) len = max(len, 4 * beatW);
  const h = (isMelody ? (e.strong ? 15 : 10) : e.strong ? 12 : 8) * S;
  push();
  translate(xAt(e.beat), e.y);
  rotate(e.angle);
  fill(isMelody ? COL.yellow : COL.white);
  rect(-h, -h / 2, len * min(1, popScale(e.born) + 0.2), h);
  pop();
}

function drawPlayhead() {
  const x = xAt(nowBeat());
  noStroke();
  fill(COL.black);
  triangle(x - 6 * S, L.top - 14 * S, x + 6 * S, L.top - 14 * S, x, L.top - 4 * S);
  stroke(17, 18, 20, 40);
  strokeWeight(1);
  line(x, L.top, x, L.typoTop - 24);
}

// ================= 포스터 글자 영역 =================
function drawTypography() {
  const x = L.x0;
  const y = L.typoTop;
  noStroke();
  fill(COL.black);
  textFont("Helvetica");

  // 제목: 친 글자를 한글로 조합 (없으면 기본 제목)
  const title = Hangul.assemble(typed).trim();
  textStyle(BOLD);
  textAlign(LEFT, TOP);
  if (title) {
    textSize(44 * S);
    text(title, x, y);
  } else {
    textSize(30 * S);
    text("S W I N G   G I R L S   &   B O Y S", x, y + 8 * S);
  }

  // "SERENADEN ▬ 96" 처럼 노란 막대가 들어간 줄
  const y2 = y + 62 * S;
  textSize(20 * S);
  const label = "S W I N G";
  text(label, x, y2);
  const lw = textWidth(label) + 12 * S;
  fill(COL.yellow);
  rect(x + lw, y2 + 5 * S, 56 * S, 12 * S);
  fill(COL.black);
  text("N º " + nf(posterNo, 2), x + lw + 68 * S, y2);

  // 작은 정보 칸 3개
  textStyle(NORMAL);
  textSize(11 * S);
  const cols = [
    ["지금 코드", `${currentChord}  →  ${nextChord}`],
    ["BPM " + (bpmSlider ? bpmSlider.value() : 108), Band.quantize ? "박자 보정 켜짐" : "박자 보정 꺼짐"],
    ["피아노  ● 모음 멜로디  ▲ 자음 코드", "트럼펫  ✊↔✊ 두 주먹   ·   베이스  ┃ 줄 긋기"],
  ];
  const cw = min(200 * S, (L.x1 - L.x0) / 3);
  cols.forEach((c, k) => {
    const cx = x + k * cw;
    const cy = y2 + 40 * S;
    stroke(COL.black);
    strokeWeight(1);
    line(cx, cy - 6 * S, cx + cw - 16 * S, cy - 6 * S);
    noStroke();
    textStyle(BOLD);
    text(c[0], cx, cy);
    textStyle(NORMAL);
    text(c[1], cx, cy + 16 * S);
  });

  if (sourceNote) {
    textSize(11 * S);
    fill(COL.ink);
    text(sourceNote, x, height - 18 * S);
  }
}

// 8마디가 다 차면 지금 화면을 찍어 썸네일로 보내고 새 포스터 시작
function checkPosterDone() {
  if (nowBeat() < posterStart + POSTER_BEATS) return;
  posters.push({ img: get(0, 0, L.posterW, height), rot: radians(random(-4, 4)), born: millis() });
  if (posters.length > 6) posters.shift();
  posterStart += POSTER_BEATS;
  posterNo++;
  // 누르고 있는 음(키, 트럼펫)만 남기고, 새 포스터 맨 앞에서 이어지게 함
  elements = elements.filter((e) => (e.code && held.has(e.code)) || e === hornEl);
  for (const e of elements) {
    e.beat = e.holdStart = posterStart;
    e.prev = null;
  }
  typed = [];
  lastMelody = null;
}

// 오른쪽 아래: 지난 포스터들
function drawWall() {
  if (!posters.length) return;
  const avail = height - L.typoTop - 30 * S;
  let th = min(avail, 150 * S);
  let tw = (th * L.posterW) / height;
  if (tw > L.colW * 0.42) {
    tw = L.colW * 0.42;
    th = (tw * height) / L.posterW;
  }
  const right = L.colX + L.colW;
  const baseX = right - tw / 2;
  const baseY = height - th / 2 - 14 * S;
  noStroke();
  fill(COL.black);
  textSize(11 * S);
  textStyle(BOLD);
  textAlign(RIGHT, BOTTOM);
  text("지난 포스터", right, baseY - th / 2 - 8 * S);
  const gap = posters.length > 1 ? min(tw * 0.72, (L.colW - tw) / (posters.length - 1)) : 0;
  posters.forEach((p, k) => {
    const idx = posters.length - 1 - k; // 최신이 오른쪽
    const t = constrain((millis() - p.born) / 400, 0, 1);
    push();
    translate(baseX - idx * gap, baseY);
    rotate(p.rot);
    scale(lerp(2.2, 1, t));
    drawingContext.shadowColor = "rgba(10, 20, 40, 0.35)";
    drawingContext.shadowBlur = 8;
    fill(COL.white);
    rect(-tw / 2 - 3, -th / 2 - 3, tw + 6, th + 6);
    drawingContext.shadowBlur = 0;
    image(p.img, -tw / 2, -th / 2, tw, th);
    pop();
  });
}

// ================= 오른쪽: 트럼펫 카메라 =================
// 카메라 영상(흑백, 거울 모드) 위에 손 관절(노드)과 뼈대(마디), 손바닥 중심, 음 높이 칸을 그림
function drawPanelLabel(x, y, name, hint) {
  noStroke();
  fill(COL.black);
  textFont("Helvetica");
  textAlign(LEFT, BOTTOM);
  textStyle(BOLD);
  textSize(13 * S);
  text(name, x, y - 6 * S);
  const nw = textWidth(name) + 10 * S;
  textStyle(NORMAL);
  textSize(11 * S);
  text(hint, x + nw, y - 6 * S);
}

function drawCamPanel() {
  const p = L.cam;
  const ctx = drawingContext;
  drawPanelLabel(p.x, p.y, "TRUMPET", "주먹 하나는 입에 · 거리 = 음 높이 · 편 손 = 크기");

  // 영상
  noStroke();
  fill(COL.black);
  rect(p.x, p.y, p.w, p.h);
  if (Hand.el && Hand.el.readyState >= 2) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(p.x, p.y, p.w, p.h);
    ctx.clip();
    ctx.filter = "grayscale(1) contrast(1.15) brightness(1.1)";
    ctx.translate(p.x + p.w, p.y);
    ctx.scale(-1, 1); // 거울처럼
    ctx.drawImage(Hand.el, 0, 0, p.w, p.h);
    ctx.restore();
    // 파란 포스터 톤으로 물들이기
    ctx.save();
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = "rgba(36, 89, 189, 0.55)";
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.restore();
  }

  // 아래쪽 눈금자: 두 주먹 사이 거리 → 어떤 음 (왼쪽 = 가까움 = 낮은 음)
  const n = TRUMPET_SCALE.length;
  const rx0 = p.x + 10 * S;
  const rx1 = p.x + p.w - 10 * S;
  const ry = p.y + p.h - 26 * S;
  const slotX = (k) => lerp(rx0, rx1, k / n);
  noStroke();
  fill(17, 18, 20, 150);
  rect(p.x, ry - 8 * S, p.w, 34 * S);
  textAlign(CENTER, CENTER);
  textSize(10 * S);
  for (let k = 0; k < n; k++) {
    const on = Trumpet.playing && Trumpet.slot === k;
    if (on) {
      fill(COL.red);
      rect(slotX(k) + 1, ry - 8 * S, slotX(k + 1) - slotX(k) - 2, 34 * S);
    }
    fill(on ? COL.white : "rgba(246,244,236,0.6)");
    textStyle(on ? BOLD : NORMAL);
    text(TRUMPET_SCALE[k], (slotX(k) + slotX(k + 1)) / 2, ry + 9 * S);
  }
  if (Hand.two) {
    // 지금 거리 표시 ▼
    const dx = map(constrain(Hand.dist, DIST_NEAR, DIST_FAR), DIST_NEAR, DIST_FAR, rx0, rx1);
    fill(COL.yellow);
    triangle(dx - 5 * S, ry - 8 * S, dx + 5 * S, ry - 8 * S, dx, ry - 1 * S);
  }

  // 두 주먹 사이 선: 부는 중이면 빨갛고, 펼수록 굵어짐. 가운데에 지금 음
  const palmXY = (h) => ({ x: p.x + h.palm.x * p.w, y: p.y + h.palm.y * p.h });
  if (Hand.two) {
    const A = palmXY(Hand.hands[0]);
    const B = palmXY(Hand.hands[1]);
    stroke(Trumpet.playing ? COL.red : "rgba(246,244,236,0.7)");
    strokeWeight((Trumpet.playing ? 3 + 9 * Hand.level : 1.5) * S);
    line(A.x, A.y, B.x, B.y);
    if (Trumpet.playing && Trumpet.cur) {
      const mx = (A.x + B.x) / 2;
      const my = (A.y + B.y) / 2;
      noStroke();
      fill(COL.black);
      rect(mx - 20 * S, my - 11 * S, 40 * S, 22 * S);
      fill(COL.white);
      textAlign(CENTER, CENTER);
      textStyle(BOLD);
      textSize(12 * S);
      text(Trumpet.cur.note, mx, my);
    }
  }

  // 주먹 원: 바깥 고리 = 활짝 편 크기, 안쪽 빨간 원 = 지금 편 정도(소리 크기)
  for (const h of Hand.hands) {
    const c = palmXY(h);
    noFill();
    stroke(COL.white);
    strokeWeight(2 * S);
    circle(c.x, c.y, 46 * S);
    noStroke();
    fill(226, 65, 43, 200);
    circle(c.x, c.y, 46 * S * h.level);
  }

  // 손: 마디(뼈대) → 노드(관절). 맨 위에 그려서 항상 보이게
  for (const h of Hand.hands) {
    const P = (i) => ({ x: p.x + h.kp[i].x * p.w, y: p.y + h.kp[i].y * p.h });
    stroke(COL.white);
    strokeWeight(2.2 * S);
    for (const [a, b] of HAND_LINKS) {
      const A = P(a);
      const B = P(b);
      line(A.x, A.y, B.x, B.y);
    }
    strokeWeight(1.5 * S);
    for (let i = 0; i < 21; i++) {
      const A = P(i);
      const tip = [4, 8, 12, 16, 20].includes(i);
      fill(tip ? COL.yellow : COL.black);
      circle(A.x, A.y, (tip ? 9 : 6) * S);
    }
  }
  noStroke();

  // 상태 표시
  textStyle(NORMAL);
  if (!Hand.hands.length) {
    fill(COL.white);
    textAlign(CENTER, CENTER);
    textSize(12 * S);
    text(Hand.status || "카메라 준비 중…", p.x + p.w / 2, p.y + p.h / 2 - 12 * S);
  } else {
    fill(COL.white);
    textAlign(LEFT, TOP);
    textStyle(BOLD);
    textSize(11 * S);
    const msg = !Hand.two
      ? "두 손을 모두 보여주세요"
      : (Trumpet.playing ? `부는 중 · 크기 ${round(Hand.level * 100)}%` : "한 손을 펴면 소리가 나요") +
        `   거리 ${nf(Hand.dist, 1, 1)}`;
    text(msg, p.x + 8 * S, p.y + 6 * S);
  }
}

// ================= 오른쪽: 베이스 줄 =================
function drawBassPanel() {
  const p = L.bass;
  drawPanelLabel(p.x, p.y, "BASS", "트랙패드로 줄을 긋거나 탭");
  noStroke();
  fill(246, 244, 236, 40);
  rect(p.x, p.y, p.w, p.h);

  const chord = PROGRESSION.find((c) => c.name === currentChord) || PROGRESSION[0];
  const notes = BassPad.notesFor(chord);
  const now = performance.now();
  for (let k = 0; k < 4; k++) {
    const y = BassPad.stringY(k);
    const age = (now - BassPad.hit[k]) / 1000;
    const amp = age < 1.2 ? 9 * S * exp(-age * 4) : 0; // 튕긴 줄이 떨리다 멈춤
    const x0 = p.x + 44 * S;
    const x1 = p.x + p.w - 12 * S;
    // 줄: 아래(근음)일수록 굵게
    stroke(amp > 0.5 ? COL.red : COL.black);
    strokeWeight((3.2 - k * 0.6) * S);
    noFill();
    beginShape();
    for (let i = 0; i <= 24; i++) {
      const f = i / 24;
      const wob = amp * sin(f * PI) * sin(now / 22 + k);
      vertex(lerp(x0, x1, f), y + wob);
    }
    endShape();
    // 줄 끝 노드
    noStroke();
    fill(COL.black);
    circle(x0, y, 7 * S);
    circle(x1, y, 7 * S);
    // 음 이름 + 몇 도인지
    textAlign(LEFT, CENTER);
    textStyle(BOLD);
    textSize(12 * S);
    fill(BassPad.hover === k ? COL.red : COL.black);
    const name = Tone.Frequency(notes[k], "midi").toNote().replace(/\d/, "");
    text(name, p.x + 8 * S, y);
    textStyle(NORMAL);
    textSize(9 * S);
    text(BASS_DEGREE[k], p.x + 28 * S, y + 1);
  }
}

// ================= 시작 화면 =================
function drawOpening() {
  let a = 255;
  if (openT0 !== null) {
    a = 255 * (1 - constrain((millis() - openT0) / 700, 0, 1));
    if (a <= 0) return;
  }
  push();
  drawingContext.globalAlpha = a / 255;
  drawBackground();
  const cx = width / 2;
  const cy = height / 2;
  noStroke();
  // 장식 도형
  fill(COL.black);
  circle(cx - 260 * S, cy - 150 * S, 46 * S);
  circle(cx - 205 * S, cy - 150 * S, 46 * S);
  triangle(cx + 180 * S, cy - 190 * S, cx + 280 * S, cy - 190 * S, cx + 280 * S, cy - 120 * S);
  fill(COL.white);
  circle(cx + 120 * S, cy - 130 * S, 34 * S);
  fill(COL.yellow);
  push();
  translate(cx - 120 * S, cy - 100 * S);
  rotate(radians(-12));
  rect(0, 0, 300 * S, 12 * S);
  pop();

  fill(COL.black);
  textFont("Helvetica");
  textStyle(BOLD);
  textAlign(CENTER, CENTER);
  textSize(constrain(width * 0.05, 28, 64));
  text("S W I N G   G I R L S   &   B O Y S", cx, cy);
  textStyle(NORMAL);
  textSize(18 * S);
  text("피아노 · 트럼펫 · 베이스 — 치는 음마다 포스터가 그려지는 재즈 잼", cx, cy + 56 * S);
  textSize(15 * S);
  const blink = scene === "opening" ? 0.55 + 0.45 * sin(millis() / 300) : 1;
  drawingContext.globalAlpha = (a / 255) * blink;
  text(scene === "opening" ? "▶ 클릭하거나 Enter를 눌러 시작" : statusMsg, cx, cy + 110 * S);
  pop();
  drawingContext.globalAlpha = 1;
}

// ================= 시작 =================
async function startShow() {
  if (scene !== "opening") return;
  scene = "loading";
  statusMsg = "악기 소리 불러오는 중…";

  await Tone.start(); // 브라우저는 클릭/키 입력이 있어야 소리를 낼 수 있음
  const audio = setupAudio();
  // 반주(드럼·자동 베이스)는 도형을 그리지 않음 → 포스터에는 참여자가 친 음만 남음
  const band = makeBand(audio.bandOut, {
    beat(b, chord, next) {
      currentChord = chord.name;
      nextChord = next.name;
    },
    fill() {},
  });

  // 트럼펫·베이스: 소리가 나는 순간에 포스터에 도형이 생김
  Trumpet.onNote = (note, t, vel, legato) => {
    const beat = beatAtTime(t);
    Tone.Draw.schedule(() => addHorn(note, vel, beat, legato), t);
  };
  Trumpet.onEnd = (t) => {
    const beat = beatAtTime(t);
    Tone.Draw.schedule(() => endHorn(beat), t);
  };
  BassPad.onPluck = (midi, t, vel) => {
    const beat = beatAtTime(t);
    Tone.Draw.schedule(() => addBass(midi, vel, beat), t);
  };
  BassPad.load(audio.bus);

  const [pianoSrc, trumpetSrc] = await Promise.all([Piano.load(audio.pianoOut), Trumpet.load(audio.pianoOut)]);
  const missing = [pianoSrc === "synth" && "피아노", trumpetSrc === "synth" && "트럼펫"].filter(Boolean);
  if (missing.length) {
    sourceNote = `${missing.join("·")} 샘플을 불러오지 못해 기본 신시 소리로 연주합니다. (인터넷 연결 확인)`;
  }

  // 트럼펫 연주자 카메라: 손 상태가 바뀔 때마다 트럼펫에 전달
  if (!demoMode) {
    Hand.start((h) => Trumpet.update(h.two, h.dist, h.level));
  } else {
    Hand.status = "데모: 트럼펫·베이스 자동 연주";
  }

  band.start(0);
  Tone.Transport.start("+0.1");
  posterStart = 0;
  scene = "play";
  openT0 = millis();
  ui.style("display", "flex");
  if (demoMode) autoPlay();
}

// ?demo : 세 사람이 치는 것처럼 자동으로 연주 (테스트, 전시 대기 화면용)
const demoMode = new URLSearchParams(location.search).has("demo");
function autoPlay() {
  // 피아노: 아무 키나
  const step = () => {
    const code = random() < 0.3 ? random(CHORD_KEYS).code : random(MELODY_KEYS).code;
    press(code, random() < 0.15);
    setTimeout(() => release(code), random(80, 700));
    setTimeout(step, random([280, 280, 550, 900, 1400]));
  };
  step();

  // 트럼펫: 몇 초에 한 번씩 짧은 프레이즈 (두 주먹을 펴고 사이를 벌렸다 좁혔다)
  let d = (DIST_NEAR + DIST_FAR) / 2;
  const phrase = () => {
    const end = millis() + random(1200, 3200);
    const tick = () => {
      d = constrain(d + random(-0.8, 0.8), DIST_NEAR, DIST_FAR);
      Trumpet.update(true, d, random(0.4, 1));
      if (millis() < end) setTimeout(tick, random([200, 280, 420]));
      else {
        Trumpet.update(false, d, 0);
        setTimeout(phrase, random(1500, 4000));
      }
    };
    tick();
  };
  setTimeout(phrase, 1500);

  // 베이스: 박마다 가끔 줄 하나
  const bass = () => {
    if (random() < 0.6) BassPad.pluck(random([0, 0, 1, 2, 3]), random(0.6, 0.95));
    setTimeout(bass, (60 / Tone.Transport.bpm.value) * 1000 * random([1, 1, 2]));
  };
  setTimeout(bass, 800);
}

// ================= 연주 =================
function press(code, strong) {
  if (scene !== "play" || held.has(code)) return;
  const chord = chordByCode[code];
  const mel = melodyByCode[code];
  if (!chord && !mel) return;

  // 박자 보정: 다음 스윙 박자에 맞춰 소리 낼 시각
  const t = Band.noteTime();
  // 자음은 그 시각에 반주가 연주 중인 코드를, 줄 위치(낮게/중간/높게)에 맞는 보이싱으로 침
  const progChord = Band.chordAtTime(t);
  const notes = chord ? progChord.voicings[chord.register] : [mel.note];
  const velocity = (strong ? 0.95 : 0.5) + (mel ? 0.05 : 0);
  Piano.attack(notes, velocity, t);
  Band.registerPress(t);
  const h = { notes, strong, time: t, el: null };
  held.set(code, h);

  // 도형도 소리가 나는 순간에 생김
  const beat = beatAtTime(t);
  Tone.Draw.schedule(() => {
    h.el = chord ? addChord(progChord, chord.register, strong, beat) : addMelody(mel.note, strong, beat);
    h.el.code = code;
    if (!held.has(code)) h.el.holdEnd = beat; // 소리 나기 전에 이미 뗀 경우
    if (typed.length < 24) typed.push((chord || mel).jamo);
  }, t);
}

function release(code) {
  const h = held.get(code);
  if (!h) return;
  held.delete(code);
  if (h.el) h.el.holdEnd = nowBeat();
  // 같은 음을 다른 키가 아직 누르고 있으면 그 음은 끄지 않음
  const stillHeld = new Set([...held.values()].flatMap((x) => x.notes));
  const toRelease = h.notes.filter((n) => !stillHeld.has(n));
  // 박자 보정으로 소리가 아직 안 났을 수 있으니, 최소한 울린 뒤에 끔
  if (toRelease.length) Piano.release(toRelease, Math.max(Tone.now(), h.time + 0.08));
}

// ================= 입력 =================
// 키보드는 p5의 keyPressed 대신 브라우저 이벤트를 직접 씀.
// 한글 입력 상태에서는 keyCode가 전부 229로 바뀌어 p5가 동시 입력을 씹어버리기 때문.
// e.code("KeyA" 등)는 한/영 상태와 상관없이 실제 자판 위치를 알려줌.
window.addEventListener("keydown", (e) => {
  if (scene === "opening" && (e.code === "Enter" || e.code === "Space")) {
    e.preventDefault();
    startShow();
    return;
  }
  if (scene !== "play" || e.ctrlKey || e.metaKey || e.altKey) return;
  // 스페이스 = 띄어쓰기, 백스페이스 = 한 글자 지우기 (포스터 제목에만 반영)
  if (e.code === "Space") {
    e.preventDefault();
    if (!e.repeat && typed.length && typed[typed.length - 1] !== " ") typed.push(" ");
    return;
  }
  if (e.code === "Backspace") {
    e.preventDefault();
    typed.pop();
    return;
  }
  if (!chordByCode[e.code] && !melodyByCode[e.code]) return;
  e.preventDefault();
  if (!e.repeat) press(e.code, e.shiftKey);
});
window.addEventListener("keyup", (e) => release(e.code));
window.addEventListener("blur", () => [...held.keys()].forEach(release));

// 베이스: 트랙패드로 커서를 움직여 줄을 가로지르면 튕김
window.addEventListener("pointermove", (e) => {
  if (scene !== "play") return;
  // 빠르게 그으면 이벤트 사이에 줄을 건너뛸 수 있어서, 합쳐진 중간 위치까지 모두 확인
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
  for (const c of evs.length ? evs : [e]) BassPad.move(c.clientX, c.clientY, c.timeStamp);
});

// 그림 영역을 클릭하면 코드 한 번 (마우스로만 해 보는 사람용)
function mousePressed() {
  if (scene === "opening") {
    startShow();
    return;
  }
  if (scene !== "play") return;
  if (BassPad.click(mouseX, mouseY)) return; // 베이스 줄 탭
  if (mouseY > L.top && mouseY < L.typoTop && mouseX > L.x0 && mouseX < L.x1) {
    press("KeyA", keyIsDown(SHIFT));
    mouseKey = "KeyA";
  }
}

function mouseReleased() {
  if (mouseKey) {
    release(mouseKey);
    mouseKey = null;
  }
}

// ================= BPM / 박자 보정 / 반주 버튼 (p5 DOM) =================
function buildControls() {
  ui = createDiv().class("controls");
  ui.style("display", "none");
  createSpan("BPM").parent(ui);
  bpmSlider = createSlider(70, 180, 108, 1).parent(ui);
  bpmLabel = createSpan("108").class("bpm-val").parent(ui);
  bpmSlider.input(() => {
    const v = bpmSlider.value();
    bpmLabel.html(v);
    Tone.Transport.bpm.rampTo(v, 0.2);
  });
  quantBtn = createButton("박자 보정 켜짐").parent(ui);
  quantBtn.mousePressed(() => {
    Band.quantize = !Band.quantize;
    quantBtn.html(Band.quantize ? "박자 보정 켜짐" : "박자 보정 꺼짐");
    quantBtn.elt.blur();
  });
  drumBtn = createButton("반주 멈춤").parent(ui);
  drumBtn.mousePressed(toggleDrums);
}

function toggleDrums() {
  if (Tone.Transport.state === "started") {
    Tone.Transport.pause();
    drumBtn.html("반주 시작");
  } else {
    Tone.Transport.start();
    drumBtn.html("반주 멈춤");
  }
  drumBtn.elt.blur();
}
