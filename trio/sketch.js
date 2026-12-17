// Trio performance on the 3:2 Times Square stage.
// Audio timing remains in piano.js, audio.js, trumpet.js and bass.js.
let scene = 'opening'; // opening -> loading -> play
let statusMsg = '';
let sourceNote = '';
let currentChord = PROGRESSION[0].name;
let nextChord = PROGRESSION[1].name;
let currentChordObj = PROGRESSION[0]; // 베이스 줄 표시용 (비밥 곡의 코드도 담음)
// 곡 선택: 'swing' = 원래 곡(4마디 진행 무한 반복), 'bebop' = 정해진 비밥 곡 SPACE CHASE
let song = new URLSearchParams(location.search).get('song') === 'bebop' ? 'bebop' : 'swing';
let songEnded = false;
const songButtons = {};
let cueEl, cueSection, cueHint, cueBars, cueProgress, cueCount, cueEnd;
let ui, bpmSlider, bpmLabel, quantBtn;
let backingOutput;
let bandEngine;
let showAudio=null, showSamples=null;
let startUi, startButton, startStatus, playPanels;
let introEl, introStage = 'title';
const tutorialHits = { piano: 0, trumpet: 0, bass: 0 };
const TUTORIAL_GOALS = { piano: 4, trumpet: 3, bass: 4 };
const INTRO_LETTERING = {
  start: ['english-sheet.png', '27 18 385 136', 'START'],
  lesson1: ['english-sheet.png', '809 17 280 126', 'LESSON 01'],
  lesson2: ['english-sheet.png', '1097 17 282 126', 'LESSON 02'],
  lesson3: ['english-sheet.png', '1385 17 278 126', 'LESSON 03'],
  piano: ['english-sheet.png', '46 193 286 110', 'PIANO'],
  trumpet: ['english-sheet.png', '382 185 350 116', 'TRUMPET'],
  bass: ['english-sheet.png', '750 184 290 116', 'BASS'],
  riff: ['updated-phrases.png', '45 325 350 75', 'MAKE A JAZZ RIFF', 2172, 724],
  playEither: ['updated-phrases.png', '410 320 500 76', 'Play four notes with either hand.', 2172, 724],
  notes: ['updated-phrases.png', '930 322 315 75', 'MAKE THREE NOTES', 2172, 724],
  pluck: ['updated-phrases.png', '1264 322 328 75', 'PLUCK FOUR TIMES', 2172, 724],
  skip: ['english-sheet.png', '34 630 222 100', 'SKIP'],
  next: ['english-sheet.png', '307 630 290 100', 'NEXT'],
  choose: ['english-sheet.png', '668 610 430 138', 'CHOOSE YOUR RECORD'],
  swing: ['updated-phrases.png', '1600 320 272 78', 'SWING TIME', 2172, 724],
  bebop: ['updated-phrases.png', '1880 320 285 78', 'BEBOP JAM', 2172, 724],
};
let pianoStatus, cameraView, cameraStatus, bassPadEl, bassStatus, stageBassEl, bassWheelEl;
const bassLines = [];
const bassWheelCells = [];
const held = new Map(); // Physical key → sounding notes, scheduled onset and lit panes.
const chordByCode = Object.fromEntries(CHORD_KEYS.map((key) => [key.code, key]));
const melodyByCode = Object.fromEntries(MELODY_KEYS.map((key) => [key.code, key]));
const demoMode = new URLSearchParams(location.search).has('demo');
let trumpetInputAllowed = false;
let trumpetStartPending = false;
let trumpetTabLockRelease = null;
let trumpetLockPending = null;

async function acquireTrumpetTabLock() {
  if (trumpetTabLockRelease) return true;
  if (trumpetLockPending) return trumpetLockPending;
  if (!navigator.locks || !navigator.locks.request) return false;
  trumpetLockPending = new Promise((resolve) => {
    let resolved = false;
    const finish = (value) => {
      if (resolved) return;
      resolved = true;
      resolve(value);
    };
    navigator.locks.request('swing-girls-trumpet-input', { mode: 'exclusive', ifAvailable: true }, async (lock) => {
      if (!lock) return finish(false);
      let release;
      const held = new Promise((done) => { release = done; });
      trumpetTabLockRelease = release;
      finish(true);
      await held;
      if (trumpetTabLockRelease === release) trumpetTabLockRelease = null;
    }).catch(() => finish(false));
  });
  const granted = await trumpetLockPending;
  trumpetLockPending = null;
  return granted;
}

function releaseTrumpetTabLock() {
  const release = trumpetTabLockRelease;
  trumpetTabLockRelease = null;
  if (release) release();
}

// Keep the camera ready, but only let hand gestures play the active instrument.
function handleTrumpetHand(hand) {
  const lesson = scene === 'tutorial' && introStage === 'trumpet';
  const performance = scene === 'play' && !songEnded && humanInstrument('trumpet');
  if (!trumpetInputAllowed || document.hidden || (!lesson && !performance)) {
    if (Trumpet.playing) Trumpet.stop();
    return;
  }
  Trumpet.update(hand.two, hand.dist, hand.level);
}

async function startTrumpetInput() {
  // Prepare camera input after START, keeping first-screen loading free of model initialization.
  if (trumpetInputAllowed || trumpetStartPending || !['loading', 'tutorial', 'play'].includes(scene)) return;
  trumpetStartPending = true;
  let retryCamera = false;
  try {
    const granted = await acquireTrumpetTabLock();
    if (!granted) {
      Hand.status = '다른 창에서 트럼펫을 사용 중이에요';
      if (cameraStatus) cameraStatus.textContent = Hand.status;
      return;
    }
    if (document.hidden) {
      releaseTrumpetTabLock();
      return;
    }
    trumpetInputAllowed = true;
    if (demoMode) return;
    await Hand.start(handleTrumpetHand);
    if (document.hidden) stopTrumpetInput();
    else if (!Hand.el) {
      trumpetInputAllowed = false;
      releaseTrumpetTabLock();
      // 카메라 권한 창 등으로 잠깐 포커스를 잃어 도중에 멈춘 경우(오류 아님) → 다시 켬
      if (!Hand.error) retryCamera = true;
    }
  } finally {
    trumpetStartPending = false;
    if (retryCamera) setTimeout(startTrumpetInput, 300);
  }
}

