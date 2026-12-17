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

// 차량: 평소에도 천천히 다님 (차선마다 기본 2대)
//   트럼펫을 불면: 화면 밖에서 차가 줄줄이 더 들어오고(두 차선 합쳐 최대 6대), 다 같이 빨라짐
//                  두 손을 벌릴수록(높은 음) 더 빨리 · 더 자주
//   트럼펫을 멈추면: 더 들어왔던 차는 지나가던 길을 마저 가고 사라짐 → 다시 기본 4대
// 같은 차선의 차는 모두 같은 속도라서 서로 부딪히지 않음. 새 차는 앞차와 간격이 충분할 때만 들어옴
const TRAFFIC_BASE_SPEED = 60;    // 평소 속도 (느긋하게 → 불 때와 차이가 크게)
const TRAFFIC_BLOW_SPEED = 520;   // 트럼펫을 불 때 최저 속도 (손을 붙였을 때)
const TRAFFIC_BLOW_EXTRA = 780;   // 손을 가장 벌렸을 때 더해지는 속도 (최고 1300 = 평소의 20배)
const TRAFFIC_MIN_GAP = 190;      // 같은 차선에서 앞차와의 최소 간격 (도로 거리)

const Traffic = {
  // 차 그림은 차선 방향에 맞춰 그려져 있음 (앞모습/뒷모습) → 가까운 차선 = 택시·밴, 먼 차선 = 쿠페·우디·유선형만
  cars: [
    // 기본 차: 항상 다님 (phase = 처음 위치, 차선 길이에 대한 비율)
    { model: 'cab',         lane: 'near', phase: 0.15, base: true },
    { model: 'panel-van',   lane: 'near', phase: 0.65, base: true },
    { model: 'woody',       lane: 'far',  phase: 0.25, base: true },
    { model: 'streamliner', lane: 'far',  phase: 0.75, base: true },
    // 트럼펫을 불 때만 들어오는 차
    { model: 'panel-van',   lane: 'near' },
    { model: 'cab',         lane: 'near' },
    { model: 'panel-van',   lane: 'near' },
    { model: 'cab',         lane: 'near' },
    { model: 'panel-van',   lane: 'near' },
    { model: 'club-coupe',  lane: 'far' },
    { model: 'woody',       lane: 'far' },
    { model: 'club-coupe',  lane: 'far' },
    { model: 'streamliner', lane: 'far' },
    { model: 'woody',       lane: 'far' },
  ],
  maxActive: 6, // Includes both lanes and the ordinary cruising cars.
  speed: TRAFFIC_BASE_SPEED,
  lastFrame: null,
  layers: null,
  spawnWait: { near: 0, far: 0 }, // 차선마다 다음 차가 들어올 수 있을 때까지 남은 시간(초)

  start() {
    this.lastFrame = null;
    this.spawnWait = { near: 0, far: 0 };
    this.speed = TRAFFIC_BASE_SPEED;
    this.layers = {
      near: document.getElementById('traffic-layer').getContext('2d'),
      far: document.getElementById('traffic-far-layer').getContext('2d'),
    };
    for (const ctx of Object.values(this.layers)) {
      ctx.canvas.width = 1152; ctx.canvas.height = 768;
      ctx.imageSmoothingQuality = 'low';
    }
    for (const car of this.cars) {
      const road = TrafficRoad[car.lane];
      car.active = !!car.base;
      car.d = car.base ? car.phase * road.length : 0; // 차선 시작(화면 밖)부터 달린 거리
    }
    this.draw();
  },

  pose(car) {
    const road = TrafficRoad[car.lane];
    // 가까운 차선은 거리가 늘어나는 쪽, 먼 차선은 반대쪽으로 달림
    return road.at(car.lane === 'near' ? car.d : -car.d);
  },

  // 이 차선 시작점(화면 밖)에 새 차를 넣어도 되나: 모든 차가 앞쪽으로 충분히 떨어져 있어야 함
  laneClear(lane) {
    const length = TrafficRoad[lane].length;
    return this.cars.every((c) => {
      if (!c.active || c.lane !== lane) return true;
      const d = ((c.d % length) + length) % length;
      return d >= TRAFFIC_MIN_GAP && d <= length - TRAFFIC_MIN_GAP; // 막 들어온 차도, 곧 다시 들어올 차도 없음
    });
  },

  tick(now, blowing, distance) {
    if (!this.layers) return;
    const dt = Math.min(0.08, (now - (this.lastFrame ?? now)) / 1000);
    this.lastFrame = now;
    const reach = Math.max(0, Math.min(1, (distance - DIST_NEAR) / (DIST_FAR - DIST_NEAR)));
    const target = blowing ? TRAFFIC_BLOW_SPEED + TRAFFIC_BLOW_EXTRA * reach : TRAFFIC_BASE_SPEED;
    // 불면 확 빨라지고(0.12초) 멈추면 천천히 느려짐(0.6초)
    this.speed += (target - this.speed) * (1 - Math.exp(-dt / (target > this.speed ? 0.12 : 0.6)));

    for (const car of this.cars) {
      if (!car.active) continue;
      car.d += this.speed * dt;
      const length = TrafficRoad[car.lane].length;
      if (car.d >= length) {
        // 한 바퀴 다 지나감: 기본 차와 (부는 중이면) 추가 차는 다시 처음부터, 아니면 추가 차는 퇴장
        if (car.base || blowing) car.d -= length;
        else car.active = false;
      }
    }

    // 트럼펫을 부는 동안: 차선마다 쉬는 차를 하나씩 들여보냄 (간격 + 잠깐 기다림. 손을 벌릴수록 자주)
    for (const lane of ['near', 'far']) {
      this.spawnWait[lane] = Math.max(0, this.spawnWait[lane] - dt);
      if (!blowing || this.cars.filter(car => car.active).length >= this.maxActive || this.spawnWait[lane] > 0 || !this.laneClear(lane)) continue;
      const idle = this.cars.find((c) => !c.active && c.lane === lane);
      if (!idle) continue;
      idle.active = true;
      idle.d = 0;
      this.spawnWait[lane] = (0.1 + Math.random() * 0.3) * (1 - 0.5 * reach);
    }
    this.draw();
  },

  draw() {
    for (const ctx of Object.values(this.layers)) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.setTransform(.75, 0, 0, .75, 0, 0);
    }
    for (const car of this.cars) {
      if (!car.active) continue;
      const pose = this.pose(car);
      const ctx = this.layers[car.lane];
      if (pose.x < 1536 + 120 && pose.y < 1024 + 130 * pose.scale) {
        TrafficCars.draw(ctx, car.model, pose);
      }
    }
  },
};
