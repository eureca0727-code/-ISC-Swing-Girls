// The illustration uses one stable 1500 x 1000 coordinate system.
// Characters can be placed at foregroundAnchors and converted to CSS pixels
// with sceneToClient without depending on the browser's aspect ratio.
const CityStage = {
  width: 1500,
  height: 1000,
  get assetPath() { return document.getElementById('opening-art').src; },
  artwork: null,
  bebopArtwork: null,
  litPanes: null,
  strikes: new Set(),
  daySigns: new Map(),
  signVersion: 0,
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

  prepareDayArtwork() {
    if (this.dayLoading) return this.dayLoading;
    this.dayLoading = new Promise(resolve => {
      loadImage('assets/city/bebop-clear-sky.png', image => {
        this.bebopArtwork = image;
        BassSky.maskSong = null;
        this.requestFrame();
        resolve(image);
      }, () => resolve(null));
    });
    return this.dayLoading;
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
    if (song === 'bebop') {
      this.daySigns.set(index, { onset, version: ++this.signVersion });
    }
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

  // 창문 불이 켜지고 꺼지는 동안 도시 그림 전체를 다시 그림.
  // 피아노를 계속 치면 화면 주사율(60~144번/초)만큼 다시 그려져서 3인 합주 때 끊김 → 초당 30번까지만
  lastDraw: 0,
  frameTimer: 0,
  requestFrame() {
    clearTimeout(this.wakeTimer);
    if (this.frame || this.frameTimer) return;
    const go = () => {
      this.frameTimer = 0;
      this.frame = requestAnimationFrame(() => {
        this.frame = 0;
        this.lastDraw = performance.now();
        redraw();
      });
    };
    const wait = this.lastDraw + 1000 / 30 - 4 - performance.now();
    if (wait > 0) this.frameTimer = setTimeout(go, wait);
    else go();
  },

  draw() {
    if (!this.artwork?.width) return;
    const daytime = song === "bebop";
    const unlit = (daytime && this.bebopArtwork?.width ? this.bebopArtwork : this.artwork).canvas;
    const ctx = drawingContext;
    ctx.save();
    ctx.scale(this.width / unlit.width, this.height / unlit.height);
    ctx.drawImage(unlit, 0, 0);
    // The night window atlas belongs only to the original illustration.
    if (!daytime && this.strikes.size) this.drawWindows(ctx, this.litPanes.canvas);
    if (daytime && this.bebopArtwork?.width) {
      const now = Tone.immediate();
      this.drawDaySigns(ctx, now);
      for (const strike of this.strikes) {
        if (now >= strike.released + 2) this.strikes.delete(strike);
      }
    }
    ctx.restore();
  },

  drawDaySigns(ctx, now) {
    // Recolour the original sign pixels inside their exact silhouettes.
    // No new boards, lettering, or building geometry.
    if (!this.signLayers) {
      const regions = [[325,240,85,290],[685,245,220,115],[125,425,105,65],[215,465,115,80],[1240,405,260,135],[475,590,100,80],[1085,485,125,85],[775,600,220,135]];
      this.signLayers=regions.map(([x,y,w,h],region)=>{
        const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
        const c=canvas.getContext('2d');c.drawImage(this.bebopArtwork.canvas,x,y,w,h,0,0,w,h);
        const pixels=c.getImageData(0,0,w,h), d=pixels.data;
        for(let k=0;k<d.length;k+=4){
          const r=d[k],g=d[k+1],b=d[k+2];
          // Only the original green enamel / red lettering, never a rectangular crop.
          const selected=region===0 ? g>r*1.07 && g>b*1.05 : r>g*1.5 && r>b*1.45;
          if(!selected)d[k+3]=0;
        }
        c.putImageData(pixels,0,0);return {canvas,x,y};
      });
    }
    const active = new Map();
    let pending = false;
    for (const [index, sign] of this.daySigns) {
      if (now < sign.onset) { pending = true; continue; }
      const region = [2,3,0,4,5,1,6,7][index];
      if (!active.has(region) || active.get(region).version < sign.version) active.set(region, sign);
    }
    for (const [region, sign] of active) {
      const layer=this.signLayers[region];
      ctx.save();
      const age=Math.max(0,now-sign.onset);
      const flash=age<.9 ? Math.sin(Math.min(1,age/.12)*Math.PI/2)*Math.exp(-age*3) : 0;
      if(age<.9)pending=true;
      ctx.filter = `brightness(${1+flash*.9}) hue-rotate(${[45, 120, 200, 285][sign.version % 4]}deg) saturate(1.05)`;
      ctx.drawImage(layer.canvas,layer.x,layer.y);
      ctx.restore();
    }
    if (pending) this.requestFrame();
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
