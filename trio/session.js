// Session controls and bounded visual feedback; audio follows Transport time.
let sessionMode = 'trio';
function humanInstrument(id) { return sessionMode === 'trio' || sessionMode.split('+').includes(id); }
function syncHumanBass() {
  Band.autoBassEnabled = true;
  for (const output of Band.autoBassOutputs) output.gain.rampTo(Band.autoBassEnabled ? 1 : 0, .06);
}

let swingEndEvent = null;
function scheduleSwingEnding() {
  if (swingEndEvent !== null) Tone.Transport.clear(swingEndEvent);
  swingEndEvent = null;
  if (song === 'swing') swingEndEvent = Tone.Transport.scheduleOnce((time) => { Tone.Draw.schedule(() => { if (!songEnded && song === 'swing') endSong(); }, time); }, 90);
}

const sessionBar = document.createElement('nav');
sessionBar.className = 'session-bar';
sessionBar.innerHTML = '<button data-action="reset">↺ 처음부터</button><label>연주 모드 <select aria-label="연주 모드"><option value="trio">3인 합주</option><option value="piano+trumpet">2인 · 피아노 + 트럼펫</option><option value="piano+bass">2인 · 피아노 + 베이스</option><option value="trumpet+bass">2인 · 트럼펫 + 베이스</option><option value="piano">1인 · 피아노</option><option value="trumpet">1인 · 트럼펫</option><option value="bass">1인 · 베이스</option></select></label><button data-action="swing">밤 · 스윙</button><button data-action="bebop">낮 · 비밥</button><button data-action="camera">카메라 다시 연결</button><button data-action="end">공연 끝내기</button>';
document.body.append(sessionBar);
sessionBar.querySelector('select').onchange = (e) => {
  [...held.keys()].forEach(release);
  sessionMode = e.target.value;
  syncHumanBass();
  if (Trumpet.playing) Trumpet.stop();
  if (scene === 'play') {
    Band.accompanimentEnabled = true;
    backingOutput.gain.rampTo(Band.accompanimentEnabled ? 1 : 0, .2);
  }
};
sessionBar.onclick = async (e) => {
  const action = e.target.dataset.action;
  if (action === 'reset') { await goHome();return; }
  if (action === 'camera') { stopTrumpetInput(); Hand.error = ''; startTrumpetInput(); return; }
  if (scene !== 'play') return;
  if (action === 'end') endSong();
  if (action === 'swing' || action === 'bebop') {
    if (Trumpet.playing) Trumpet.stop();
    [...held.keys()].forEach(release);
    Tone.Transport.stop();
    if (bandEngine) bandEngine.dispose();
    songEnded = false;
    cueEnd.hidden = true;
    Band.form = null;
    Tone.Transport.bpm.value = action === 'bebop' ? 168 : 108;
    Tone.Transport.swing = action === 'bebop' ? .15 : .5;
    chooseSong(action);
    finishIntro();
  }
};
let autoBeat = 0;
// 1·2인 모드에서 사람이 없는 악기를 밴드가 대신 연주 (매 박 똑같이 치면 기계 같아서, 스윙 리듬·짧은 프레이즈로)
// 피아노: 마디마다 두 번만 '찰스턴' 식으로 가볍게 / 트럼펫: 2마디 부르고 2마디 쉼
const AUTO_COMP = [[0, 3], [2, 6], [0, 3], [3, 6]]; // 마디 안 8분음표 위치 (0 = 1박, 3 = 2박 뒷박 …)
const AUTO_PHRASES = [ // [2마디 안 8분음표 위치, TRUMPET_SCALE 번호, 길이(8분음표 수)]
  [[0, 4, 1], [1, 5, 1], [2, 6, 2], [5, 5, 1], [6, 4, 3], [10, 3, 2], [12, 4, 4]],
  [[1, 6, 1], [2, 7, 2], [4, 6, 1], [5, 5, 1], [6, 4, 2], [9, 2, 1], [10, 3, 4]],
  [[0, 2, 2], [3, 3, 1], [4, 4, 2], [7, 5, 1], [8, 6, 4], [13, 5, 1], [14, 4, 2]],
  [[2, 7, 1], [3, 8, 3], [7, 7, 1], [8, 6, 2], [11, 5, 1], [12, 4, 4]],
];
new Tone.Loop((time) => {
  if (scene !== 'play' || songEnded || sessionMode === 'trio') return;
  const eighth = Math.round(Tone.Transport.getTicksAtTime(time) / (Tone.Transport.PPQ / 2));
  const bar = Math.floor(eighth / 8), inBar = eighth % 8;
  const eighthSec = 30 / Tone.Transport.bpm.value;
  if (!humanInstrument('piano') && AUTO_COMP[bar % 4].includes(inBar)) {
    const notes = Band.chordAtTime(time).voicings.mid;
    Piano.attack(notes, inBar === 0 ? .3 : .26, time);
    Piano.release(notes, time + Math.min(.32, eighthSec * 1.4));
    Tone.Draw.schedule(() => Characters.accent('piano'), time);
  }
  if (!humanInstrument('trumpet') && Trumpet.inst && bar % 4 < 2) {
    const phrase = AUTO_PHRASES[Math.floor(bar / 4) % AUTO_PHRASES.length];
    const hit = phrase.find(([at]) => at === (bar % 4) * 8 + inBar);
    if (hit) {
      const [, step, length] = hit;
      Trumpet.gain.gain.rampTo(.5, .05);
      Trumpet.inst.triggerAttackRelease(TRUMPET_SCALE[step], length * eighthSec * .9, time, .42);
      Tone.Draw.schedule(() => { skyNote(step / (TRUMPET_SCALE.length - 1)); Characters.accent('trumpet'); }, time);
    }
  }
  autoBeat++;
}, '8n').start(0);
function skyNote(pitch) {
  if (scene === 'play') BassSky.pluck(Math.min(3, Math.floor(pitch * 4)), .8, performance.now());
}
const originalPluck = BassPad.pluck.bind(BassPad);
BassPad.pluck = (k, velocity) => {
  if (scene === 'play' && !humanInstrument('bass')) return;
  originalPluck(k, velocity);
};
const originalPress = press;
press = (code, strong) => {
  if (scene === 'play' && !humanInstrument('piano')) return;
  originalPress(code, strong);
};
const originalTick = Characters.tick.bind(Characters);
Characters.tick = () => {
  originalTick();
  if (Characters.lastScene !== scene || Characters.lastSong !== song) {
  Characters.lastScene = scene; Characters.lastSong = song;
  document.getElementById('stage-shell').classList.toggle('daytime', song === 'bebop');
  sessionBar.querySelectorAll('[data-action]:not([data-action="reset"]):not([data-action="camera"]):not([data-action="video"])').forEach(b => { b.disabled = scene !== 'play'; });
  }
  const c = Characters.list.trumpet;
  if (!c || scene !== 'play' || songEnded || Characters.dragging === 'trumpet') return;
  // Pavement path in illustration coordinates: far left → near corner → far right.
  const phase = (performance.now() / 1000 % 48) / 12;
  const u = phase < 2 ? phase : 4 - phase;
  const path = [[110, 515], [635, 800], [1420, 535]];
  const segment = Math.min(1, Math.floor(u));
  const q = u - segment;
  const a = path[segment], b = path[segment + 1];
  const x = a[0] + (b[0] - a[0]) * q;
  const y = a[1] + (b[1] - a[1]) * q;
  c.spec.x = x * CITY_TO_SCENE;
  c.spec.y = (y + Math.sin(performance.now() / 110) * 2) * CITY_TO_SCENE;
  c.spec.scale = .62 + (y - 515) / 285 * .40;
  c.el.style.transformOrigin = `50% ${(c.spec.feet || CHARACTER_FEET) * 100}%`;
  c.el.style.transform = phase < 2 ? "scaleX(1)" : "scaleX(-1)";
  Characters.place(c);
  if (!Trumpet.playing && c.idle.length > 1) {
    const walkingFrame = c.idle[Math.floor(performance.now() / 150) % c.idle.length];
    if (c.shown !== walkingFrame) { c.el.src = walkingFrame; c.shown = walkingFrame; }
  }
};