function stopTrumpetInput() {
  if (!trumpetInputAllowed) return;
  trumpetInputAllowed = false;
  if (Trumpet.playing) Trumpet.stop();
  Hand.stop();
  releaseTrumpetTabLock();
}

function syncTrumpetWindow() {
  if (document.hidden) stopTrumpetInput();
  else startTrumpetInput(); // 다른 창에 갔다 오면 다시 켬 (어느 화면이든)
}

document.addEventListener('visibilitychange', syncTrumpetWindow);
window.addEventListener('focus', syncTrumpetWindow);
window.addEventListener('blur', stopTrumpetInput);

function preload() {
  CityStage.preload();
  TrafficCars.preload();
}

function setup() {
  pixelDensity(1); // The illustration already has 1500×1000 pixels; avoid Retina quadrupling.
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
  startUi.hidden = true;
  const picker = document.createElement('div');
  picker.className = 'song-picker';
  picker.setAttribute('role', 'radiogroup');
  picker.setAttribute('aria-label', '곡 선택');
  for (const [id, title, sub] of [
    ['swing', '스윙', '원래 곡 · 자유 잼'],
    ['bebop', '비밥', 'SPACE CHASE · 약 2분'],
  ]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.innerHTML = `<strong>${title}</strong><small>${sub}</small>`;
    b.addEventListener('click', () => chooseSong(id));
    songButtons[id] = b;
    picker.append(b);
  }
  startUi.append(picker);
  startButton = document.createElement('button');
  startButton.type = 'button';
  startButton.textContent = '연주 시작';
  startButton.addEventListener('click', startShow);
  startStatus = document.createElement('span');
  startStatus.className = 'start-status';
  startStatus.textContent = 'Enter · Space · 그림 클릭';
  startUi.append(startButton, startStatus);
  document.getElementById('play-ui').append(startUi);
  Characters.init(document.getElementById('stage-shell'));
  requestAnimationFrame(animateStage);
  buildIntro();
  buildSongCue();
  chooseSong(song);
}

function buildIntro() {
  introEl = document.createElement('section');
  introEl.className = 'intro-screen is-title';
  introEl.setAttribute('aria-label', '스윙착오 인트로');
  introEl.innerHTML = '<div class="intro-tv"><span class="tv-flicker"></span></div>'
    + '<div class="intro-spotlights" aria-hidden="true"><i></i><i></i></div>'
    + '<div class="intro-content"><img class="intro-logo" src="assets/logo.png" alt="스윙착오">'
    + '<p class="intro-tagline">모든 시행착오는 스윙이 된다.</p>'
    + '<div class="intro-ensemble" aria-hidden="true"><img src="assets/album-characters/piano-boy.webp" alt=""><img src="assets/album-characters/bass-boy.webp" alt=""><img src="assets/album-characters/trumpet-girl.webp" alt=""></div>'
    + `<button class="cartoon-start" type="button" aria-label="시작">${introLettering('start')}</button></div>`;
  introEl.querySelector('.cartoon-start').addEventListener('click', startShow);
  document.getElementById('stage-shell').append(introEl);
}

// 시작 직후: 몇 명이서 왔는지(1~3명) → 1·2명이면 맡을 악기 고르기. 사람이 없는 악기는 밴드가 대신 연주
const PLAYER_MODES = {
  1: [['piano'], ['trumpet'], ['bass']],
  2: [['piano', 'trumpet'], ['piano', 'bass'], ['trumpet', 'bass']],
};
const INSTRUMENT_INFO = { piano: ['피아노', '키보드'], trumpet: ['트럼펫', '웹캠 · 두 주먹'], bass: ['베이스', '트랙패드 · 마우스'] };
function humanOrder() { return ['piano', 'trumpet', 'bass'].filter(humanInstrument); }
function setSessionMode(mode) {
  sessionMode = mode;
  sessionBar.querySelector('select').value = mode;
  syncHumanBass();
}
function characterFaces(ids) {
  return `<span class="player-faces">${ids.map((id) => `<img src="assets/album-characters/${id === 'piano' ? 'piano-boy' : id === 'bass' ? 'bass-boy' : 'trumpet-girl'}.webp" alt="">`).join('')}</span>`;
}
function showPlayerPicker() {
  introStage = 'players';
  if (Trumpet.playing) Trumpet.stop();
  introEl.className = 'intro-screen is-players';
  const notes = ['', '혼자 · 악기 1개', '둘이서 · 악기 2개', '셋이서 · 트리오'];
  const lineups = ['', ['piano'], ['piano', 'trumpet'], ['piano', 'trumpet', 'bass']];
  introEl.innerHTML = `<div class="players-card"><span class="players-kicker">HOW MANY PLAYERS?</span><h1>몇 명이서 연주하나요?</h1>`
    + '<p>사람이 없는 악기는 밴드가 대신 연주해 줘요.</p><div class="players-options">'
    + [1, 2, 3].map((n) => `<button class="player-option" type="button" data-pick="${n}"><kbd>${n}</kbd>${characterFaces(lineups[n])}<b>${n}명</b><small>${notes[n]}</small></button>`).join('')
    + '</div></div>';
  introEl.querySelectorAll('[data-pick]').forEach((button) => button.addEventListener('click', () => {
    const n = Number(button.dataset.pick);
    if (n === 3) return startTutorialFor('trio');
    showInstrumentPicker(n);
  }));
}
function showInstrumentPicker(n) {
  introStage = 'players-pick';
  introEl.className = 'intro-screen is-players';
  const modes = PLAYER_MODES[n];
  introEl.innerHTML = `<div class="players-card"><span class="players-kicker">${n === 1 ? 'SOLO' : 'DUO'}</span><h1>${n === 1 ? '어떤 악기를 맡을까요?' : '어떤 두 악기를 맡을까요?'}</h1>`
    + `<p>${n === 1 ? '나머지 두 악기는' : '남은 한 악기는'} 밴드가 대신 연주해 줘요.</p><div class="players-options">`
    + modes.map((ids, i) => `<button class="player-option" type="button" data-pick="${i + 1}" data-mode="${ids.join('+')}"><kbd>${i + 1}</kbd>${characterFaces(ids)}<b>${ids.map((id) => INSTRUMENT_INFO[id][0]).join(' + ')}</b><small>${ids.map((id) => INSTRUMENT_INFO[id][1]).join(' / ')}</small></button>`).join('')
    + '</div><button class="players-back" type="button">← 인원 다시 고르기</button></div>';
  introEl.querySelectorAll('[data-mode]').forEach((button) => button.addEventListener('click', () => startTutorialFor(button.dataset.mode)));
  introEl.querySelector('.players-back').addEventListener('click', showPlayerPicker);
}
function startTutorialFor(mode) {
  setSessionMode(mode);
  tutorialHits.piano = tutorialHits.trumpet = tutorialHits.bass = 0;
  showTutorialStep(humanOrder()[0]);
}

