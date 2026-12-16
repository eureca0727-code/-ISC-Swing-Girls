// 비밥 곡 "SPACE CHASE" — 질주하는 빅밴드 재즈 (오리지널 곡)
// 애니메이션 오프닝에 나오는 빅밴드 재즈(예: Tank!)의 "느낌"을 살린 곡:
//   혼자 시작하는 베이스 리프 + 봉고, 짧고 날카로운 관악 화음 찌르기,
//   밴드가 "쾅!" 하고 멈추는 스톱 타임, 액센트마다 같이 때리는 드럼, 스네어 롤 엔딩
// 밴드는 멜로디를 연주하지 않음 — 멜로디는 전부 참여자가 만듦
// 리프·찌르기 리듬은 모두 새로 만든 것 (기존 곡을 베끼지 않음)
//
// A 단조 · 168 BPM · 78마디 (약 1분 50초)
//   COUNT   1마디  3 · 2 · 1 · JAM!
//   INTRO   8마디  베이스 리프 + 봉고 + 핑거스냅 → 5마디째 드럼 합류
//   HEAD   16마디  밴드 2마디 몰아치기(리프 + 드럼 액센트) → 쾅! 하고 멈춘 2마디에 참여자가 채움
//   SOLO   32마디  참여자 솔로. 관악은 쉬고 리듬 섹션만 (워킹 베이스) → 마지막 4마디 리프로 고조
//   HEAD   16마디  다시 테마
//   ENDING  5마디  찌르기 → 스네어 롤 → 큰 화음 → 한 박 쉬고 "빱!"
//
// 참여자 쪽 음(피아노 모음, 트럼펫 음계)은 C 펜타토닉 = A 단조 펜타토닉이라 그대로 잘 어울림

const BEBOP_BPM = 168;

const BEBOP_CHORDS = {
  Am7: {
    name: "Am7", root: "A", tones: [0, 3, 7, 10],
    voicings: { low: ["A2", "G3", "C4", "E4"], mid: ["G4", "B4", "C5", "E5"], high: ["C5", "E5", "G5", "B5"] },
  },
  D9sus: {
    name: "D9sus", root: "D", tones: [0, 5, 7, 10],
    voicings: { low: ["D3", "A3", "C4", "G4"], mid: ["G4", "A4", "C5", "E5"], high: ["C5", "E5", "G5", "A5"] },
  },
  Fmaj7: {
    name: "Fmaj7", root: "F", tones: [0, 4, 7, 11],
    voicings: { low: ["F2", "C3", "E3", "A3"], mid: ["E4", "G4", "A4", "C5"], high: ["A4", "C5", "E5", "G5"] },
  },
  E7alt: {
    name: "E7alt", root: "E", tones: [0, 4, 7, 10],
    voicings: { low: ["E2", "D3", "G#3", "C4"], mid: ["G#4", "C5", "D5", "G5"], high: ["D5", "G5", "G#5", "C6"] },
  },
};

// 마디별 { section, chord, pos(구간 안에서 몇 번째 마디) }
function buildBebopForm() {
  const A = "Am7", D = "D9sus", F = "Fmaj7", E = "E7alt";
  const form = [];
  const add = (section, chords) =>
    chords.forEach((c, pos) => form.push({ section, chord: BEBOP_CHORDS[c], pos }));
  const head = [A, A, D, D, A, A, D, D, F, F, E, E, A, A, E, E];
  const solo = [A, A, D, D, A, A, F, E];
  add("COUNT", [A]);
  add("INTRO", [A, A, A, A, A, A, A, A]);
  add("HEAD", head);
  add("SOLO", [...solo, ...solo, ...solo, ...solo]);
  add("HEAD", head);
  add("ENDING", [F, E, A, A, A]);
  return form;
}

// 구간마다 화면에 띄울 안내
const SECTION_HINT = {
  COUNT: "준비…",
  INTRO: "베이스가 달리기 시작! 귀로 박자 잡기",
  HEAD: "밴드가 쾅! 하고 멈추면 → 그 틈을 채우기!",
  SOLO: "솔로 타임! 마음껏 치세요",
  ENDING: "다 같이 마무리!",
};

