// Sky coordinates in the 1536 × 1024 illustration. Each pair belongs to one bass string.
const BassSky = {
  stars: [[108, 48], [288, 96], [520, 68], [869, 80], [1166, 157], [64, 155], [615, 190]]
    .map(([x, y]) => ({ x, y, at: -Infinity, from: 0, peak: 0 })),
  pairs: [[0, 5], [1, 2], [6, 3], [4, 3]],
  // Start and end on open sky. The first track reproduces the approved meteor frame.
  tracks: [[1020, 32, 821, 165], [630, 39, 480, 127], [288, 38, 145, 117]],
  trackIndex: -1,
  meteorAt: -Infinity,
  until: 0,
  ctx: null,

  start() {
    this.ctx = document.getElementById('bass-sky-layer').getContext('2d');
  },

  brightness(star, now) {
    const age = Math.max(0, now - star.at);
    if (age < 85) return star.from + (star.peak - star.from) * (age / 85);
    return star.peak * Math.max(0, 1 - (age - 85) / 900) ** 2;
  },

  pluck(string, velocity, now) {
    const [primary, echo] = this.pairs[string % 4];
    const strength = 0.45 + 0.55 * velocity;
    for (const index of [primary, echo]) {
      const star = this.stars[index];
      star.from = this.brightness(star, now);
      star.peak = Math.max(star.from, strength * (index === primary ? 1 : 0.55));
      star.at = now;
    }
    if (now - this.meteorAt >= 1600) {
      this.meteorAt = now;
      this.trackIndex = (this.trackIndex + 1) % this.tracks.length;
    }
    this.until = now + 1000;
  },

  draw(now) {
    if (!this.until) return;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    if (now >= this.until) {
      this.until = 0;
      return;
    }
    for (const star of this.stars) {
      const level = this.brightness(star, now);
      if (level <= 0) continue;
      const glow = ctx.createRadialGradient(star.x, star.y, 0, star.x, star.y, 9);
      glow.addColorStop(0, 'rgba(248,249,253,.94)');
      glow.addColorStop(0.14, 'rgba(243,246,251,.72)');
      glow.addColorStop(0.31, 'rgba(234,238,249,.22)');
      glow.addColorStop(0.65, 'rgba(226,233,248,.06)');
      glow.addColorStop(1, 'rgba(226,233,248,0)');
      ctx.globalAlpha = level;
      ctx.fillStyle = glow;
      ctx.fillRect(star.x - 9, star.y - 9, 18, 18);
    }
    ctx.globalAlpha = 1;
    this.drawMeteor(now - this.meteorAt);
  },

  // 유성: 굵은 꼬리 + 바깥 빛 번짐 + 머리의 밝은 빛 (시연 화면에서 잘 보이게 크게)
  drawMeteor(age) {
    const flight = 640, persistence = 520;
    if (age <= 0 || age >= flight + persistence) return;
    const [x0, y0, x1, y1] = this.tracks[this.trackIndex];
    // Each point is born when the tip passes it and expires after the same lifetime.
    // Once the tip stops, the tail keeps advancing until the last point disappears.
    const oldest = Math.max(0, age - persistence), newest = Math.min(flight, age);
    const tailX = x0 + (x1 - x0) * oldest / flight, tailY = y0 + (y1 - y0) * oldest / flight;
    const tipX = x0 + (x1 - x0) * newest / flight, tipY = y0 + (y1 - y0) * newest / flight;
    const ctx = this.ctx;
    const trail = ctx.createLinearGradient(tailX, tailY, tipX, tipY);
    for (const fraction of [0, 0.5, 1]) {
      const born = oldest + fraction * (newest - oldest);
      const remaining = Math.max(0, 1 - (age - born) / persistence);
      trail.addColorStop(fraction, `rgba(242,245,251,${0.87 * remaining ** 2})`);
    }
    ctx.lineCap = 'round';
    // 바깥 빛 번짐 (넓고 흐리게) → 안쪽 꼬리 (굵고 밝게)
    for (const [width, alpha] of [[14, 0.22], [4.5, 1]]) {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = trail;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // 머리: 날아가는 동안만 밝게 빛나는 점
    if (age < flight) {
      const head = ctx.createRadialGradient(tipX, tipY, 0, tipX, tipY, 16);
      head.addColorStop(0, 'rgba(255,255,255,1)');
      head.addColorStop(0.25, 'rgba(245,248,255,.85)');
      head.addColorStop(0.6, 'rgba(225,235,255,.25)');
      head.addColorStop(1, 'rgba(225,235,255,0)');
      ctx.fillStyle = head;
      ctx.fillRect(tipX - 16, tipY - 16, 32, 32);
    }
  },
};