function showTutorialStep(id) {
  introStage = id;
  if (id !== 'trumpet' && Trumpet.playing) Trumpet.stop();
  introEl.className = `intro-screen is-tutorial step-${id}`;
  const names = { piano: 'piano', trumpet: 'trumpet', bass: 'bass' };
  const lessons = { piano: 'lesson1', trumpet: 'lesson2', bass: 'lesson3' };
  const prompts = {
    piano: ['riff', 'playEither', '어떤 연주 키를 눌러도 음악이 돼요.', '하나씩 탐색하다가, 여러 키를 함께 쳐보세요!'],
    trumpet: ['notes', 'Fists to play. Open to stop.', '① 두 주먹으로 시작 → ② 멀리 벌려 높은 음', '③ 손을 펴면 멈춰요. 카메라에 두 손을 보여주세요.'],
    bass: ['pluck', 'Tap or swipe across the strings.<br>Repeat four times.', '베이스 줄을 탭하거나 위아래로 쓸어 튕겨요.', '네 번 연주하면 다음으로 넘어갈 수 있어요.'],
  };
  const englishPrompt = prompts[id][1] === 'playEither' ? introLettering('playEither') : prompts[id][1];
  const englishClass = prompts[id][1] === 'playEither' ? 'tutorial-english tutorial-english-lettering' : 'tutorial-english';
  introEl.innerHTML = `<div class="tutorial-card"><span class="tutorial-kicker">${introLettering(lessons[id])}</span>`
    + `<div class="tutorial-artwork"><img class="tutorial-character" src="assets/album-characters/${id === 'piano' ? 'piano-boy' : id === 'bass' ? 'bass-boy' : 'trumpet-girl'}.webp" alt=""></div>`
    + `<div class="tutorial-copy"><span class="tutorial-name">${introLettering(names[id])}</span><span class="tutorial-instruction">${introLettering(prompts[id][0])}</span>`
    + `${id === 'piano' ? '<div class="piano-map"><div class="piano-hand"><b>LEFT HAND · CHORDS</b><span><kbd>Q</kbd><kbd>W</kbd><kbd>E</kbd><kbd>R</kbd><kbd>T</kbd></span><span><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><kbd>F</kbd><kbd>G</kbd></span><span><kbd>Z</kbd><kbd>X</kbd><kbd>C</kbd><kbd>V</kbd></span></div><div class="piano-hand"><b>RIGHT HAND · MELODY</b><span><kbd>Y</kbd><kbd>U</kbd><kbd>I</kbd><kbd>O</kbd><kbd>P</kbd></span><span><kbd>H</kbd><kbd>J</kbd><kbd>K</kbd><kbd>L</kbd></span><span><kbd>B</kbd><kbd>N</kbd><kbd>M</kbd></span></div></div>' : id === 'trumpet' ? '<span class="tutorial-gesture">✊　↔　✊</span>' : '<span class="tutorial-gesture">〰　〰　〰　〰</span>'}`
    + `<span class="${englishClass}">${englishPrompt}</span><span class="tutorial-korean"><span>${prompts[id][2]}</span><span>${prompts[id][3]}</span></span>`
    + `<span class="tutorial-count">${lessonFeedback(id)}</span>`
    + `<div class="tutorial-actions"><button class="tutorial-skip" type="button" aria-label="건너뛰기">${introLettering('skip')}</button>`
    + `<button class="tutorial-next" type="button" aria-label="다음" disabled>${introLettering('next')}</button></div></div></div>`;
  const card = introEl.querySelector('.tutorial-card');
  const artwork = card.querySelector('.tutorial-artwork');
  const copy = card.querySelector('.tutorial-copy');
  if (id === 'trumpet') {
    trumpetLessonStep = 0;
    tutorialHits.trumpet = 0;
    copy.querySelector('.tutorial-count').textContent = lessonFeedback('trumpet');
    artwork.append(cameraView);
    copy.append(cameraStatus);
  }
  else if (cameraView.parentElement !== document.querySelector('.camera-panel')) {
    document.querySelector('.camera-panel').append(cameraView, cameraStatus);
  }
  if (id === 'bass') {
    copy.append(bassPadEl);
    requestAnimationFrame(syncBassRect);
  }
  introEl.querySelector('.tutorial-next').addEventListener('click', () => advanceTutorial(id));
  // 트럼펫: 실제 카메라에서는 음 3번이 잘 안 잡힐 수 있음 → 두 손이 보이면 바로, 아니면 6초 뒤에 NEXT를 켬
  if (id === 'trumpet') {
    const shownAt = performance.now();
    const unlock = () => {
      if (introStage !== 'trumpet') return;
      const next = introEl.querySelector('.tutorial-next');
      if (Hand.two || performance.now() - shownAt > 6000) {
        next.disabled = false;
        introEl.classList.add('is-ready');
      } else requestAnimationFrame(unlock);
    };
    requestAnimationFrame(unlock);
  }
  introEl.querySelector('.tutorial-skip').addEventListener('click', () => advanceTutorial(id));
}

