// Trio performance on a 3:2 Seoul riverside stage.
// Audio timing remains in piano.js, audio.js, trumpet.js and bass.js.
let scene = 'opening'; // opening -> loading -> play
let statusMsg = '';
let sourceNote = '';
let currentChord = PROGRESSION[0].name;
let nextChord = PROGRESSION[1].name;
let ui, bpmSlider, bpmLabel, drumBtn, quantBtn;
let backingOutput;
let startUi, startButton, startStatus, playPanels;
let pianoStatus, cameraView, cameraStatus, bassPadEl, bassStatus;
const bassLines = [];
const held = new Map(); // Physical key → sounding notes, scheduled onset and lit panes.
const chordByCode = Object.fromEntries(CHORD_KEYS.map((key) => [key.code, key]));
const melodyByCode = Object.fromEntries(MELODY_KEYS.map((key) => [key.code, key]));
const demoMode = new URLSearchParams(location.search).has('demo');

function preload() {
  CityStage.preload();
}

function setup() {
  createCanvas(CityStage.width, CityStage.height).parent('stage-frame');
  buildStartUi();
  buildControls();
  buildInstrumentPanels();
  noLoop(); // The stage requests frames during window light transitions.
  window.addEventListener('resize', syncBassRect);
  window.addEventListener('scroll', syncBassRect, { passive: true });
  setInterval(updateInstrumentUi, 100);
  if (new URLSearchParams(location.search).has('start')) startShow();
}

function draw() {
  CityStage.draw();
}

function windowResized() {
  syncBassRect();
}

function buildStartUi() {
  startUi = document.createElement('div');
  startUi.className = 'start-ui';
  startUi.innerHTML = '<span>피아노 · 트럼펫 · 베이스</span>';
  startButton = document.createElement('button');
  startButton.type = 'button';
  startButton.textContent = '연주 시작';
  startButton.addEventListener('click', startShow);
  startStatus = document.createElement('span');
  startStatus.className = 'start-status';
  startStatus.textContent = 'Enter · Space · 그림 클릭';
  startUi.append(startButton, startStatus);
  document.getElementById('play-ui').append(startUi);
}

function buildControls() {
  ui = createDiv().class('controls').parent('play-ui');
  ui.style('display', 'none');
  createSpan('BPM').parent(ui);
  bpmSlider = createSlider(70, 180, 108, 1).parent(ui);
  bpmLabel = createSpan('108').class('bpm-val').parent(ui);
  bpmSlider.input(() => {
    const value = bpmSlider.value();
    bpmLabel.html(value);
    Tone.Transport.bpm.rampTo(value, 0.2);
  });
  quantBtn = createButton('박자 보정 켜짐').parent(ui);
  quantBtn.mousePressed(() => {
    Band.quantize = !Band.quantize;
    quantBtn.html(Band.quantize ? '박자 보정 켜짐' : '박자 보정 꺼짐');
    quantBtn.elt.blur();
  });
  drumBtn = createButton(demoMode ? '반주 멈춤' : '반주 시작').parent(ui);
  drumBtn.mousePressed(toggleBacking);
}

function buildInstrumentPanels() {
  playPanels = document.createElement('div');
  playPanels.className = 'instrument-grid';
  playPanels.hidden = true;
  document.getElementById('play-ui').append(playPanels);

  const pianoPanel = document.createElement('section');
  pianoPanel.className = 'instrument-panel piano-panel';
  pianoPanel.innerHTML = '<h2>PIANO</h2><p>A–Z로 창문 연주 · Shift로 강세</p>';
  pianoStatus = document.createElement('output');
  pianoStatus.className = 'instrument-status';
  pianoStatus.textContent = '건반을 눌러 연주';
  pianoPanel.append(pianoStatus);
  playPanels.append(pianoPanel);

  const cameraPanel = document.createElement('section');
  cameraPanel.className = 'instrument-panel camera-panel';
  cameraPanel.innerHTML = '<h2>TRUMPET</h2><p>두 손의 거리 = 음 높이 · 손 펼침 = 크기</p>';
  cameraView = document.createElement('div');
  cameraView.className = 'camera-preview';
  cameraStatus = document.createElement('output');
  cameraStatus.className = 'instrument-status';
  cameraStatus.textContent = demoMode ? '데모 연주 대기 중' : '카메라 준비 중';
  cameraPanel.append(cameraView, cameraStatus);
  playPanels.append(cameraPanel);

  const bassPanel = document.createElement('section');
  bassPanel.className = 'instrument-panel bass-panel';
  bassPanel.innerHTML = '<h2>BASS</h2><p>줄을 가로질러 긋거나 탭</p>';
  bassPadEl = document.createElement('div');
  bassPadEl.className = 'bass-pad';
  bassPadEl.setAttribute('aria-label', '베이스 네 줄');
  for (let k = 0; k < 4; k++) {
    const line = document.createElement('div');
    line.className = 'bass-string';
    line.style.top = `${(0.84 - k * 0.22) * 100}%`;
    const label = document.createElement('span');
    label.className = 'bass-note';
    line.append(label);
    bassPadEl.append(line);
    bassLines.push({ line, label });
  }
  bassPadEl.addEventListener('pointerdown', (event) => {
    if (scene !== 'play') return;
    syncBassRect();
    BassPad.click(event.clientX, event.clientY);
    event.preventDefault();
  });
  bassStatus = document.createElement('output');
  bassStatus.className = 'instrument-status';
  bassStatus.textContent = '현재 코드 ' + currentChord;
  bassPanel.append(bassPadEl, bassStatus);
  playPanels.append(bassPanel);
}