// ---------- 악보 (8분음표 칸 기준) ----------
// 베이스 리프 (2마디 = 16칸): A1(33)에서 몇 반음 위인지. null = 쉼. 옥타브 점프 + 반음 접근
const RIFF = [0, null, 0, 12, 10, null, 7, 10, 12, 10, null, 7, 10, 12, null, -1];
const RIFF_ACCENT = new Set([0, 3, 8, 13]);

// "외치기" 리듬 (2마디 = 16칸): [칸, 음, 길이(칸), 세게?, 폴?]
// 밴드가 음은 연주하지 않고, 세게(액센트) 표시된 자리만 드럼이 때림
const SHOUT_A = [
  [0, "E5", 1, 1], [2, "E5", 1], [3, "G5", 1], [4, "A5", 1, 1], [5, "G5", 1], [6, "E5", 1], [7, "D5", 1],
  [8, "D#5", 1], [9, "E5", 1], [11, "C5", 1], [12, "A4", 2, 1], [15, "A5", 1, 1, 1],
];
const SHOUT_B = [
  [0, "C6", 1, 1], [1, "A5", 1], [2, "G5", 1], [3, "A5", 1, 1], [5, "E5", 1], [6, "G5", 1], [7, "A5", 1],
  [8, "C6", 2, 1], [10, "B5", 1], [11, "A5", 1], [12, "G5", 1], [13, "E5", 1], [14, "D5", 1], [15, "E5", 1, 1, 1],
];
const SHOUTS = { 0: SHOUT_A, 4: SHOUT_B, 12: SHOUT_A };
const STOP_BARS = new Set([2, 3, 6, 7]); // HEAD 안에서 밴드가 멈추는 마디 (참여자 대답 자리)

// 관악 찌르기 (마디 안 8칸): [칸, 길이(칸), 세기]
const STAB_A = [[0, 2, 1], [3, 1, 0.75], [7, 1, 0.9]];
const STAB_B = [[2, 1, 0.75], [4, 2, 0.95]];
const STAB_RISE = [[0, 1, 0.6], [2, 1, 0.75], [4, 1, 0.9], [6, 1, 1]]; // 점점 세게
const HEAD_STABS = { 8: STAB_A, 9: STAB_B, 10: STAB_A, 11: STAB_RISE, 14: STAB_A, 15: STAB_RISE };

// 봉고: 칸 → [음, 세기]
const BONGO = { 0: ["E4", 0.55], 2: ["A4", 0.8], 3: ["A4", 0.4], 4: ["E4", 0.6], 6: ["A4", 0.85], 7: ["C5", 0.5] };

