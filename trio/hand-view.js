// 트럼펫 카메라 칸: 웹캠 영상 위에 손 트래킹(마디 = 뼈대, 노드 = 관절)을 그림
//   - 영상은 거울처럼 뒤집고 흑백 + 밤 무대 색으로 물들임
//   - 두 주먹 사이 선: 부는 중이면 빨갛고, 손을 꽉 쥘수록 굵어짐. 가운데에 지금 음
//   - 주먹 원: 바깥 고리 = 꽉 쥔 크기, 안쪽 빨간 원 = 지금 쥔 정도(소리 크기)
//   - 아래 눈금자: 두 주먹 사이 거리 → 어떤 음인지, ▼ = 지금 거리
// p5 무대 캔버스와 따로, 이 칸 전용 캔버스에 그림

const HAND_VIEW_COL = {
  ink: '#f1e9d9',
  red: '#e8604c',
  yellow: '#f2cf3a',
  black: '#101a27',
  tint: 'rgba(36, 70, 150, 0.45)',
};

const HandView = {
  canvas: null,
  ctx: null,
  running: false,

  init(container) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'hand-view';
    container.append(this.canvas);
    this.ctx = this.canvas.getContext('2d');
  },

  start() {
    if (this.running) return;
    this.running = true;
    let last = 0;
    const loop = (now) => {
      if (!document.hidden && scene === 'tutorial' && introStage === 'trumpet' && now - last >= 50) { // 초당 30번만 (카메라 30fps)
        last = now;
        this.draw();
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  },

  // 화면 크기에 맞춰 캔버스 해상도 조정 (선명하게)
  fit() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width * dpr));
    const h = Math.max(1, Math.round(r.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    return { w: r.width, h: r.height, dpr };
  },

  draw() {
    const { w, h, dpr } = this.fit();
    if (w < 2) return;
    const ctx = this.ctx;
    const C = HAND_VIEW_COL;
    const S = w / 320; // 글자·선 굵기 기준 (폭 320px일 때 1)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // 영상
    ctx.fillStyle = C.black;
    ctx.fillRect(0, 0, w, h);
    if (Hand.el && Hand.el.readyState >= 2) {
      ctx.save();
      ctx.translate(w, 0);
      ctx.scale(-1, 1); // 거울처럼
      ctx.drawImage(Hand.el, 0, 0, w, h);
      ctx.globalCompositeOperation = 'saturation'; // 흑백으로 (필터보다 훨씬 가벼움)
      ctx.fillStyle = '#888';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
      ctx.restore();
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = C.tint;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // 아래 눈금자: 두 주먹 사이 거리 → 음 (왼쪽 = 가까움 = 낮은 음)
    const n = TRUMPET_SCALE.length;
    const rx0 = 8 * S;
    const rx1 = w - 8 * S;
    const barH = 26 * S;
    const ry = h - barH;
    const slotX = (k) => rx0 + ((rx1 - rx0) * k) / n;
    ctx.fillStyle = 'rgba(8, 14, 25, 0.7)';
    ctx.fillRect(0, ry, w, barH);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let k = 0; k < n; k++) {
      const on = Trumpet.playing && Trumpet.slot === k;
      if (on) {
        ctx.fillStyle = C.red;
        ctx.fillRect(slotX(k) + 1, ry, slotX(k + 1) - slotX(k) - 2, barH);
      }
      ctx.fillStyle = on ? '#fff' : 'rgba(241, 233, 217, 0.65)';
      ctx.font = `${on ? 'bold ' : ''}${Math.round(10 * S)}px system-ui, sans-serif`;
      ctx.fillText(TRUMPET_SCALE[k], (slotX(k) + slotX(k + 1)) / 2, ry + barH / 2 + 1);
    }
    if (Hand.two) {
      const t = Math.min(1, Math.max(0, (Hand.dist - DIST_NEAR) / (DIST_FAR - DIST_NEAR)));
      const dx = rx0 + (rx1 - rx0) * t;
      ctx.fillStyle = C.yellow;
      ctx.beginPath();
      ctx.moveTo(dx - 5 * S, ry - 1);
      ctx.lineTo(dx + 5 * S, ry - 1);
      ctx.lineTo(dx, ry + 7 * S);
      ctx.closePath();
      ctx.fill();
    }

    const P = (pt) => ({ x: pt.x * w, y: pt.y * h });

    // 두 주먹 사이 선 + 지금 음
    if (Hand.two && Hand.hands.length >= 2) {
      const A = P(Hand.hands[0].palm);
      const B = P(Hand.hands[1].palm);
      ctx.strokeStyle = Trumpet.playing ? C.red : 'rgba(241, 233, 217, 0.7)';
      ctx.lineWidth = (Trumpet.playing ? 3 + 9 * Hand.level : 1.5) * S;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(A.x, A.y);
      ctx.lineTo(B.x, B.y);
      ctx.stroke();
      if (Trumpet.playing && Trumpet.cur) {
        const mx = (A.x + B.x) / 2;
        const my = (A.y + B.y) / 2;
        ctx.fillStyle = C.black;
        ctx.fillRect(mx - 20 * S, my - 11 * S, 40 * S, 22 * S);
        ctx.fillStyle = '#fff';
        ctx.font = `bold ${Math.round(12 * S)}px system-ui, sans-serif`;
        ctx.fillText(Trumpet.cur.note, mx, my + 1);
      }
    }

    // 주먹 원
    for (const hand of Hand.hands) {
      const c = P(hand.palm);
      const r = 23 * S;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2 * S;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
      ctx.stroke();
      if (hand.level > 0.01) {
        ctx.fillStyle = 'rgba(232, 96, 76, 0.75)';
        ctx.beginPath();
        ctx.arc(c.x, c.y, r * hand.level, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 손: 마디(뼈대) → 노드(관절). 맨 위에 그려서 항상 보이게
    for (const hand of Hand.hands) {
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2.2 * S;
      ctx.beginPath();
      for (const [a, b] of HAND_LINKS) {
        const A = P(hand.kp[a]);
        const B = P(hand.kp[b]);
        ctx.moveTo(A.x, A.y);
        ctx.lineTo(B.x, B.y);
      }
      ctx.stroke();
      ctx.lineWidth = 1.5 * S;
      for (let i = 0; i < 21; i++) {
        const A = P(hand.kp[i]);
        const tip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
        ctx.fillStyle = tip ? C.yellow : C.black;
        ctx.beginPath();
        ctx.arc(A.x, A.y, (tip ? 4.5 : 3) * S, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // 상태 글자
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#fff';
    if (!Hand.hands.length) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${Math.round(12 * S)}px system-ui, sans-serif`;
      ctx.fillText(Hand.status || '카메라 준비 중…', w / 2, (h - barH) / 2);
    } else {
      ctx.font = `bold ${Math.round(11 * S)}px system-ui, sans-serif`;
      const msg = !Hand.two
        ? '두 손을 모두 보여주세요'
        : `${Trumpet.playing ? `부는 중 · 크기 ${Math.round(Hand.level * 100)}%` : '뻗은 손을 쥐면 소리가 나요'}   거리 ${Hand.dist.toFixed(1)}`;
      ctx.fillText(msg, 8 * S, 6 * S);
    }
  },
};