function syncBassRect() {
  if (!bassPadEl) return;
  const rect = bassPadEl.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  // BassPad.stringY() and visible lines share the 0.84 - k*0.22 positions.
  BassPad.rect = { x: rect.left, y: rect.top, w: rect.width, h: rect.height };
}

function updateInstrumentUi() {
  if (scene !== 'play') return;
  syncBassRect();
  if (cameraView && Hand.el && Hand.el.parentElement !== cameraView) {
    Hand.el.style.cssText = 'position:static;width:100%;height:100%;object-fit:cover;transform:scaleX(-1);';
    cameraView.appendChild(Hand.el);
  }
  if (cameraStatus) {
    cameraStatus.textContent = Trumpet.playing && Trumpet.cur
      ? `연주 중 · ${Trumpet.cur.note}`
      : Hand.status || (demoMode ? '데모 연주 중' : '두 손을 보여주세요');
  }
  const chord = PROGRESSION.find((item) => item.name === currentChord) || PROGRESSION[0];
  const notes = BassPad.notesFor(chord);
  for (let k = 0; k < bassLines.length; k++) {
    const { line, label } = bassLines[k];
    label.textContent = `${Tone.Frequency(notes[k], 'midi').toNote()} · ${BASS_DEGREE[k]}`;
    line.classList.toggle('is-hovered', BassPad.hover === k);
    line.classList.toggle('is-plucked', performance.now() - BassPad.hit[k] < 360);
  }
  bassStatus.textContent = `현재 코드 ${currentChord} → ${nextChord}`;
}

async function startShow() {
  if (scene !== 'opening') return;
  scene = 'loading';
  statusMsg = '악기 소리 불러오는 중…';
  startStatus.textContent = statusMsg;
  startButton.disabled = true;
  await Tone.start();
  const audio = setupAudio();
  backingOutput = audio.bandOut;
  Band.accompanimentEnabled = demoMode;
  backingOutput.gain.value = demoMode ? 1 : 0;
  const band = makeBand(audio.bandOut, {
    beat(_beat, chord, next) {
      currentChord = chord.name;
      nextChord = next.name;
    },
    fill() {},
  });

  Trumpet.onNote = () => updateInstrumentUi();
  Trumpet.onEnd = () => updateInstrumentUi();
  BassPad.onPluck = (midi, time) => {
    Tone.Draw.schedule(() => {
      bassStatus.textContent = `베이스 ${Tone.Frequency(midi, 'midi').toNote()}`;
    }, time);
  };
  BassPad.load(audio.bus);
  const [pianoSource, trumpetSource] = await Promise.all([
    Piano.load(audio.pianoOut), Trumpet.load(audio.pianoOut),
  ]);
  const missing = [
    pianoSource === 'synth' && '피아노',
    trumpetSource === 'synth' && '트럼펫',
  ].filter(Boolean);
  if (missing.length) {
    sourceNote = `${missing.join('·')} 샘플을 불러오지 못해 기본 신시 소리로 연주합니다.`;
  }
  if (!demoMode) Hand.start((hand) => Trumpet.update(hand.two, hand.dist, hand.level));
  else Hand.status = '데모: 트럼펫·베이스 자동 연주';

  band.start(0);
  Tone.Transport.start('+0.1');
  scene = 'play';
  startUi.hidden = true;
  ui.style('display', 'flex');
  playPanels.hidden = false;
  if (sourceNote) {
    const notice = document.createElement('p');
    notice.className = 'source-note';
    notice.textContent = sourceNote;
    document.getElementById('play-ui').append(notice);
  }
  syncBassRect();
  updateInstrumentUi();
  if (demoMode) autoPlay();
}