function advanceTutorial(id) {
  if (introStage !== id) return;
  const order = humanOrder();
  const nextId = order[order.indexOf(id) + 1];
  if (nextId) return showTutorialStep(nextId);
  introStage = 'albums';
  if (Trumpet.playing) Trumpet.stop();
  introEl.className = 'intro-screen is-albums';
  document.querySelector('.camera-panel').append(cameraView, cameraStatus);
  stageBassEl.querySelector('.bass-side').before(bassPadEl);
  introEl.innerHTML = `<header class="record-heading"><span class="record-lettering">${introLettering('choose')}</span><h1>어떤 재즈로 연주할까요?</h1></header><div class="record-pair">
    <button class="record-card night-record" data-song="swing"><div class="record-picture" style="background-image:url('assets/city/city-stage.webp')"><span>NIGHT SESSION · 01</span><b>SWING</b></div><div class="record-copy"><h2>스윙 · 밤의 산책 <em>1분 30초 · 108 BPM</em></h2><p>길고 짧은 박자가 번갈아 흐르는 여유로운 리듬.<br>몸을 가볍게 흔들며 천천히 합주해 보세요.</p><small class="set-duration">1분 30초 후 종료 · 중간에 공연 끝내기도 가능</small><strong>스윙 연주 시작 →</strong></div></button>
    <button class="record-card day-record" data-song="bebop"><div class="record-picture" style="background-image:url('assets/city/bebop-clear-sky.png')"><span>DAY SESSION · 02</span><b>BEBOP</b></div><div class="record-copy"><h2>비밥 · 한낮의 질주 <em>약 1분 51초 · 168 BPM</em></h2><p>빠른 리듬과 예상 밖의 쉼표가 만드는 활기.<br>밴드가 멈추면 내 연주로 대답해 보세요.</p><small class="set-duration">약 1분 51초 · 언제든 공연 끝내기 가능</small><strong>비밥 연주 시작 →</strong></div></button>
    </div><footer class="record-footer"><button class="replay-tutorial" type="button">← 연주 방법 다시 보기</button><button class="replay-tutorial replay-players" type="button">인원 바꾸기</button></footer>`;
  introEl.querySelectorAll('[data-song]').forEach((card) => card.addEventListener('click', () => {
    chooseSong(card.dataset.song);
    finishIntro();
  }));
  introEl.querySelector('.replay-tutorial').addEventListener('click', () => {
    tutorialHits.piano = tutorialHits.trumpet = tutorialHits.bass = 0;
    showTutorialStep(humanOrder()[0]);
  });
  introEl.querySelector('.replay-players').addEventListener('click', showPlayerPicker);
}

// 손글씨 글자: 미리 잘라서 배경을 투명하게 구운 PNG (assets/lettering/cut, scratch: bakeletter.py)
//   예전에는 큰 글자 모음 그림 전체에 SVG 필터를 매번 걸었는데, 그래픽이 불안정하면 흰 상자로 깨졌음
//   tone: 'light' = 어두운 바탕용(밝은 글자), 'dark' = 밝은 바탕용(검은 글자)
function introLettering(key, tone = 'light') {
  const label = INTRO_LETTERING[key][2];
  const file = tone === 'light' ? `${key}-light.png` : `${key}.png`;
  return `<img class="lettering-sprite" src="assets/lettering/cut/${file}" alt="${label}" draggable="false">`;
}

// 게임 화면: 차·폭죽 캔버스(1536×1024 세 장)와 캐릭터는 초당 30번만 그림 → 남는 힘을 손 인식에
let lastStageDraw = 0, lastStageTick = 0, slowStageFrames = 0;
function animateStage(now) {
  const live = scene === 'play' && !songEnded;
  const gap = now - (lastStageTick || now);
  lastStageTick = now;
  slowStageFrames = !document.hidden && live && gap > 45 ? Math.min(30, slowStageFrames + 2) : Math.max(0, slowStageFrames - .1);
  const visualInterval = slowStageFrames > 8 ? 1000 / 20 : 1000 / 30;
  if (!document.hidden && (live || scene === 'tutorial') && now - lastStageDraw >= visualInterval - 2) {
    lastStageDraw = now;
    Characters.tick();
    if (live) {
      Traffic.tick(now, Trumpet.playing, Trumpet.distance);
      BassSky.draw(now);
    }
  }
  requestAnimationFrame(animateStage);
}

// 속도 확인용 표시: ` 키(숫자 1 왼쪽) 또는 주소 끝 ?perf
const PerfOverlay = {
  el: null, frames: 0, lastResults: 0, lastAt: 0,
  toggle() {
    if (this.el) { this.el.remove(); this.el = null; return; }
    this.el = document.createElement('div');
    this.el.className = 'perf-overlay';
    document.body.append(this.el);
    this.lastAt = performance.now(); this.frames = 0; this.lastResults = Hand.results;
    const count = () => { if (!this.el) return; this.frames++; requestAnimationFrame(count); };
    requestAnimationFrame(count);
    const show = () => {
      if (!this.el) return;
      const now = performance.now(), sec = (now - this.lastAt) / 1000;
      const fps = this.frames / sec, hand = (Hand.results - this.lastResults) / sec;
      this.el.textContent = `화면 ${fps.toFixed(0)}fps · 손 인식 ${hand.toFixed(1)}회/초 (${Hand.modelType || '-'})`;
      this.frames = 0; this.lastResults = Hand.results; this.lastAt = now;
      setTimeout(show, 1000);
    };
    setTimeout(show, 1000);
  },
};
if (new URLSearchParams(location.search).has('perf')) addEventListener('load', () => PerfOverlay.toggle());
addEventListener('keydown', (event) => { if (event.code === 'Backquote' && !event.repeat) PerfOverlay.toggle(); });