// ---------- 밴드 ----------
// on.beat(박, 지금 코드, 다음 코드), on.section(구간, 마디, 전체 마디), on.count(글자), on.end()
function makeBebopBand(bandOut, on) {
  const form = buildBebopForm();
  Band.form = form;
  Tone.Transport.bpm.value = BEBOP_BPM;
  Tone.Transport.swing = 0.15; // 날카롭게 몰아붙이는 곡이라 스윙은 아주 살짝만

  const drums = makeDrums(bandOut);
  const walk = makeBass(bandOut);

  // ---- 관악 섹션: 트럼펫 샘플 + 한 옥타브 아래 금관 신시 (뭉쳐서 크고 날카롭게) ----
  // 살짝 찌그러뜨리고(배음 추가) 고음을 올려서 "쨍" 하게
  const brassEQ = new Tone.Filter({ type: "highshelf", frequency: 2000, gain: 8 }).connect(bandOut);
  const brassComp = new Tone.Compressor(-22, 5).connect(brassEQ);
  const brassBite = new Tone.Distortion({ distortion: 0, wet: 0, oversample: "2x" }).connect(brassComp);
  const trumpets = new Tone.Sampler({ urls: TRUMPET_URLS, baseUrl: TRUMPET_BASE, release: 0.06 }).connect(brassBite);
  trumpets.volume.value = -15;
  // 저음 금관: 필터가 확 열렸다 닫히는 "뺙!" 소리
  const lowBrass = new Tone.PolySynth(Tone.MonoSynth, {
    oscillator: { type: "sawtooth" },
    envelope: { attack: 0.006, decay: 0.12, sustain: 0.35, release: 0.05 },
    filter: { type: "lowpass", Q: 2.5 },
    filterEnvelope: { attack: 0.005, decay: 0.14, sustain: 0.25, baseFrequency: 450, octaves: 4 },
  }).connect(brassBite);
  lowBrass.volume.value = -17;

  // ---- 타악기 ----
  const crashFilter = new Tone.Filter(1800, "highpass").connect(bandOut);
  const crash = new Tone.MetalSynth({
    envelope: { attack: 0.001, decay: 2.2, release: 1.2 },
    harmonicity: 5.1, modulationIndex: 40, resonance: 3600, octaves: 1.4, // 낮고 덜 쨍하게
  }).connect(crashFilter);
  crash.volume.value = -23;
  const tom = new Tone.MembraneSynth({ pitchDecay: 0.04, octaves: 3, envelope: { attack: 0.001, decay: 0.35, sustain: 0 } }).connect(bandOut);
  tom.volume.value = -8;
  const bongo = new Tone.MembraneSynth({ pitchDecay: 0.008, octaves: 1.8, envelope: { attack: 0.001, decay: 0.13, sustain: 0 } }).connect(bandOut);
  bongo.volume.value = -10;
  const snapFilter = new Tone.Filter({ type: "bandpass", frequency: 2200, Q: 2 }).connect(bandOut);
  const snap = new Tone.NoiseSynth({ noise: { type: "white" }, envelope: { attack: 0.001, decay: 0.05, sustain: 0 } }).connect(snapFilter);
  snap.volume.value = -8;

  const kitHit = (note, time, vel) => {
    if (drums.kit.loaded) drums.kit.triggerAttack(note, time, vel);
  };
  // 화음 찌르기: 트럼펫 = 중간 보이싱 + 맨 위 음, 금관 신시 = 낮은 보이싱
  const brassChord = (chord, time, dur, vel) => {
    const v = chord.voicings;
    if (trumpets.loaded) trumpets.triggerAttackRelease([...v.mid, v.high[v.high.length - 1]], dur, time, vel);
    lowBrass.triggerAttackRelease(v.low, dur, time, vel * 0.8);
  };

  let crashNext = false;
  let answering = false;
  let ended = false;

  const sequence = new Tone.Sequence((time, step) => {
    // 화면이 잠깐 멈췄다 풀리면 밀린 음이 한꺼번에 나지 않게 건너뜀
    if (ended || time < Tone.immediate()) return;
    const e8 = 60 / Tone.Transport.bpm.value / 2; // 8분음표 길이(초)
    const beatF = Tone.Transport.getTicksAtTime(time) / Tone.Transport.PPQ;
    const bar = Math.floor((beatF + 0.01) / 4);

    // 곡 끝
    if (bar >= form.length) {
      ended = true;
      Tone.Draw.schedule(() => on.end(), time);
      return;
    }
    const { section, chord, pos } = form[bar];
    const beatIdx = bar * 4 + Math.floor(step / 2);
    const stopBar = section === "HEAD" && STOP_BARS.has(pos);

    // 받쳐주기: 참여자가 많이 치면 반주 볼륨을 줄임 (솔로 때 더 많이)
    Band.activity = Math.min(1, Band.countBetween(time - e8 * 4, time + 0.2) / 5);
    const duck = section === "SOLO" ? 0.5 : 0.25;
    bandOut.gain.rampTo(1 - duck * Band.activity, 0.3, time);

    if (step === 0) Tone.Draw.schedule(() => on.section(section, bar, form.length), time);
    if (step % 2 === 0) {
      const next = Band.chordAt(bar * 4 + 4);
      Tone.Draw.schedule(() => on.beat(step / 2, chord, next), time);
    }

    // ---- 카운트: 스틱 딱 딱 딱 딱 + 화면에 3 · 2 · 1 · JAM! ----
    if (section === "COUNT") {
      if (step % 2 === 0) {
        kitHit("F#1", time, step === 6 ? 0.9 : 0.6);
        const word = ["3", "2", "1", "JAM!"][step / 2];
        Tone.Draw.schedule(() => on.count(word), time);
      }
      return;
    }

    // ---- 엔딩 ----
    if (section === "ENDING" && pos >= 2) {
      if (pos === 2 && step === 0) {
        // 큰 화음 + 크래시. 화음은 1마디 반 동안 울림
        brassChord(chord, time, e8 * 11, 1);
        crash.triggerAttackRelease(220, "1n", time, 1);
        kitHit("C1", time, 1);
        kitHit("D1", time, 0.9);
        walk.synth.triggerAttackRelease("A1", e8 * 11, time, 1);
      }
      if (pos === 2) {
        // 화음 아래로 스네어 롤 (16분음표, 점점 작게)
        const v = 0.35 - step * 0.035;
        kitHit("D1", time, v);
        kitHit("D1", time + e8 / 2, v * 0.85);
      }
      if (pos === 4 && step === 6) {
        // 한 박 쉬고 마지막 "빱!" (짧은 화음)
        brassChord(chord, time, e8 * 0.7, 1);
        walk.synth.triggerAttackRelease("A1", e8 * 0.7, time, 1);
        kitHit("C1", time, 1);
        kitHit("D1", time, 1);
        crash.triggerAttackRelease(220, "16n", time, 0.9);
      }
      return;
    }

    // ---- 드럼 ----
    // 8마디 묶음의 마지막 마디 / 인트로 끝 / 엔딩 E7 마디 → 필인 (3·4박)
    const fillBar =
      (section === "INTRO" && pos === 7) ||
      (section === "HEAD" && pos === 15) ||
      (section === "SOLO" && pos % 8 === 7) ||
      (section === "ENDING" && pos === 1);
    // 솔로 중 참여자가 한 소절 치고 멈추면 드럼이 대답 (3박째에 판단해서 3·4박 채움)
    if (section === "SOLO" && step === 4 && !fillBar && Band.shouldFill(time)) answering = true;
    const drumsIn = !(section === "INTRO" && pos < 4);

    if (crashNext && step === 0) {
      crash.triggerAttackRelease(220, "2n", time, 0.9);
      kitHit("C1", time, 0.8);
      crashNext = false;
    }
    if (stopBar) {
      // 스톱 타임: 첫 마디 1박에 쾅! 그 뒤로는 하이햇만 2·4박 (참여자 대답 자리)
      const first = pos === 2 || pos === 6;
      if (first && step === 0) {
        crash.triggerAttackRelease(220, "4n", time, 0.8);
        kitHit("C1", time, 0.9);
        kitHit("D1", time, 0.8);
      }
      if (step === 2 || step === 6) kitHit("F#1", time, 0.45);
      // 둘째 마디 4박 뒤에 "빠-밤" 하고 다시 들어올 신호
      if (!first && step === 6) kitHit("D1", time, 0.5);
      if (!first && step === 7) kitHit("D1", time, 0.85);
    } else if ((fillBar || answering) && step >= 4) {
      if (step === 4) kitHit("D1", time, 0.6);
      if (step === 5) {
        tom.triggerAttackRelease("A2", "16n", time, 0.8);
        tom.triggerAttackRelease("G2", "16n", time + e8 / 2, 0.7);
      }
      if (step === 6) {
        tom.triggerAttackRelease("E2", "16n", time, 0.9);
        tom.triggerAttackRelease("C2", "16n", time + e8 / 2, 0.85);
      }
      if (step === 7) {
        kitHit("D1", time, 1);
        kitHit("C1", time, 0.7);
        crashNext = true;
        answering = false;
      }
    } else if (drumsIn) {
      drums.normal(time, step, false);
      // 킥이 4분음표로 밀어붙임 (작게)
      if (step % 2 === 0 && step !== 0) kitHit("C1", time, 0.18);
      if ((step === 3 || step === 5) && Math.random() < 0.3) kitHit("D1", time, 0.28);
    } else if (step === 2 || step === 6) {
      snap.triggerAttackRelease("32n", time, 0.9); // 인트로 앞 4마디: 핑거스냅 2·4박
    }

    // 봉고: 곡 내내 (인트로 크게, 나머지는 작게, 스톱 타임엔 쉼)
    if (step in BONGO && !stopBar) {
      const [n, v] = BONGO[step];
      const loud = section === "INTRO" ? 1 : 0.45;
      bongo.triggerAttackRelease(n, "16n", time, v * loud * (0.85 + Math.random() * 0.3));
    }

    // ---- 베이스 ---- (모든 모드에서 자동 반주)
    { // Automatic backing continues during manual bass playing.
      const shoutBar = section === "HEAD" && (SHOUTS[pos] || SHOUTS[pos - 1]);
      const riffBar = section === "INTRO" || shoutBar || (section === "SOLO" && pos >= 28);
      if (stopBar) {
        if ((pos === 2 || pos === 6) && step === 0) walk.synth.triggerAttackRelease("D2", e8 * 1.5, time, 1);
      } else if (riffBar) {
        const idx = (pos % 2) * 8 + step;
        const off = RIFF[idx];
        if (off !== null) {
          const vel = RIFF_ACCENT.has(idx) ? 1 : 0.72;
          walk.synth.triggerAttackRelease(Tone.Frequency(33 + off, "midi").toNote(), e8 * 0.8, time, vel);
        }
      } else if (step % 2 === 0) {
        walk(time, beatIdx); // 워킹 베이스
      }
    }

    // ---- 관악 ----
    if (section === "HEAD") {
      // 외치기 마디: 밴드는 멜로디를 연주하지 않음 (멜로디는 참여자 몫)
      // 대신 외치기 리듬의 액센트 자리에서 드럼이 스네어·킥으로 같이 때려 긴장감을 냄
      const start = SHOUTS[pos] ? pos : SHOUTS[pos - 1] ? pos - 1 : null;
      if (start !== null) {
        const idx = (pos - start) * 8 + step;
        for (const [at, , , acc] of SHOUTS[start]) {
          if (at !== idx || !acc) continue;
          kitHit("D1", time, 0.75);
          kitHit("C1", time, 0.55);
        }
      }
      // 스톱 타임 첫 박 "쾅!" + 다시 들어오기 직전 "빠-밤"
      if (stopBar && (pos === 2 || pos === 6) && step === 0) brassChord(chord, time, e8 * 1.5, 1);
      if (stopBar && (pos === 3 || pos === 7) && (step === 6 || step === 7)) {
        brassChord(chord, time, e8 * 0.7, step === 7 ? 1 : 0.8);
      }
      // 브리지 찌르기 (짧은 화음)
      for (const [at, len, vel] of HEAD_STABS[pos] || []) {
        if (at !== step) continue;
        brassChord(chord, time, e8 * len * 0.5, vel);
        if (vel >= 0.85) kitHit("D1", time, 0.65 * vel);
      }
    }
    if (section === "INTRO" && pos === 7 && (step === 5 || step === 7)) {
      brassChord(chord, time, e8 * 0.8, step === 7 ? 1 : 0.8); // 헤드 들어가기 직전 "빠-밤!"
    }
    if (section === "ENDING") {
      const pat = pos === 0 ? STAB_A : STAB_RISE;
      for (const [at, len, vel] of pat) {
        if (at === step) brassChord(chord, time, e8 * len * 0.5, vel);
      }
      // E7 마디 뒤쪽은 스네어 롤로 몰아감
      if (pos === 1 && step >= 4) kitHit("D1", time + e8 / 2, 0.3 + step * 0.06);
    }
    // 솔로 구간엔 관악이 없음 → 참여자 소리가 묻히지 않게 (리듬 섹션만 받쳐줌)
  }, [0, 1, 2, 3, 4, 5, 6, 7], "8n");
  return ownBandResources(sequence, [drums, walk, trumpets, lowBrass,
    brassBite, brassComp, brassEQ, crash, crashFilter, tom, bongo, snap, snapFilter]);
}
