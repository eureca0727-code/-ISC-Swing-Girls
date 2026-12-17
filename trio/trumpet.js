// 트럼펫: 웹캠으로 두 손을 인식해서 연주 (ml5.js handPose)
//   자세: 한 주먹은 입에 대고(마우스피스), 다른 손을 앞으로 뻗었다 당겼다 함
//   두 주먹 사이 거리 = 음 높이 (붙이면 가장 낮게, 벌릴수록 높게 · C 펜타토닉 10음)
//   손을 쥐면 소리 = 입에 댄 주먹은 쥔 채로, 앞으로 뻗은 손을 쥐면 불고 펴면 멈춤
//                    (두 손 중 덜 쥔 손 기준 → 두 손이 다 쥐어져야 소리. 꽉 쥘수록 크게)
//   두 손이 다 보여야 소리가 남
//   음이 바뀌는 순간은 박자 보정 적용

const TRUMPET_SCALE = ["D4", "E4", "G4", "A4", "C5", "D5", "E5", "G5", "A5", "C6"];
// 거리는 "손바닥 길이(손목 ~ 가운뎃손가락 뿌리) 몇 개만큼 떨어져 있나"로 잼
// → 카메라에서 가까이 서든 멀리 서든 같은 감각
// 연주자는 보통 카메라를 대각선으로 보고 서서, 팔을 뻗어도 화면에서는 거리가 짧아 보임
// → 조금만 움직여도 음이 바뀌도록 범위를 좁게 잡음 (한 음 ≈ 손바닥 길이 0.3개)
const DIST_NEAR = 2.0;  // 이보다 가까우면 가장 낮은 음 (두 주먹을 붙이면 약 1~1.5)
const DIST_FAR = 5.0;   // 이보다 멀면 가장 높은 음 (A5·C6 칸을 더한 만큼 늘림 → 기존 음 위치는 그대로)
const LEVEL_ON = 0.2;   // 이만큼 쥐면 소리 시작
const LEVEL_OFF = 0.1;  // 이보다 펴면 소리 멈춤

// 손 관절 21개(노드)를 잇는 뼈대(마디). 0 = 손목, 4·8·12·16·20 = 손가락 끝
const HAND_LINKS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];
const PALM_IDS = [0, 5, 9, 13, 17];   // 주먹(손바닥) 중심을 구할 때 쓰는 점 (손목 + 손가락 뿌리)
const FINGER_TIPS = [8, 12, 16, 20];  // 엄지 빼고 네 손가락 끝

// ---------- 손 인식 ----------
// 방식 두 가지 (모델 파일은 모두 assets/models 안에 있어 인터넷 없이도 됨)
//   "mp-full" / "mp-lite" = MediaPipe 방식 (기본). 한 번 찾은 손은 따라가기만 해서 3~4배 빠름
//   "full" / "lite"       = 예전 방식(tfjs). MediaPipe가 안 켜지는 컴퓨터에서만 씀
//   기본은 mp-full. 손 인식이 초당 HAND_MIN_FPS번이 안 되면(느린 컴퓨터) mp-lite로 바꾸고 기억함
//   주소 뒤에 ?lite / ?full 을 붙이면 그 모델로 고정, ?tfjs 를 붙이면 예전 방식
const HAND_MODEL_KEY = "swing-hand-model-worker-3";
const HAND_MIN_FPS = 12;
const HAND_LIGHTER = { "mp-full": "mp-lite", full: "lite" }; // 느리면 바꿀 모델
const HAND_FALLBACK = "lite";                                // MediaPipe가 안 켜질 때 쓸 모델

