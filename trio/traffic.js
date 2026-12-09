// Ground coordinates are pixels in the 1536 × 1024 stage illustration.
// The tangent enters down-right from the side street and leaves up-right along Broadway.
const TrafficRoad = (() => {
  const entryX = -160, exitX = 1720;
  const turnX = 605, turnWidth = 360, turnY = 893;
  const incomingSlope = 0.59, outgoingSlope = -0.435;
  const groundProjection = 0.46;

  function poseAtX(x) {
    const intoTurn = Math.max(0, Math.min(turnWidth, x - turnX));
    const t = intoTurn / turnWidth;
    const change = outgoingSlope - incomingSlope;
    const slope = incomingSlope + change * t * t * (3 - 2 * t);
    // Integrating the eased tangent makes steering wind on and unwind at the junction.
    const y = turnY + Math.min(0, x - turnX) * incomingSlope
      + intoTurn * (incomingSlope + change * t * t * (1 - t / 2))
      + Math.max(0, x - turnX - turnWidth) * outgoingSlope;
    return {
      x, y,
      heading: Math.atan(slope / groundProjection),
      turning: intoTurn > 0 && intoTurn < turnWidth,
      scale: Math.max(0.48, Math.min(1.02, 0.57 + (y - 550) * 0.00113)),
    };
  }

  // Measure travel on the ground, correcting for camera tilt and perspective.
  // Equal travel then gives consistent spacing through the bend at any frame rate.
  const samples = [{ x: entryX, distance: 0 }];
  let previous = poseAtX(entryX), length = 0;
  while (previous.x < exitX) {
    const x = Math.min(previous.x + 8, exitX);
    const current = poseAtX(x);
    length += Math.hypot(x - previous.x, (current.y - previous.y) / groundProjection)
      / ((current.scale + previous.scale) / 2);
    samples.push({ x, distance: length });
    previous = current;
  }

  return {
    length,
    atX: poseAtX,
    at(distance) {
      const d = distance % length;
      let lo = 0, hi = samples.length - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (samples[mid].distance <= d) lo = mid;
        else hi = mid;
      }
      const a = samples[lo], b = samples[hi];
      return poseAtX(a.x + (b.x - a.x) * (d - a.distance) / (b.distance - a.distance));
    },
  };
})();

const Traffic = {
  cars: ['cab', 'club-coupe', 'woody', 'panel-van', 'streamliner'],
  travel: 0,
  speed: 0,
  lastFrame: null,
  ctx: null,
  straightViews: new Map(),

  start() {
    this.ctx = document.getElementById('traffic-layer').getContext('2d');
    this.draw();
  },

  pose(index) {
    return TrafficRoad.at(this.travel + ((index + 0.8) / this.cars.length) * TrafficRoad.length);
  },

  tick(now, blowing, distance) {
    if (!this.ctx) return;
    const dt = Math.min(0.08, (now - (this.lastFrame ?? now)) / 1000);
    this.lastFrame = now;
    if (!blowing && !this.speed) return;
    const reach = Math.max(0, Math.min(1, (distance - DIST_NEAR) / (DIST_FAR - DIST_NEAR)));
    const target = blowing ? 100 + 285 * reach : 0;
    const responseTime = blowing ? 0.32 : 0.20;
    const next = target + (this.speed - target) * Math.exp(-dt / responseTime);
    const advance = target * dt + (this.speed - next) * responseTime;
    this.travel = (this.travel + advance) % TrafficRoad.length;
    this.speed = !blowing && next < 0.6 ? 0 : next;
    this.draw();
  },

  drawCar(car) {
    const ctx = this.ctx;
    if (car.turning) {
      ctx.save();
      ctx.translate(car.x, car.y);
      TrafficCars.draw(ctx, car.model, car.heading, car.scale);
      ctx.restore();
      return;
    }
    // Each straight has a fixed viewing angle. Reuse its ink drawing as the car recedes.
    const key = `${car.model}:${car.heading}`;
    let image = this.straightViews.get(key);
    const left = 120, top = 130, width = 240, height = 194;
    if (!image) {
      image = document.createElement('canvas');
      image.width = width * 2;
      image.height = height * 2;
      const ink = image.getContext('2d');
      ink.scale(2, 2);
      ink.translate(left, top);
      TrafficCars.draw(ink, car.model, car.heading, 1);
      this.straightViews.set(key, image);
    }
    ctx.drawImage(image, car.x - left * car.scale, car.y - top * car.scale,
      width * car.scale, height * car.scale);
  },

  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    const visible = this.cars.map((model, i) => ({ model, ...this.pose(i) }))
      .filter(car => car.x > -120 && car.x < ctx.canvas.width + 120)
      .sort((a, b) => a.y - b.y);
    for (const car of visible) this.drawCar(car);
  },
};