function finishIntro() {
  const exitingIntro=introEl;
  exitingIntro.classList.add('is-exiting');
  setTimeout(() => { exitingIntro.hidden = true; }, 900);
  scene = 'play';
  BassSky.start();
  Traffic.start();
  document.getElementById('stage-shell').classList.remove('is-intro');
  Band.pressTimes.length = 0;
  Band.lastPress = -Infinity;
  Band.lastFill = -Infinity;
  Band.activity = 0;
  Band.ended = false;
  syncHumanBass();
  scheduleSwingEnding();
  const callbacks = {
    beat(_beat, chord, next) {
      currentChordObj = chord;
      currentChord = chord.name;
      nextChord = next.name;
    },
    fill() {},
    section: showSection,
    count: showCount,
    end: endSong,
  };
  const bebop = song === 'bebop';
  Band.accompanimentEnabled = true; // 모든 연주 모드에서 반주는 자동 시작
  backingOutput.gain.rampTo(Band.accompanimentEnabled ? 1 : 0, 0);
  bandEngine = bebop ? makeBebopBand(backingOutput, callbacks) : makeBand(backingOutput, callbacks);

  bandEngine.start(0);
  Tone.Transport.start(song === 'bebop' ? '+2.0' : '+0.1');
  ui.style('display', 'flex');
  playPanels.hidden = false;
  stageBassEl.hidden = false;
  syncBassRect();
  updateInstrumentUi();
  if (demoMode) autoPlay();
}

function chooseSong(id) {
  song = id;
  document.getElementById("stage-shell").classList.toggle("daytime", id === "bebop");
  CityStage.requestFrame();
  for (const [key, b] of Object.entries(songButtons)) {
    b.setAttribute('aria-checked', key === id ? 'true' : 'false');
    b.classList.toggle('is-picked', key === id);
  }
  // 새로고침(곡 끝난 뒤 Enter)해도 같은 곡으로 다시 시작하도록 주소에 기록
  const params = new URLSearchParams(location.search);
  if (id === 'bebop') params.set('song', 'bebop');
  else params.delete('song');
  const query = params.toString();
  history.replaceState(null, '', location.pathname + (query ? '?' + query : ''));
}

// 비밥 곡: 무대 위에 지금 구간 · 할 일 · 진행 막대, 카운트 인(3·2·1·JAM!), 끝(THE END)
function buildSongCue() {
  const shell = document.getElementById('stage-shell');
  cueEl = document.createElement('div');
  cueEl.id = 'song-cue';
  cueEl.hidden = true;
  cueEl.innerHTML = '<div class="cue-row"><b class="cue-section"></b><span class="cue-hint"></span>'
    + '<span class="cue-bars"></span></div><div class="cue-progress"><i></i></div>';
  cueSection = cueEl.querySelector('.cue-section');
  cueHint = cueEl.querySelector('.cue-hint');
  cueBars = cueEl.querySelector('.cue-bars');
  cueProgress = cueEl.querySelector('.cue-progress i');
  cueCount = document.createElement('div');
  cueCount.id = 'cue-count';
  cueEnd = document.createElement('div');
  cueEnd.id = 'cue-end';
  cueEnd.hidden = true;
  cueEnd.setAttribute('role', 'dialog');
  cueEnd.setAttribute('aria-labelledby', 'ending-title');
  cueEnd.innerHTML = '<img class="ending-logo" src="assets/logo.png" alt="스윙착오">'
    + '<strong id="ending-title">오늘의 연주, 끝!</strong><span>모든 시행착오는 스윙이 된다.</span>'
    + '<button class="home-button home-button-big" type="button">처음으로 돌아가기</button><small>Enter 키로도 돌아갈 수 있어요</small>';
  cueEnd.querySelector('.home-button').addEventListener('click', goHome);
  // 연주 중에도 언제든 메인 화면으로 (왼쪽 위 버튼 또는 Esc)
  const homeBtn = document.createElement('button');
  homeBtn.className = 'home-button home-button-corner';
  homeBtn.type = 'button';
  homeBtn.textContent = '처음으로';
  homeBtn.title = '메인 화면으로 (Esc)';
  homeBtn.addEventListener('click', goHome);
  shell.append(cueEl, cueCount, homeBtn);
  document.body.append(cueEnd);
  BillboardCam.init(shell); // 오른쪽 탑 전광판에 트럼펫 카메라
}

// Reset the performance while retaining the reusable camera.
async function goHome() {
  if(scene==='loading' || scene==='resetting')return;
  scene='resetting';songEnded=true;Band.ended=true;
  if(Trumpet.playing)Trumpet.stop();[...held.keys()].forEach(release);
  Tone.Transport.stop();
  if(swingEndEvent!==null){Tone.Transport.clear(swingEndEvent);swingEndEvent=null;}
  if(bandEngine){bandEngine.dispose();bandEngine=null;}
  Band.accompanimentEnabled=false;Band.form=null;Band.pressTimes.length=0;
  if(backingOutput)backingOutput.gain.value=0;
  cueEnd.hidden=true;cueEl.hidden=true;cueCount.classList.remove('pop');
  document.querySelector('.camera-panel').append(cameraView,cameraStatus);
  stageBassEl.querySelector('.bass-side').before(bassPadEl);
  ui.style('display','none');playPanels.hidden=true;stageBassEl.hidden=true;
  introEl.remove();introStage='title';tutorialHits.piano=tutorialHits.trumpet=tutorialHits.bass=0;
  BassSky.bursts=[];BassSky.dayHits=[];BassSky.birds=[];BassSky.energy=0;
  document.getElementById('stage-shell').classList.add('is-intro');
  Tone.Transport.bpm.value=108;Tone.Transport.swing=.5;chooseSong('swing');
  sessionMode='trio';sessionBar.querySelector('select').value='trio';autoBeat=0;
  currentChordObj=PROGRESSION[0];currentChord=currentChordObj.name;nextChord=PROGRESSION[1].name;
  scene='opening';songEnded=false;Band.ended=false;
  BassPad.lastScheduled=-Infinity;BassPad.lastPluck=-Infinity;
  buildIntro();
}

