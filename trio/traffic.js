// All ground coordinates refer to the 1536 × 1024 Times Square illustration.
const TrafficRoad = (() => {
  const projection = 0.46;

  function atX(x, lane) {
    // Two parabolas with a shared tangent trace the painted yellow divider.
    const dx = x - 1000;
    const curvature = dx < 0 ? 0.000192 : 0.000044;
    const dividerY = 821 + dx * (-0.412 + curvature * dx);
    const dividerSlope = -0.412 + 2 * curvature * dx;
    const outbound = lane === 'near'; // Keep right: the flowerbed lane heads up the avenue.
    const offset = outbound ? 80 - 0.032 * (x - 800) : -74 + 0.032 * (x - 800);
    const y = dividerY + offset;
    const slope = dividerSlope + (outbound ? -0.032 : 0.032);
    return {
      x, y, lane, slope,
      heading: Math.atan(slope / projection) + (outbound ? 0 : Math.PI),
      scale: Math.max(0.48, Math.min(1.12, 0.57 + (y - 550) * 0.00113)),
    };
  }

  function measureLane(lane, startX, endX) {
    // The offscreen endpoints lie beyond the roof of the largest vehicle.
    // Use ground distance so cars recede and approach at the same physical speed.
    const samples = [{ x: startX, distance: 0 }];
    let previous = atX(startX, lane), length = 0;
    while (previous.x < endX) {
      const x = Math.min(previous.x + 8, endX);
      const current = atX(x, lane);
      length += Math.hypot(x - previous.x, (current.y - previous.y) / projection)
        / ((current.scale + previous.scale) / 2);
      samples.push({ x, distance: length });
      previous = current;
    }
    return {
      length,
      at(distance) {
        const d = ((distance % length) + length) % length;
        let lo = 0, hi = samples.length - 1;
        while (hi - lo > 1) {
          const mid = (lo + hi) >> 1;
          if (samples[mid].distance <= d) lo = mid;
          else hi = mid;
        }
        const a = samples[lo], b = samples[hi];
        return atX(a.x + (b.x - a.x) * (d - a.distance) / (b.distance - a.distance), lane);
      },
    };
  }

  return { atX, far: measureLane('far', 140, 1660), near: measureLane('near', 435, 1660) };
})();

const Traffic = {
  // Stagger both queues, and keep the spacing within each lane as the tempo changes.
  cars: [
    { model: 'cab',         lane: 'near', phase: 0.27 },
    { model: 'club-coupe',  lane: 'far',  phase: 0.25 },
    { model: 'woody',       lane: 'far',  phase: 0.25 + 1 / 3 },
    { model: 'panel-van',   lane: 'near', phase: 0.77 },
    { model: 'streamliner', lane: 'far',  phase: 0.25 + 2 / 3 },
  ],
  travel: 0,
  speed: 0,
  lastFrame: null,
  layers: null,

  start() {
    this.layers = {
      near: document.getElementById('traffic-layer').getContext('2d'),
      far: document.getElementById('traffic-far-layer').getContext('2d'),
    };
    for (const ctx of Object.values(this.layers)) ctx.imageSmoothingQuality = 'high';
    this.draw();
  },

  pose(index) {
    const car = this.cars[index];
    const road = TrafficRoad[car.lane];
    const signedTravel = car.lane === 'near' ? this.travel : -this.travel;
    return road.at(car.phase * road.length + signedTravel);
  },

  tick(now, blowing, distance) {
    if (!this.layers) return;
    const dt = Math.min(0.08, (now - (this.lastFrame ?? now)) / 1000);
    this.lastFrame = now;
    if (!blowing && !this.speed) return;
    const reach = Math.max(0, Math.min(1, (distance - DIST_NEAR) / (DIST_FAR - DIST_NEAR)));
    const target = blowing ? 100 + 285 * reach : 0;
    const responseTime = blowing ? 0.32 : 0.20;
    const next = target + (this.speed - target) * Math.exp(-dt / responseTime);
    this.travel += target * dt + (this.speed - next) * responseTime;
    this.speed = !blowing && next < 0.6 ? 0 : next;
    this.draw();
  },

  draw() {
    for (const ctx of Object.values(this.layers)) {
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    }
    this.cars.forEach((car, i) => {
      const pose = this.pose(i);
      const ctx = this.layers[car.lane];
      if (pose.x < ctx.canvas.width + 120 && pose.y < ctx.canvas.height + 130 * pose.scale) {
        TrafficCars.draw(ctx, car.model, pose);
      }
    });
  },
};
