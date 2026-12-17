// 무대 오른쪽 탑 건물 전광판(기차 칸 + 마이크 칸)에 트럼펫 카메라를 띄움
//   위 칸(기차 그림 자리): 웹캠 영상 + 손 뼈대 + 두 주먹 사이 선 → 연주자가 자기 손을 바로 확인
//   아래 칸(마이크 그림 자리): 지금 부는 음을 크게 + 음 눈금(왼쪽 = 가까움 = 낮은 음, ▼ = 지금 거리)
// 연주 화면(scene === 'play')에서만 그림. 튜토리얼·개발자 화면의 카메라 칸(HandView)과는 따로 그림

// 전광판 위치: 무대 그림(1536×1024) 픽셀 기준
const BILLBOARD = { x: 1292, y: 128, w: 133, h: 264, topH: 122, gap: 12 };

const BillboardCam = {
  el: null,
  canvas: null,
  ctx: null,

  init(shell) {
    this.el = document.createElement('div');
    this.el.className = 'stage-billboard';
    this.el.style.left = `${(BILLBOARD.x / 1536) * 100}%`;
    this.el.style.top = `${(BILLBOARD.y / 1024) * 100}%`;
    this.el.style.width = `${(BILLBOARD.w / 1536) * 100}%`;
    this.el.style.height = `${(BILLBOARD.h / 1024) * 100}%`;
    this.canvas = document.createElement('canvas');
    this.el.append(this.canvas);
    shell.append(this.el);
    this.ctx = this.canvas.getContext('2d');
    let last = 0;
    const loop = (now) => {
      // 초당 30번만 그림 (카메라도 30fps라 더 자주 그려도 똑같음, 그래픽 부담만 큼)
      if (typeof scene !== 'undefined' && scene === 'play' && !songEnded && !document.hidden && now - last >= 50) {
        last = now;
        this.draw();
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  },

  draw() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const cw = Math.max(1, Math.round(r.width * dpr));
    const ch = Math.max(1, Math.round(r.height * dpr));
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
    const w = r.width;
    const h = r.height;
    if (w < 4) return;
    const ctx = this.ctx;
    const C = HAND_VIEW_COL;
    const S = w / BILLBOARD.w; // 그림 픽셀 1개 = 화면 S px
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // ── 위 칸: 카메라 ──
    const topH = BILLBOARD.topH * S;
    ctx.fillStyle = C.black;
    ctx.fillRect(0, 0, w, topH);
    // 영상은 4:3 그대로 칸 폭에 맞춤 (손이 화면 끝까지 가도 잘리지 않게)
    const vw = w;
    const vh = (w * 3) / 4;
    const vx = 0;
    const vy = (topH - vh) / 2;
    if (Hand.el && Hand.el.readyState >= 2) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, topH);
      ctx.clip();
      ctx.translate(vx + vw, vy);
      ctx.scale(-1, 1); // 거울처럼
      ctx.drawImage(Hand.el, 0, 0, vw, vh);
      ctx.globalCompositeOperation = 'saturation'; // 흑백으로 (필터보다 훨씬 가벼움)
      ctx.fillStyle = '#888';
      ctx.fillRect(0, 0, vw, vh);
      ctx.globalCompositeOperation = 'source-over';
      ctx.restore();
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = C.tint;
      ctx.fillRect(0, 0, w, topH);
      ctx.restore();
    }
    const P = (pt) => ({ x: vx + pt.x * vw, y: vy + pt.y * vh });

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, topH);
    ctx.clip();
    // 두 주먹 사이 선: 부는 중이면 빨갛고 굵게
    if (Hand.two && Hand.hands.length >= 2) {
      const A = P(Hand.hands[0].palm);
      const B = P(Hand.hands[1].palm);
      ctx.strokeStyle = Trumpet.playing ? C.red : 'rgba(241, 233, 217, 0.75)';
      ctx.lineWidth = (Trumpet.playing ? 2 + 4 * Hand.level : 1.2) * S;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(A.x, A.y);
      ctx.lineTo(B.x, B.y);
      ctx.stroke();
    }
    // 손 뼈대 + 주먹 쥔 정도(빨간 원)
    for (const hand of Hand.hands) {
      const c = P(hand.palm);
      if (hand.level > 0.01) {
        ctx.fillStyle = 'rgba(232, 96, 76, 0.8)';
        ctx.beginPath();
        ctx.arc(c.x, c.y, 11 * S * hand.level, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.3 * S;
      ctx.beginPath();
      for (const [a, b] of HAND_LINKS) {
        const A = P(hand.kp[a]);
        const B = P(hand.kp[b]);
        ctx.moveTo(A.x, A.y);
        ctx.lineTo(B.x, B.y);
      }
      ctx.stroke();
      for (const i of [4, 8, 12, 16, 20]) {
        const A = P(hand.kp[i]);
        ctx.fillStyle = C.yellow;
        ctx.beginPath();
        ctx.arc(A.x, A.y, 2 * S, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    // 칸 테두리 (전광판 불빛)
    ctx.strokeStyle = Trumpet.playing ? C.red : 'rgba(242, 207, 58, 0.8)';
    ctx.lineWidth = 2 * S;
    ctx.strokeRect(S, S, w - 2 * S, topH - 2 * S);

    // ── 아래 칸: 지금 음 + 음 눈금 ──
    const by = (BILLBOARD.topH + BILLBOARD.gap) * S;
    const bh = h - by;
    ctx.fillStyle = Trumpet.playing ? '#2a0f12' : C.black;
    ctx.fillRect(0, by, w, bh);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const rulerH = 26 * S;
    const ry = by + bh - rulerH - 6 * S;
    if (Trumpet.playing && Trumpet.cur) {
      ctx.fillStyle = '#fff';
      ctx.shadowColor = C.red;
      ctx.shadowBlur = 12 * S;
      ctx.font = `900 ${Math.round(46 * S)}px Georgia, serif`;
      ctx.fillText(Trumpet.cur.note.replace(/\d/, ''), w / 2 - 8 * S, by + (ry - by) / 2 + 2 * S);
      ctx.font = `700 ${Math.round(20 * S)}px Georgia, serif`;
      ctx.fillText(Trumpet.cur.note.replace(/\D/g, ''), w / 2 + 22 * S, by + (ry - by) / 2 + 14 * S);
      ctx.shadowBlur = 0;
    } else {
      // 안 부는 중: 무엇을 하면 되는지 짧게
      const msg = !Hand.hands.length ? (Hand.error ? '카메라 없음' : '손을 보여줘요')
        : !Hand.two ? '두 손 모두!' : '주먹 쥐면 ♪';
      ctx.fillStyle = 'rgba(241, 233, 217, 0.85)';
      ctx.font = `700 ${Math.round(15 * S)}px "Gowun Dodum", "Malgun Gothic", sans-serif`;
      ctx.fillText(msg, w / 2, by + (ry - by) / 2 + 2 * S);
    }
    // 음 눈금: 칸 10개, 지금 음은 빨강, ▼ = 지금 두 주먹 거리
    const n = TRUMPET_SCALE.length;
    const rx0 = 6 * S;
    const rx1 = w - 6 * S;
    const cell = (rx1 - rx0) / n;
    for (let k = 0; k < n; k++) {
      const on = Trumpet.playing && Trumpet.slot === k;
      ctx.fillStyle = on ? C.red : `rgba(241, 233, 217, ${0.18 + 0.05 * k})`;
      const hk = rulerH * (0.45 + 0.55 * (k / (n - 1))); // 높은 음일수록 칸이 높음
      ctx.fillRect(rx0 + k * cell + 0.6 * S, ry + rulerH - hk, cell - 1.2 * S, hk);
    }
    if (Hand.two) {
      const t = Math.min(1, Math.max(0, (Hand.dist - DIST_NEAR) / (DIST_FAR - DIST_NEAR)));
      const dx = rx0 + (rx1 - rx0) * t;
      ctx.fillStyle = C.yellow;
      ctx.beginPath();
      ctx.moveTo(dx - 4 * S, ry - 7 * S);
      ctx.lineTo(dx + 4 * S, ry - 7 * S);
      ctx.lineTo(dx, ry - 1 * S);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = Trumpet.playing ? C.red : 'rgba(242, 207, 58, 0.8)';
    ctx.lineWidth = 2 * S;
    ctx.strokeRect(S, by + S, w - 2 * S, bh - 2 * S);
  },
};