function showSection(section, bar, total) {
  cueEl.hidden = false;
  cueEl.dataset.section = section;
  cueSection.textContent = section;
  cueHint.textContent = SECTION_HINT[section] || '';
  cueBars.textContent = `${bar + 1} / ${total}마디`;
  cueProgress.style.width = `${((bar + 1) / total) * 100}%`;
}

function showCount(word) {
  cueCount.textContent = word;
  cueCount.classList.toggle('is-jam', word === 'JAM!');
  cueCount.classList.remove('pop');
  void cueCount.offsetWidth; // 애니메이션을 처음부터 다시
  cueCount.classList.add('pop');
}

function endSong() {
  if (songEnded) return;
  if (swingEndEvent !== null) { Tone.Transport.clear(swingEndEvent); swingEndEvent = null; }
  songEnded = true;
  Band.ended = true; // 이후 입력은 소리 안 냄
  if (Trumpet.playing) Trumpet.stop();
  [...held.keys()].forEach(release);
  Tone.Transport.pause(); // 마지막 화음이 다 울리고 나서 멈춤
  cueEl.hidden = true;
  cueEnd.hidden = false;
  cueEnd.querySelector('button').focus({preventScroll:true});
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
  // 캐릭터는 마우스로 끌어서 옮길 수 있음. 이 버튼은 처음 위치로 되돌림
  const resetBtn = createButton('캐릭터 위치 초기화').parent(ui);
  resetBtn.mousePressed(() => {
    Characters.resetPositions();
    resetBtn.elt.blur();
  });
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
  cameraPanel.innerHTML = '<h2>TRUMPET</h2><p>한 주먹은 입에 대고 다른 손을 쥐어 연주해요. 꽉 쥘수록 소리가 커지고, 두 손을 벌릴수록 음이 높아지면서 차가 빨라져요.</p>';
  // 카메라 영상 + 손 트래킹(마디·노드)을 그리는 칸
  cameraView = document.createElement('div');
  cameraView.className = 'camera-preview';
  HandView.init(cameraView);
  cameraStatus = document.createElement('output');
  cameraStatus.className = 'instrument-status';
  cameraStatus.textContent = demoMode ? '데모 연주 대기 중' : '카메라 준비 중';
  cameraPanel.append(cameraView, cameraStatus);
  playPanels.append(cameraPanel);

  // 아래 패널에는 안내만 남기고, 줄 칸은 무대 그림 바로 아래에 길게 둠 (무대를 보면서 연주)
  const bassPanel = document.createElement('section');
  bassPanel.className = 'instrument-panel bass-panel';
  bassPanel.innerHTML = '<h2>BASS</h2><p>무대 아래의 줄을 튕기면 밤하늘에 별이 반짝여요.</p>'
    + '<span class="instrument-status">커서로 줄을 위아래로 긋거나 탭해서 연주해요.</span>';
  playPanels.append(bassPanel);
  stageBassEl = document.createElement('section');
  stageBassEl.className = 'stage-bass';
  stageBassEl.hidden = true;
  stageBassEl.innerHTML = '<h2>BASS <small>트랙패드: 줄 긋기</small>'
    + '<small>마우스: 무대 클릭 = 소리 · 휠 = 음 바꾸기</small></h2>';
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
    if (scene !== 'play' && !(scene === 'tutorial' && introStage === 'bass')) return;
    syncBassRect();
    BassPad.click(event.clientX, event.clientY);
    event.preventDefault();
  });
  bassStatus = document.createElement('output');
  bassStatus.className = 'instrument-status';
  bassStatus.textContent = '현재 코드 ' + currentChord;
  // 마우스 휠로 고른 음 표시: 8칸 (R 3 5 7 + 한 옥타브 위), 고른 칸이 밝게
  bassWheelEl = document.createElement('div');
  bassWheelEl.className = 'bass-wheel';
  bassWheelEl.setAttribute('aria-label', '마우스 휠로 고른 베이스 음');
  for (let k = 0; k < BASS_WHEEL_LABEL.length; k++) {
    const cell = document.createElement('span');
    bassWheelEl.append(cell);
    bassWheelCells.push(cell);
  }
  const side = document.createElement('div');
  side.className = 'bass-side';
  side.append(bassStatus, bassWheelEl);
  stageBassEl.append(bassPadEl, side);
  // 무대 그림 바로 아래 (다른 조작 칸보다 위)
  document.getElementById('play-ui').prepend(stageBassEl);
  setupBassMouse();
}

// 마우스 베이스: 무대 클릭 = 지금 고른 음, 휠 = 고른 음 바꾸기 (무대와 베이스 줄 칸 위에서)
function setupBassMouse() {
  const stage = document.getElementById('stage-shell');
  let acc = 0;
  const onWheel = (event) => {
    if (scene !== 'play') return;
    event.preventDefault(); // 휠로 페이지가 스크롤되지 않게
    const d = event.deltaMode === 1 ? event.deltaY * 33 : event.deltaY;
    if (Math.abs(d) >= 50) {
      // 마우스 휠: 한 칸 = 한 음
      BassPad.wheel(d < 0 ? 1 : -1); // 위로 굴리면 높은 음
      acc = 0;
    } else {
      // 트랙패드 두 손가락 스크롤은 잘게 들어옴 → 모아서 60마다 한 음
      acc += d;
      if (Math.abs(acc) >= 60) {
        BassPad.wheel(acc < 0 ? 1 : -1);
        acc = 0;
      }
    }
    updateBassWheelUi();
  };
  stage.addEventListener('wheel', onWheel, { passive: false });
  stageBassEl.addEventListener('wheel', onWheel, { passive: false });
  stage.addEventListener('pointerdown', (event) => {
    if ((scene !== 'play' && !(scene === 'tutorial' && introStage === 'bass')) || event.button !== 0 || event.pointerType !== 'mouse') return;
    if (event.target.closest('.character, .bass-pad')) return; // 줄 칸 자체는 한 번만 튕김
    BassPad.pluckSelected(0.85);
  });
}