const Hand = {
  el: null,        // <video>
  model: null,
  status: "",
  error: "",
  hands: [],       // 보이는 손 (화면 왼쪽 손부터). 각 { kp, palm, openness, level }
  two: false,      // 두 손이 다 보이나
  dist: 0,         // 두 주먹 사이 거리 (손바닥 길이 몇 개만큼인지)
  level: 0,        // 덜 쥔 손의 쥔 정도 (0 = 폄, 1 = 꽉 쥠) = 소리 크기
  lost: 0,
  lastTwoAt: -Infinity,
  onUpdate: null,
  generation: 0,
  modelPromise: null, // 지금 쓰는 손 인식 모델 (한 번만 불러와서 계속 씀, 카메라를 껐다 켜도 다시 안 받음)
  modelPromises: {},  // 모델 종류별
  modelType: null,    // "mp-full" | "mp-lite" | "full" | "lite"
  frames: 0,          // 손 인식 결과가 온 횟수 (속도 재기용)
  results: 0,         // 손 인식 결과 총 횟수 (속도 표시용, 0으로 되돌리지 않음)
  fps: 0,

  chooseModelType() {
    const q = new URLSearchParams(location.search);
    if (q.has("tfjs")) return q.has("lite") ? "lite" : "full";
    if (q.has("lite")) return "mp-lite";
    if (q.has("full")) return "mp-full";
    try {
      const saved = localStorage.getItem(HAND_MODEL_KEY);
      if (["mp-full", "mp-lite", "full", "lite"].includes(saved)) return saved;
    } catch (err) { /* 저장소 못 쓰면 기본값 */ }
    return "mp-lite";
  },

  // 손 인식 모델 미리 불러오기: 카메라 권한 없이도 됨 → 페이지를 열자마자 시작해 두면 START 후 기다림이 짧아짐
  async preloadModel(type) {
    if (!this.modelType) this.modelType = this.chooseModelType();
    type = type || this.modelType;
    if (type.startsWith('mp-') && !this.workerUnavailable) {
      if (!this.workerModelPromises) this.workerModelPromises = {};
      if (!this.workerModelPromises[type]) this.workerModelPromises[type] = HandWorker.create(type === 'mp-full');
      try { return await this.workerModelPromises[type]; }
      catch { this.workerUnavailable = true; } // Older browsers retain the existing detector.
    }
    if (typeof ml5 === "undefined") {
      if (!this.libraryPromise) this.libraryPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'lib/ml5.min.js';
        script.onload = resolve;
        script.onerror = () => { this.libraryPromise = null; script.remove(); reject(new Error('손 인식 라이브러리 로딩 실패')); };
        document.head.append(script);
      });
      await this.libraryPromise;
    }
    if (!this.modelType) this.modelType = this.chooseModelType();
    type = type || this.modelType;
    if (!this.modelPromises[type]) {
      // (예전 방식) WebGPU(기본값)는 윈도우에서 오래 켜 두면 그래픽이 깨지는 일이 있어 검증된 WebGL로 고정
      if (!this.backendSet && typeof ml5.setBackend === "function") {
        this.backendSet = true;
        try { ml5.setBackend("webgl"); } catch (err) { console.warn("WebGL 설정 실패:", err); }
      }
      let options;
      if (type.startsWith("mp-")) {
        options = { maxHands: 2, runtime: "mediapipe", modelType: type.slice(3), solutionPath: new URL("assets/models/mediapipe-hands", location.href).href };
      } else {
        const dir = type === "lite" ? "handpose-lite" : "handpose";
        const local = (part) => new URL(`assets/models/${dir}/${part}/model.json`, location.href).href;
        options = { maxHands: 2, modelType: type, detectorModelUrl: local("detector"), landmarkModelUrl: local("landmark") };
      }
      this.modelPromises[type] = new Promise((resolve, reject) => {
        const model = ml5.handPose(options, (_result, error) => (error ? reject(error) : resolve(model)));
      });
      this.modelPromises[type].catch((err) => console.warn(`손 인식 모델(${type}) 불러오기 실패:`, err));
    }
    if (type === this.modelType) this.modelPromise = this.modelPromises[type];
    return this.modelPromises[type];
  },

  // 손 인식 속도를 계속 잼 (연습 화면에서는 빨라도 게임 화면에서 느려질 수 있어서 4초마다)
  //   첫 결과가 나오기까지(준비 시간)는 빼고, 결과가 3번 온 뒤부터 잼
  //   처음 잴 때는 한 번만 느려도, 그 뒤에는 두 번 연속 느리면 가벼운 모델로 바꿈
  //   20초가 지나도 결과가 3번이 안 오면: MediaPipe는 이 컴퓨터에서 안 되는 것으로 보고 예전 방식으로
  watchSpeed(generation) {
    const fixed = new URLSearchParams(location.search).has("full");
    const type = this.modelType;
    this.frames = 0;
    let startedAt = performance.now();
    let first = true, slow = 0;
    const waitWarm = () => {
      if (generation !== this.generation || !this.el || this.modelType !== type) return;
      if (!this.detecting) { startedAt = performance.now(); this.frames = 0; setTimeout(waitWarm, 250); return; }
      if (this.frames >= 3) return measure();
      if (performance.now() - startedAt > 20000) {
        if (type.startsWith("mp-")) return this.switchModel(generation, HAND_FALLBACK, "MediaPipe 결과 없음", false);
        if (HAND_LIGHTER[type] && !fixed) return this.switchModel(generation, HAND_LIGHTER[type], "결과 없음", true);
        return;
      }
      setTimeout(waitWarm, 250);
    };
    const measure = () => {
      this.frames = 0;
      const t0 = performance.now();
      setTimeout(() => {
        if (generation !== this.generation || !this.el || this.modelType !== type) return;
        if (!this.detecting) { first = true; slow = 0; measure(); return; }
        this.fps = this.frames / ((performance.now() - t0) / 1000);
        slow = this.fps < HAND_MIN_FPS ? slow + 1 : 0;
        if (HAND_LIGHTER[type] && !fixed && slow >= (first ? 1 : 2)) {
          return this.switchModel(generation, HAND_LIGHTER[type], `${this.fps.toFixed(1)}fps`, true);
        }
        first = false;
        measure();
      }, 4000);
    };
    waitWarm();
  },

  async switchModel(generation, type, reason, remember) {
    this.detecting = false;
    clearTimeout(this.detectTimer);
    console.info(`손 인식 ${this.modelType} (${reason}) → ${type}`);
    if (this.model?.worker) {
      this.model.dispose();
      delete this.workerModelPromises[this.modelType];
    }
    this.modelType = type;
    if (remember) try { localStorage.setItem(HAND_MODEL_KEY, type); } catch (err) { /* 이번 화면에서만 */ }
    try { this.model.detectStop(); } catch (err) { /* 이미 멈춤 */ }
    this.status = "가벼운 손 인식으로 바꾸는 중…";
    let model;
    try { model = await this.preloadModel(type); } catch (err) { this.status = "손 인식을 켜지 못했어요 (새로고침 해 주세요)"; return; }
    if (generation !== this.generation || !this.el) return;
    this.model = model;
    this.status = "카메라에 두 주먹을 보여주세요";
    this.detecting = false;
    this.setDetectionActive(this.detectionWanted);
    this.watchSpeed(generation);
  },

  async start(onUpdate) {
    if (this.el) return;
    const generation = ++this.generation;
    this.onUpdate = onUpdate;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.status = "이 브라우저에서는 카메라를 쓸 수 없어요";
      return;
    }
    this.error = "";
    this.status = "카메라 켜는 중…";
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, frameRate: { ideal: 30, max: 30 }, facingMode: "user" },
        audio: false,
      });
      if (generation !== this.generation) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const el = document.createElement("video");
      el.muted = true;
      el.playsInline = true;
      el.srcObject = stream;
      el.style.cssText = "position:fixed;left:-9999px;top:0;";
      document.body.appendChild(el);
      await el.play();
      if (generation !== this.generation) {
        stream.getTracks().forEach((track) => track.stop());
        el.remove();
        return;
      }
      // 손 인식 라이브러리는 video의 width/height 속성을 읽음
      el.width = el.videoWidth;
      el.height = el.videoHeight;
      this.el = el;
    } catch (err) {
      console.warn("카메라 오류:", err);
      this.error = String(err && err.name);
      this.status =
        err && err.name === "NotReadableError"
          ? "카메라를 다른 프로그램이 쓰고 있어요 (Zoom 등 종료)"
          : err && err.name === "NotFoundError"
            ? "카메라를 찾을 수 없어요"
            : "카메라를 켤 수 없어요 (주소창 옆 카메라 권한 확인)";
      return;
    }
    this.status = "손 인식 모델 불러오는 중…";
    let model;
    try {
      model = await this.preloadModel();
    } catch (err) {
      if (!this.modelType?.startsWith("mp-")) { this.status = "손 인식 모델을 불러오지 못했어요 (새로고침 해 주세요)"; return; }
      this.modelType = HAND_FALLBACK; // MediaPipe가 안 되는 컴퓨터 → 예전 방식
      try { model = await this.preloadModel(HAND_FALLBACK); } catch (err2) { this.status = "손 인식 모델을 불러오지 못했어요 (새로고침 해 주세요)"; return; }
    }
    if (generation !== this.generation || !this.el) return;
    this.model = model;
    this.status = "카메라에 두 주먹을 보여주세요";
    this.detecting = false;
    this.setDetectionActive(this.detectionWanted);
    this.watchSpeed(generation);
  },

  setDetectionActive(active) {
    this.detectionWanted = Boolean(active);
    if (!this.model || !this.el || this.detecting === this.detectionWanted) return;
    this.detecting = this.detectionWanted;
    this.detectionEpoch = (this.detectionEpoch || 0) + 1;
    if (!this.detecting) {
      clearTimeout(this.detectTimer);
      this.model.detectStop();
      this.hands = []; this.two = false; this.level = 0;
      return;
    }
    this.runDetection();
  },

  async runDetection() {
    clearTimeout(this.detectTimer);
    if (!this.detecting || this.detectInFlight || !this.model || !this.el) return;
    this.detectInFlight = true;
    const generation=this.generation, epoch=this.detectionEpoch, model=this.model;
    const started=performance.now();
    try {
      const results=await model.detect(this.el);
      if (generation===this.generation && epoch===this.detectionEpoch && this.detecting) this.onResults(results);
    } catch(error) {
      if(generation===this.generation && this.detecting) {
        if(model.worker) { this.workerUnavailable=true; this.switchModel(generation,'lite','worker unavailable',false); }
        else this.status='손 인식 재연결이 필요해요';
      }
    } finally {
      this.detectInFlight=false;
      // At most 15 results/sec, with an actual UI break even on slow fallback detectors.
      if(this.detecting) this.detectTimer=setTimeout(()=>this.runDetection(),Math.max(24,1000/15-(performance.now()-started)));
    }
  },

  stop() {
    this.detecting = false;
    clearTimeout(this.detectTimer);
    this.generation++;
    this.onUpdate = null;
    if (this.model && typeof this.model.detectStop === "function") {
      try { this.model.detectStop(); } catch (err) { console.warn("손 인식 중지 오류:", err); }
    }
    this.model = null; // 모델 자체(modelPromise)는 남겨 두고 다음에 다시 씀
    if (this.el) {
      const stream = this.el.srcObject;
      if (stream) stream.getTracks().forEach((track) => track.stop());
      this.el.pause();
      this.el.remove();
      this.el = null;
    }
    this.hands = [];
    this.two = false;
    this.dist = 0;
    this.level = 0;
    this.lost = 0;
  },

  onResults(results) {
    this.frames++;
    this.results++;
    if (!this.el) return;
    const now=performance.now();
    // A brief tracking dropout should not interrupt a sustained note.
    const found = (results || []).filter((h) => (h.confidence ?? 1) >= 0.4 && h.keypoints?.length >= 21);
    if (!found.length) {
      // 몇 프레임 연속으로 손이 안 보이면 손을 뗀 것으로 봄
      if (now - this.lastTwoAt > 180 && this.hands.length) {
        this.status = "손이 보이지 않아요 · 밝은 곳에서 두 손을 가슴 앞에 보여주세요";
        this.hands = [];
        this.two = false;
        if (this.onUpdate) this.onUpdate(this);
      }
      return;
    }
    this.lost = 0;
    const vw = this.el.videoWidth;
    const vh = this.el.videoHeight;
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

    const next = found.map((h) => {
      const px = h.keypoints.map((p) => ({ x: vw - p.x, y: p.y })); // 거울 모드
      const c = { x: 0, y: 0 };
      for (const i of PALM_IDS) {
        c.x += px[i].x / PALM_IDS.length;
        c.y += px[i].y / PALM_IDS.length;
      }
      // 편 정도: 손가락 끝 ~ 손목 거리를 손바닥 길이(손목 ~ 가운뎃손가락 뿌리)로 나눈 값
      // 꽉 쥐면 약 1.0, 활짝 펴면 약 1.9
      const palmLen = Math.max(1, dist(px[0], px[9]));
      const openness = FINGER_TIPS.reduce((s, i) => s + dist(px[i], px[0]), 0) / FINGER_TIPS.length / palmLen;
      return {
        kp: px.map((p) => ({ x: p.x / vw, y: p.y / vh })),
        palm: { x: c.x / vw, y: c.y / vh },
        palmLen,
        openness,
        level: Math.min(1, Math.max(0, (1.6 - openness) / 0.45)), // 쥔 정도: 1.6 이상 펴면 0, 1.15 이하로 쥐면 1
      };
    });
    next.sort((a, b) => a.palm.x - b.palm.x); // 화면 왼쪽 손이 먼저

    // 흔들림 줄이기: 같은 자리 손이면 이전 값과 섞음
    if (next.length === this.hands.length) {
      next.forEach((h, i) => {
        const o = this.hands[i];
        h.palm = { x: o.palm.x * 0.4 + h.palm.x * 0.6, y: o.palm.y * 0.4 + h.palm.y * 0.6 };
        h.level = o.level * 0.4 + h.level * 0.6;
      });
    }
    if (next.length===1 && this.two && now-this.lastTwoAt<180 && next[0].level>LEVEL_OFF) return;
    this.status=next.length>=2 ? '두 손 인식됨 · 주먹을 쥐면 연주' : '한 손만 보여요 · 두 손을 가슴 앞에 벌려주세요';
    this.hands = next;
    this.two = next.length >= 2;
    if (this.two) {
      this.lastTwoAt = now;
      const [a, b] = next;
      // 픽셀 거리 ÷ 두 손의 손바닥 길이 평균
      const px = Math.hypot((a.palm.x - b.palm.x) * vw, (a.palm.y - b.palm.y) * vh);
      const measured = px / ((a.palmLen + b.palmLen) / 2);
      this.dist = this.dist ? this.dist*.3 + measured*.7 : measured;
      // 소리 크기 = 덜 쥔 손 (입에 댄 주먹은 늘 쥐어져 있으니, 뻗은 손을 쥐었다 폈다 하면 됨)
      this.level = Math.min(a.level, b.level);
    }
    if (this.onUpdate) this.onUpdate(this);
  },
};

