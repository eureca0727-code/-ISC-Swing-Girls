// The illustration uses one stable 1500 x 1000 coordinate system.
// Characters can be placed at foregroundAnchors and converted to CSS pixels
// with sceneToClient without depending on the browser's aspect ratio.
const CityStage = {
  width: 1500,
  height: 1000,
  get assetPath() { return document.getElementById('opening-art').src; },
  artwork: null,
  litPanes: null,
  strikes: new Set(),
  frame: 0,
  wakeTimer: 0,
  foregroundAnchors: Object.freeze({
    left: Object.freeze({ x: 1090, y: 950 }),
    center: Object.freeze({ x: 1210, y: 950 }),
    right: Object.freeze({ x: 1330, y: 950 }),
  }),

  preload() {
    this.artwork = loadImage(this.assetPath);
    this.litPanes = loadImage('assets/city/city-stage-lit.png?v=261209');
  },

  lightWindows(code, voiceCount, onset) {
    // Consecutive pairs in the atlas belong to successive notes of this key.
    const panes = WINDOW_ATLAS[code].slice(0, voiceCount * 2);
    const strike = { panes, onset, released: Infinity };
    this.strikes.add(strike);
    this.requestFrame();
    return strike;
  },

  // 피아노 캐릭터가 도착한 건물의 창문을 모두 켬 (CITY_BUILDINGS 번호)
  lightBuilding(index, onset) {
    const panes = CITY_LIGHT_FIXTURES.filter(f => f.building === index).flatMap(f => f.panes);
    const strike = { panes, onset, released: Infinity };
    this.strikes.add(strike);
    this.requestFrame();
    return strike;
  },

  releaseWindows(strike, time) {
    strike.released = time;
    this.requestFrame();
  },

  requestFrame() {
    clearTimeout(this.wakeTimer);
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      redraw();
    });
  },

  draw() {
    if (!this.artwork?.width) return;
    const unlit = this.artwork.canvas;
    const ctx = drawingContext;
    ctx.save();
    ctx.scale(this.width / unlit.width, this.height / unlit.height);
    ctx.drawImage(unlit, 0, 0);
    if (this.strikes.size) this.drawWindows(ctx, this.litPanes.canvas);
    ctx.restore();
  },

  drawWindows(ctx, source) {
    // Piano attacks are scheduled on the audio clock (including swing/quantization).
    const now = Tone.immediate();
    const levels = new Map();
    let animate = false;
    let wakeAt = Infinity;
    for (const strike of this.strikes) {
      if (now >= strike.released + 2) {
        this.strikes.delete(strike);
        continue;
      }
      if (now < strike.onset) {
        wakeAt = Math.min(wakeAt, strike.onset);
        continue;
      }
      const rise = Math.min(1, (now - strike.onset) / 0.075);
      // Stay bright for 1.6 s after release, then dim over the last 0.4 s.
      const tail = Math.min(1, (strike.released + 2 - now) / 0.4);
      const brightness = Math.min(rise, tail);
      if (rise < 1 || tail < 1) animate = true;
      else wakeAt = Math.min(wakeAt, strike.released + 1.6);
      for (const pane of strike.panes) {
        // Re-striking a key renews its light without drawing the pane twice.
        levels.set(pane, Math.max(levels.get(pane) || 0, brightness));
      }
    }
    for (const [[x, y, w, h], level] of levels) {
      ctx.globalAlpha = level;
      ctx.drawImage(source, x, y, w, h, x, y, w, h);
    }
    if (animate) this.requestFrame();
    else if (Number.isFinite(wakeAt)) {
      clearTimeout(this.wakeTimer);
      this.wakeTimer = setTimeout(() => this.requestFrame(), (wakeAt - now) * 1000);
    }
  },

  sceneToClient(x, y, canvasElement) {
    const rect = canvasElement.getBoundingClientRect();
    return {
      x: rect.left + (x / this.width) * rect.width,
      y: rect.top + (y / this.height) * rect.height,
    };
  },

  clientToScene(clientX, clientY, canvasElement) {
    const rect = canvasElement.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * this.width,
      y: ((clientY - rect.top) / rect.height) * this.height,
    };
  },
};