function updateBassWheelUi() {
  if (!bassWheelEl) return;
  const notes = BassPad.wheelNotesFor(currentChordObj);
  const flash = performance.now() - BassPad.selHit < 220;
  bassWheelCells.forEach((cell, k) => {
    cell.textContent = `${BASS_WHEEL_LABEL[k]} ${Tone.Frequency(notes[k], 'midi').toNote()}`;
    cell.classList.toggle('is-selected', BassPad.sel === k);
    cell.classList.toggle('is-hit', BassPad.sel === k && flash);
  });
}

function syncBassRect() {
  if (!bassPadEl) return;
  const rect = bassPadEl.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  // BassPad.stringY() and visible lines share the 0.84 - k*0.22 positions.
  BassPad.rect = { x: rect.left, y: rect.top, w: rect.width, h: rect.height };
}

function updateInstrumentUi() {
  Hand.setDetectionActive(!document.hidden && ((scene === 'tutorial' && introStage === 'trumpet') || (scene === 'play' && !songEnded && humanInstrument('trumpet'))));
  if (scene !== 'play' && scene !== 'tutorial') return;
  syncBassRect();
  HandView.start(); // 영상은 숨긴 <video>에서 받아 카메라 칸 캔버스에 직접 그림
  if (cameraStatus) {
    cameraStatus.textContent = Trumpet.playing && Trumpet.cur
      ? `연주 중 · ${Trumpet.cur.note}`
      : Hand.status || (demoMode ? '데모 연주 중' : '두 손을 보여주세요');
  }
  const notes = BassPad.notesFor(currentChordObj);
  for (let k = 0; k < bassLines.length; k++) {
    const { line, label } = bassLines[k];
    label.textContent = `${Tone.Frequency(notes[k], 'midi').toNote()} · ${BASS_DEGREE[k]}`;
    line.classList.toggle('is-hovered', BassPad.hover === k);
    line.classList.toggle('is-plucked', performance.now() - BassPad.hit[k] < 360);
  }
  bassStatus.textContent = `현재 코드 ${currentChord} → ${nextChord}`;
  updateBassWheelUi();
}

async function startShow() {
  if (scene !== 'opening') return;
  scene = 'loading';
  statusMsg = '악기 소리 불러오는 중…';
  startStatus.textContent = statusMsg;
  startButton.disabled = true;
  for (const b of Object.values(songButtons)) b.disabled = true;
  startTrumpetInput(); // 카메라는 기다리지 않고 바로 켜기 시작 (아래 샘플 불러오기와 동시에)
  await Tone.start();
  const audio = showAudio || (showAudio=setupAudio());
  backingOutput = audio.bandOut;
  // Tutorial audio is instrument-only. Backing and song timelines wait for album selection.
  Band.accompanimentEnabled = false;
  backingOutput.gain.value = 0;
  const bpm = Math.round(Tone.Transport.bpm.value);
  bpmSlider.value(bpm);
  bpmLabel.html(bpm);
  Trumpet.onNote = (_note, time, _level, legato) => {
    updateInstrumentUi();
    if (introStage === 'trumpet') checkTrumpetLesson();
    // 새로 불기 시작할 때만 강세 동작 (부는 중에 음만 바뀌면 연주 동작 계속)
    if (!legato) Tone.Draw.schedule(() => Characters.accent('trumpet'), time);
  };
  Trumpet.onEnd = () => { updateInstrumentUi(); checkTrumpetLesson(); };
  BassPad.onPluck = (midi, time, velocity, string) => {
    const onStage = scene === 'play';
    if (introStage === 'bass') markTutorialHit('bass');
    Tone.Draw.schedule(() => {
      bassStatus.textContent = `베이스 ${Tone.Frequency(midi, 'midi').toNote()}`;
      Characters.accent('bass');
      if (onStage && !songEnded) BassSky.pluck(string, velocity, performance.now());
    }, time);
  };
  if(!showSamples){BassPad.load(audio.bus);showSamples=Promise.all([Piano.load(audio.pianoOut),Trumpet.load(audio.pianoOut)]);}
  const samples=showSamples;
  // 샘플을 다 받을 때까지 기다리지 않고 튜토리얼을 바로 보여 줌 (받는 동안은 소리만 늦게 나옴)
  scene = 'tutorial';
  showPlayerPicker();
  CityStage.prepareDayArtwork();
  Characters.preloadMotion();
  startTrumpetInput();
  syncBassRect();
  const [pianoSource, trumpetSource] = await samples;
  const missing = [
    pianoSource === 'synth' && '피아노',
    trumpetSource === 'synth' && '트럼펫',
  ].filter(Boolean);
  if (missing.length) {
    sourceNote = `${missing.join('·')} 샘플을 불러오지 못해 기본 신시 소리로 연주합니다.`;
  }
  if (demoMode) Hand.status = '데모: 트럼펫·베이스 자동 연주';

  // Load instruments only. Do not start the band or transport before an album is picked.
  if (sourceNote) {
    const notice = document.createElement('p');
    notice.className = 'source-note';
    notice.textContent = sourceNote;
    document.getElementById('play-ui').append(notice);
  }
  syncBassRect();
  updateInstrumentUi();
}