// ---------- 트럼펫 소리 ----------
const TRUMPET_URLS = {
  F3: "F3.mp3", A3: "A3.mp3", C4: "C4.mp3", "D#4": "Ds4.mp3", F4: "F4.mp3", G4: "G4.mp3",
  "A#4": "As4.mp3", D5: "D5.mp3", F5: "F5.mp3", A5: "A5.mp3", C6: "C6.mp3",
};
const TRUMPET_BASE = "assets/samples/trumpet/"; // 프로젝트 안에 넣어 둔 샘플

// 무료 공개 악기 샘플 (nbrosowsky/tonejs-instruments). 못 불러오면 신시 소리로 대체
// 소리 크기는 볼륨 조절기(gain)로 계속 바꿈 → 부는 도중에도 커지고 작아짐
const Trumpet = {
  inst: null,
  gain: null,
  source: null,     // "samples" | "synth"
  playing: false,
  distance: DIST_NEAR, // Continuous palm-length distance, including changes within one note.
  slot: -1,         // 지금 음 칸 (TRUMPET_SCALE 번호)
  cur: null,        // 지금 울리는 음 { note, time }
  onNote: null,     // 화면용: (note, time, level, legato)
  onEnd: null,      // 화면용: (time)

  load(output) {
    this.gain = new Tone.Gain(0).connect(output);
    return new Promise((resolve) => {
      let done = false;
      const useSynth = () => {
        if (done) return;
        done = true;
        if (this.inst) this.inst.dispose();
        this.inst = new Tone.MonoSynth({
          oscillator: { type: "sawtooth" },
          envelope: { attack: 0.03, decay: 0.2, sustain: 0.8, release: 0.15 },
          filter: { type: "lowpass", Q: 2 },
          filterEnvelope: { attack: 0.04, decay: 0.3, sustain: 0.6, baseFrequency: 500, octaves: 2.5 },
          portamento: 0.03,
        }).connect(this.gain);
        this.inst.volume.value = -21;
        this.source = "synth";
        resolve(this.source);
      };
      this.inst = new Tone.Sampler({
        urls: TRUMPET_URLS,
        baseUrl: TRUMPET_BASE,
        release: 0.25,
        onload: () => {
          if (done) return;
          done = true;
          this.source = "samples";
          resolve(this.source);
        },
        onerror: useSynth,
      }).connect(this.gain);
      this.inst.volume.value = -14; // 시연용으로 줄임 (예전 -5). 피아노와 같은 출력(pianoOut)을 써서, 피아노를 키운 만큼 빼 줌
      setTimeout(useSynth, 10000);
    });
  },

  // 두 주먹 사이 거리 → 음 칸. 칸 경계에서 떨리지 않도록 지금 칸을 조금 넓게 봄
  slotFor(d) {
    const n = TRUMPET_SCALE.length;
    const f = Math.min(n - 0.001, Math.max(0, ((d - DIST_NEAR) / (DIST_FAR - DIST_NEAR)) * n));
    if (this.slot >= 0 && f > this.slot - 0.25 && f < this.slot + 1.25) return this.slot;
    return Math.floor(f);
  },

  // 손 상태가 바뀔 때마다 호출. two = 두 손이 다 보이나, d = 거리, level = 편 정도(0~1)
  update(two, d, level) {
    if (!this.source || Band.ended) return;
    const on = two && Number.isFinite(d) && (this.playing ? level > LEVEL_OFF : level > LEVEL_ON);
    if (on) {
      this.distance = d;
      this.gain.gain.rampTo(0.2 + 0.8 * level, 0.08);
      const slot = this.slotFor(d);
      if (!this.playing) this.blow(slot, level);
      // 앞 음이 아직 안 울렸으면(박자 기다리는 중) 그 음이 울린 뒤에 바꿈
      else if (slot !== this.slot && this.cur.time <= Tone.now()) this.blow(slot, level);
    } else if (this.playing) {
      this.stop();
    }
  },

  blow(slot, level) {
    const t = Band.noteTime();
    const note = TRUMPET_SCALE[slot];
    const legato = this.playing;
    if (this.cur && this.source === "samples") this.inst.triggerRelease(this.cur.note, t + 0.02);
    if (this.source) this.inst.triggerAttack(note, t, 0.65 + 0.35 * level); // 샘플 받는 중이면 소리만 생략
    Band.registerPress(t);
    this.playing = true;
    this.slot = slot;
    this.cur = { note, time: t };
    if (this.onNote) this.onNote(note, t, level, legato);
  },

  stop() {
    const t = Math.max(Tone.now(), this.cur.time + 0.12);
    if (this.source === "samples") this.inst.triggerRelease(this.cur.note, t);
    else if (this.source) this.inst.triggerRelease(t);
    this.playing = false;
    this.slot = -1;
    this.cur = null;
    if (this.onEnd) this.onEnd(t);
  },
};