// ?demo starts playing after the gesture that unlocks browser audio.
function autoPlay() {
  const pianoStep = () => {
    const code = random() < 0.3 ? random(CHORD_KEYS).code : random(MELODY_KEYS).code;
    press(code, random() < 0.15);
    setTimeout(() => release(code), random(80, 700));
    setTimeout(pianoStep, random([280, 280, 550, 900, 1400]));
  };
  pianoStep();
  let distance = (DIST_NEAR + DIST_FAR) / 2;
  const phrase = () => {
    const end = millis() + random(1200, 3200);
    const tick = () => {
      distance = constrain(distance + random(-0.8, 0.8), DIST_NEAR, DIST_FAR);
      Trumpet.update(true, distance, random(0.4, 1));
      if (millis() < end) setTimeout(tick, random([200, 280, 420]));
      else {
        Trumpet.update(false, distance, 0);
        setTimeout(phrase, random(1500, 4000));
      }
    };
    tick();
  };
  setTimeout(phrase, 1500);
  const bassStep = () => {
    if (random() < 0.6) BassPad.pluck(random([0, 0, 1, 2, 3]), random(0.6, 0.95));
    setTimeout(bassStep, (60 / Tone.Transport.bpm.value) * 1000 * random([1, 1, 2]));
  };
  setTimeout(bassStep, 800);
}

function press(code, strong) {
  if (scene !== 'play' || held.has(code)) return;
  const chordKey = chordByCode[code];
  const melodyKey = melodyByCode[code];
  if (!chordKey && !melodyKey) return;
  const time = Band.noteTime();
  const chord = Band.chordAtTime(time);
  const notes = chordKey ? chord.voicings[chordKey.register] : [melodyKey.note];
  const velocity = (strong ? 0.95 : 0.5) + (melodyKey ? 0.05 : 0);
  Piano.attack(notes, velocity, time);
  Band.registerPress(time);
  const lights = CityStage.lightWindows(code, notes.length, time);
  held.set(code, { notes, time, lights });
  Tone.Draw.schedule(() => {
    pianoStatus.textContent = chordKey
      ? `${chord.name} · ${chordKey.register} · ${notes.join(' · ')}`
      : `${melodyKey.note}${strong ? ' · 강세' : ''}`;
  }, time);
}

function release(code) {
  const item = held.get(code);
  if (!item) return;
  held.delete(code);
  const stillHeld = new Set([...held.values()].flatMap((value) => value.notes));
  const toRelease = item.notes.filter((note) => !stillHeld.has(note));
  const releaseTime = Math.max(Tone.now(), item.time + 0.08);
  if (toRelease.length) Piano.release(toRelease, releaseTime);
  CityStage.releaseWindows(item.lights, releaseTime);
}

function toggleBacking() {
  Band.accompanimentEnabled = !Band.accompanimentEnabled;
  backingOutput.gain.rampTo(Band.accompanimentEnabled ? 1 : 0, 0.05);
  drumBtn.html(Band.accompanimentEnabled ? '반주 멈춤' : '반주 시작');
  drumBtn.elt.blur();
}

// e.code is independent of Hangul/English input mode.
window.addEventListener('keydown', (event) => {
  if (scene === 'opening' && (event.code === 'Enter' || event.code === 'Space')) {
    event.preventDefault();
    startShow();
    return;
  }
  if (scene !== 'play' || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.code === 'Space') {
    event.preventDefault();
    if (!event.repeat) toggleBacking();
    return;
  }
  if (!chordByCode[event.code] && !melodyByCode[event.code]) return;
  event.preventDefault();
  if (!event.repeat) press(event.code, event.shiftKey);
});
window.addEventListener('keyup', (event) => release(event.code));
window.addEventListener('blur', () => [...held.keys()].forEach(release));

window.addEventListener('pointermove', (event) => {
  if (scene !== 'play') return;
  syncBassRect();
  const events = event.getCoalescedEvents ? event.getCoalescedEvents() : [];
  for (const point of events.length ? events : [event]) {
    BassPad.move(point.clientX, point.clientY, point.timeStamp);
  }
});

function mousePressed() {
  if (scene === 'opening') startShow();
}
