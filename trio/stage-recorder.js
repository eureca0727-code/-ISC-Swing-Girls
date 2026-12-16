// Compose the performance itself, without browser screen sharing or microphone capture.
// 녹화 화면 크기·초당 장수: 느린 PC에서 게임 화면 + 손 인식 + 녹화가 겹치면 끊겨서 줄임 (예전 1080×720, 24장)
const REC_W = 840, REC_H = 560, REC_FPS = 15;
const StageRecorder = {
 canvas: null, ctx: null, frame: 0, last: 0,
 async init() {
  if (this.canvas) return;
  this.canvas = document.createElement('canvas');
  this.canvas.width = REC_W; this.canvas.height = REC_H;
  this.ctx = this.canvas.getContext('2d');
  this.mask = new Image(); this.mask.src = 'assets/traffic/road-visibility.png';
  await this.mask.decode();
  this.traffic = document.createElement('canvas');
  this.traffic.width = REC_W; this.traffic.height = REC_H; // 영상 크기와 같게
 },
 start() {
  this.stop(); this.last = 0;
  const tick = now => {
   if (now - this.last >= 1000 / REC_FPS) { this.last = now; this.draw(); }
   this.frame = requestAnimationFrame(tick);
  };
  this.draw(); this.frame = requestAnimationFrame(tick);
 },
 stop() { cancelAnimationFrame(this.frame); this.frame = 0; },
 draw() {
  const shell = document.getElementById('stage-shell'), bounds = shell.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  const ctx = this.ctx;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#101525'; ctx.fillRect(0, 0, REC_W, REC_H);
  ctx.scale(REC_W / bounds.width, REC_H / bounds.height);
  // Stable DOM order breaks equal z-index ties, just as it does in the displayed scene.
  const layers = [...shell.querySelectorAll('#stage-frame canvas, #bass-sky-layer, .traffic-lane, .character, .stage-billboard canvas, .stage-bass')];
  const layerStyle = el => getComputedStyle(el.closest('.stage-billboard') || el);
  layers.sort((a, b) => (parseInt(layerStyle(a).zIndex) || 0) - (parseInt(layerStyle(b).zIndex) || 0));
  for (const el of layers) {
   const style = getComputedStyle(el), r = el.getBoundingClientRect();
   if (el.hidden || style.display === 'none' || style.visibility === 'hidden' || !r.width || !r.height) continue;
   if (el.classList.contains('stage-bass')) { this.drawBass(el, bounds); continue; }
   if (el instanceof HTMLImageElement && (!el.complete || !el.naturalWidth)) continue;
   if (el instanceof HTMLCanvasElement && (!el.width || !el.height)) continue;
   ctx.save(); ctx.globalAlpha = Number(style.opacity);
   ctx.filter = style.filter;
   let source = el;
   if (el.classList.contains('traffic-lane')) {
    const t = this.traffic.getContext('2d');
    t.clearRect(0, 0, REC_W, REC_H); t.drawImage(el, 0, 0, REC_W, REC_H);
    t.globalCompositeOperation = 'destination-in'; t.drawImage(this.mask, 0, 0, REC_W, REC_H);
    t.globalCompositeOperation = 'source-over'; source = this.traffic;
   }
   if (el.classList.contains('character')) {
    // Use the original box and CSS matrix: bounding rectangles lose flips and rotations.
    const parent = el.offsetParent.getBoundingClientRect();
    const w = parseFloat(style.width), h = parseFloat(style.height);
    const [ox, oy] = style.transformOrigin.split(' ').map(parseFloat);
    ctx.translate(parent.left - bounds.left + el.offsetLeft + ox, parent.top - bounds.top + el.offsetTop + oy);
    const m = new DOMMatrix(style.transform === 'none' ? undefined : style.transform);
    ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
    ctx.drawImage(source, -ox, -oy, w, h);
   } else ctx.drawImage(source, r.left - bounds.left, r.top - bounds.top, r.width, r.height);
   ctx.restore();
  }
 },
 drawBass(el, bounds) {
  const ctx = this.ctx, r = el.getBoundingClientRect();
  const x = r.left - bounds.left, y = r.top - bounds.top;
  ctx.save();
  const shade = ctx.createLinearGradient(0, y, 0, y + r.height);
  shade.addColorStop(0, 'rgba(8,14,25,0)'); shade.addColorStop(.35, 'rgba(8,14,25,.62)'); shade.addColorStop(1, 'rgba(8,14,25,.78)');
  ctx.fillStyle = shade; ctx.fillRect(x, y, r.width, r.height);
  for (const string of el.querySelectorAll('.bass-string')) {
   const box = string.getBoundingClientRect(), css = getComputedStyle(string, '::after');
   const left = box.left - bounds.left + parseFloat(css.left), top = box.top - bounds.top;
   const height = parseFloat(css.height) || 2;
   const active = string.matches('.is-hovered, .is-plucked');
   ctx.fillStyle = active ? '#ffd27a' : '#d8b77f';
   ctx.shadowColor = '#ffbe5a'; ctx.shadowBlur = active ? 12 : 2;
   ctx.fillRect(left, top - height / 2, box.width - parseFloat(css.left), height);
   ctx.shadowBlur = 0;
   const note = string.querySelector('.bass-note');
   if (note && getComputedStyle(note).display !== 'none') {
    const n = note.getBoundingClientRect(), ns = getComputedStyle(note);
    ctx.fillStyle = ns.backgroundColor; ctx.beginPath(); ctx.roundRect(n.left - bounds.left, n.top - bounds.top, n.width, n.height, n.height / 2); ctx.fill();
    ctx.fillStyle = ns.color; ctx.font = ns.font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(note.textContent, n.left - bounds.left + n.width / 2, n.top - bounds.top + n.height / 2);
   }
  }
  ctx.restore();
 }
};