function markTutorialHit(id) {
  if (introStage !== id || tutorialHits[id] >= TUTORIAL_GOALS[id]) return;
  tutorialHits[id]++;
  const count = introEl.querySelector('.tutorial-count');
  const next = introEl.querySelector('.tutorial-next');
  count.textContent = `${lessonFeedback(id)}`;
  // 친 횟수를 카드 가운데에 크게 띄웠다가 사라지게
  const burst = document.createElement('span');
  burst.className = 'tutorial-burst';
  burst.textContent = tutorialHits[id] >= TUTORIAL_GOALS[id] ? 'OK!' : '♪';
  introEl.querySelector('.tutorial-card').append(burst);
  setTimeout(() => burst.remove(), 800); // 애니메이션 줄이기 설정이어도 0.8초는 보이게
  introEl.classList.remove('is-hit');
  void introEl.offsetWidth;
  introEl.classList.add('is-hit');
  if (tutorialHits[id] >= TUTORIAL_GOALS[id]) {
    introEl.classList.add('is-ready');
    next.disabled = false;
  }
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
      if (!trumpetInputAllowed) {
        Trumpet.update(false, distance, 0);
        setTimeout(phrase, 1000);
        return;
      }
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
  if ((scene !== 'play' && scene !== 'tutorial') || held.has(code) || songEnded) return;
  if (scene === 'tutorial' && introStage !== 'piano') return;
  const chordKey = chordByCode[code];
  const melodyKey = melodyByCode[code];
  if (!chordKey && !melodyKey) return;
  const time = Band.noteTime();
  const chord = Band.chordAtTime(time);
  const notes = chordKey ? chord.voicings[chordKey.register] : [melodyKey.note];
  const velocity = (strong ? 0.95 : 0.5) + (melodyKey ? 0.05 : 0);
  Piano.attack(notes, velocity, time);
  if (introStage === 'piano') markTutorialHit('piano');
  Band.registerPress(time);
  // 피아노 캐릭터가 아무 건물로 뛰어가고, 도착하는 순간 그 건물 창문에 불이 켜짐 (키를 떼면 서서히 꺼짐)
  const building = Characters.pickBuilding('piano');
  const lights = CityStage.lightBuilding(building, time + CHARACTER_HOP_S);
  held.set(code, { notes, time, lights });
  Tone.Draw.schedule(() => {
    Characters.hopTo('piano', building);
    Characters.accent('piano');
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

// e.code is independent of Hangul/English input mode.
window.addEventListener('keydown', (event) => {
  if(event.target?.matches('input,select,textarea'))return;
  if (scene === 'opening' && (event.code === 'Enter' || event.code === 'Space')) {
    event.preventDefault();
    startShow();
    return;
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  // 인원/악기 고르기 화면: 숫자 1·2·3
  if (scene === 'tutorial' && (introStage === 'players' || introStage === 'players-pick')) {
    const pick = { Digit1: 1, Digit2: 2, Digit3: 3, Numpad1: 1, Numpad2: 2, Numpad3: 3 }[event.code];
    if (pick) { event.preventDefault(); introEl.querySelector(`[data-pick="${pick}"]`)?.click(); }
    else if (event.code === 'Backspace' && introStage === 'players-pick') { event.preventDefault(); showPlayerPicker(); }
    return;
  }
  if (scene === 'tutorial' && (event.code === 'Enter' || event.code === 'Space')) {
    event.preventDefault();
    if (introStage === 'title') startShow();
    return;
  }
  if (scene !== 'play' && scene !== 'tutorial') return;
  // Esc: 메인 화면으로. 단 전체화면 중이거나 방금 전체화면을 나간 Esc는 무시 (전체화면 끄기용)
  const escForFullscreen = document.fullscreenElement || performance.now() - ViewMode.fullscreenChangedAt < 600;
  if (scene === 'play' && ((event.code === 'Escape' && !escForFullscreen) || (songEnded && event.code === 'Enter'))) {
    event.preventDefault();
    goHome(); // 메인 화면으로
    return;
  }
  if (event.code === 'Space') {
    event.preventDefault();
    return;
  }
  if (!chordByCode[event.code] && !melodyByCode[event.code]) return;
  event.preventDefault();
  if (!event.repeat) press(event.code, event.shiftKey);
});
window.addEventListener('keyup', (event) => release(event.code));
window.addEventListener('blur', () => [...held.keys()].forEach(release));

window.addEventListener('pointermove', (event) => {
  if ((scene !== 'play' && !(scene === 'tutorial' && introStage === 'bass')) || Characters.dragging) return;
  syncBassRect();
  const events = event.getCoalescedEvents ? event.getCoalescedEvents() : [];
  for (const point of events.length ? events : [event]) {
    BassPad.move(point.clientX, point.clientY, point.timeStamp);
  }
});

// 무대(그림)를 클릭해도 시작. 곡 선택 버튼을 누를 때는 시작하지 않음
function mousePressed(event) {
  if (scene === 'opening' && event && event.target && event.target.tagName === 'CANVAS') startShow();
}

let trumpetLessonStep = 0;
let trumpetLessonDistance = 0;
function checkTrumpetLesson() {
  if (scene !== 'tutorial' || introStage !== 'trumpet') return;
  if (trumpetLessonStep === 0 && Trumpet.playing) {
    trumpetLessonDistance = Hand.dist;
    trumpetLessonStep = 1;
  } else if (trumpetLessonStep === 1 && Trumpet.playing && Math.abs(Hand.dist - trumpetLessonDistance) > 0.65) {
    trumpetLessonStep = 2;
  } else if (trumpetLessonStep === 2 && !Trumpet.playing && Hand.two && Hand.level <= LEVEL_OFF) {
    trumpetLessonStep = 3;
    tutorialHits.trumpet = 2;
    markTutorialHit('trumpet');
  }
  const label = introEl.querySelector('.tutorial-count');
  if (label) label.textContent = ['두 주먹으로 소리를 내보세요', '주먹 사이 거리를 바꿔보세요', '손을 펴서 멈춰보세요', '잘했어요! 다음으로 넘어가요'][trumpetLessonStep];
  /*[
    '1 / 3 · 두 손을 주먹 쥐어 소리를 내세요',
    '2 / 3 · 주먹을 유지하고 손 사이 거리를 바꿔보세요',
    '3 / 3 · 손을 펴서 소리를 멈춰보세요',
    '완료! 거리로 음 높이, 주먹으로 재생을 조절해요'
  ][trumpetLessonStep]; */
}

function lessonFeedback(id) {
  const goal=TUTORIAL_GOALS[id], hits=tutorialHits[id];
  if(hits>=goal)return '잘했어요! 다음으로 넘어가요';
  if(id==='trumpet')return '두 주먹으로 소리를 내보세요';
  return (id==='piano'?'네 번 눌러보세요':'줄을 네 번 튕겨보세요')+'  '+ '●'.repeat(hits)+'○'.repeat(goal-hits);
}
