// 베이스: 노트북 트랙패드(또는 마우스)로 줄을 튕겨서 연주
//   화면 오른쪽 베이스 칸의 줄 4개 = 지금 코드의 근음 · 3도 · 5도 · 7도 (아래 → 위)
//   커서로 줄을 위아래로 가로지르거나, 줄을 클릭(탭)하면 소리. 빨리 그을수록 세게
//   코드가 바뀌면 줄의 음도 따라 바뀜 → 어느 줄을 튕겨도 안 틀림
//   사람이 베이스를 치는 동안엔 자동 워킹 베이스가 쉼
// 마우스로도 연주 가능: 무대를 클릭 = 지금 고른 음, 휠 = 고른 음 바꾸기
//   고를 수 있는 음 8칸 = 줄 4개(R·3·5·7) + 한 옥타브 위 4개 → 어느 칸이든 코드에 맞음

const BASS_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const BASS_DEGREE = ["R", "3", "5", "7"];
const BASS_WHEEL_LABEL = ["R", "3", "5", "7", "R↑", "3↑", "5↑", "7↑"];

const BassPad = {
  synth: null,
  rect: null,          // 화면 위 베이스 칸 {x, y, w, h} (sketch.js가 정함)
  last: null,          // 직전 커서 위치
  lastPluck: 0,
  hit: [-1e9, -1e9, -1e9, -1e9], // 줄마다 마지막으로 울린 시각(ms) → 줄 떨림 표시
  hover: -1,
  sel: 0,              // 마우스 휠로 고른 음 (0~7, BASS_WHEEL_LABEL 순서)
  selHit: -1e9,        // 고른 음을 마지막으로 친 시각(ms) → 표시 깜빡임
  onPluck: null,       // 화면용: (midi, time, velocity, string)

  load(output) {
    // 손가락으로 튕긴 콘트라베이스 느낌: 짧고 둥근 소리
    this.synth = new Tone.MonoSynth({
      oscillator: { type: "triangle" },
      envelope: { attack: 0.002, decay: 0.7, sustain: 0.12, release: 0.3 },
      filter: { type: "lowpass", Q: 1.5 },
      filterEnvelope: { attack: 0.001, decay: 0.18, sustain: 0.3, baseFrequency: 180, octaves: 3.4 }, // 노트북 스피커에서도 들리게 조금 밝게
    }).connect(output);
    this.synth.volume.value = 6; // 사람이 치는 베이스: 크게
  },

  // 코드 → 줄 4개의 음 (MIDI 번호). 근음은 A1~G#2 사이
  notesFor(chord) {
    const root = 33 + ((BASS_PC[chord.root] - 9 + 12) % 12);
    return chord.tones.map((i) => root + i);
  },

  // 마우스 휠로 고르는 8칸의 음: 줄 4개 + 한 옥타브 위
  wheelNotesFor(chord) {
    const n = this.notesFor(chord);
    return [...n, ...n.map((m) => m + 12)];
  },

  // 휠 한 칸: dir = +1(위로, 높은 음) / -1(아래로, 낮은 음)
  wheel(dir) {
    this.sel = Math.min(BASS_WHEEL_LABEL.length - 1, Math.max(0, this.sel + dir));
  },

  // 마우스 클릭 → 지금 고른 음
  pluckSelected(velocity = 0.8) {
    this.pluck(this.sel, velocity);
  },

  // 줄 k(0 = 맨 아래 근음)의 화면 높이
  stringY(k) {
    return this.rect.y + this.rect.h * (0.84 - k * 0.22);
  },

  nearest(y) {
    let best = 0;
    for (let k = 1; k < 4; k++) {
      if (Math.abs(this.stringY(k) - y) < Math.abs(this.stringY(best) - y)) best = k;
    }
    return best;
  },

  inside(x, y, pad = 0) {
    const r = this.rect;
    return r && x > r.x - pad && x < r.x + r.w + pad && y > r.y - pad && y < r.y + r.h + pad;
  },

  // 커서가 움직일 때마다: 직전 위치 → 지금 위치 사이에 줄이 있으면 튕김
  move(x, y, ms) {
    const p = this.last;
    this.last = { x, y, ms };
    this.hover = this.inside(x, y) ? this.nearest(y) : -1;
    if (!p || !this.rect || !this.synth) return;
    if (!this.inside(x, y, 12) || !this.inside(p.x, p.y, 40)) return;
    let crossed = -1;
    for (let k = 0; k < 4; k++) {
      const sy = this.stringY(k);
      if ((p.y - sy) * (y - sy) < 0) {
        // 한 번에 여러 줄을 지나면 마지막(지금 위치에 가까운) 줄만
        if (crossed < 0 || Math.abs(sy - y) < Math.abs(this.stringY(crossed) - y)) crossed = k;
      }
    }
    if (crossed < 0) return;
    const speed = Math.abs(y - p.y) / Math.max(4, ms - p.ms); // px/ms
    this.pluck(crossed, Math.min(1, 0.5 + speed * 0.3));
  },

  // 클릭(탭) → 가장 가까운 줄
  click(x, y) {
    if (!this.inside(x, y) || !this.synth) return false;
    this.pluck(this.nearest(y), 0.75);
    return true;
  },

  pluck(k, velocity) {
    const nowMs = performance.now();
    if (Band.ended || nowMs - this.lastPluck < 70) return; // 같은 줄을 문질러도 한 번만
    this.lastPluck = nowMs;
    const t = Band.noteTime();
    const chord = Band.chordAtTime(t);
    const midi = this.wheelNotesFor(chord)[k]; // k 0~3 = 줄, 4~7 = 한 옥타브 위 (마우스 휠)
    const dur = Tone.Time("4n").toSeconds() * 1.1;
    this.synth.triggerAttackRelease(Tone.Frequency(midi, "midi").toNote(), dur, t, velocity);
    Band.registerPress(t);
    // 2마디 동안 자동 워킹 베이스를 쉬게 함
    Band.humanBassUntil = t + (60 / Tone.Transport.bpm.value) * 8;
    Tone.Draw.schedule(() => {
      this.hit[k % 4] = performance.now(); // 옥타브 위 음은 같은 줄이 떨림
      if (k === this.sel) this.selHit = performance.now();
    }, t);
    if (this.onPluck) this.onPluck(midi, t, velocity, k);
  },
};
