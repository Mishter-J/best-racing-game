// The circuit: a closed spline through hand-placed corners — a long
// bottom straight, a fast right sweeper, a tight chicane across the top,
// and a slow hairpin at the bottom left that rewards braking early.

export const WORLD_WIDTH = 2600;
export const WORLD_HEIGHT = 1800;
export const ROAD_HALF_WIDTH = 48;
export const SAMPLE_COUNT = 720;
export const TOTAL_LAPS = 3;

const CORNERS = [
  [520, 1420], [1080, 1470], [1680, 1440], [2140, 1320],
  [2360, 1020], [2280, 720], [1990, 560], [1730, 660],
  [1480, 470], [1170, 510], [920, 340], [620, 410],
  [400, 620], [330, 920], [300, 1180], [400, 1360],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const samples = [];
  const n = CORNERS.length;
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const u = (i / SAMPLE_COUNT) * n;
    const seg = Math.floor(u) % n;
    const t = u - Math.floor(u);
    const p0 = CORNERS[(seg - 1 + n) % n];
    const p1 = CORNERS[seg];
    const p2 = CORNERS[(seg + 1) % n];
    const p3 = CORNERS[(seg + 2) % n];
    const [x, y] = catmullRom(p0, p1, p2, p3, t);
    samples.push({ x, y, tx: 0, ty: 0, nx: 0, ny: 0, curve: 0, targetSpeed: 0, lineOffset: 0 });
  }
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const a = samples[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const b = samples[(i + 1) % SAMPLE_COUNT];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    samples[i].tx = dx / len;
    samples[i].ty = dy / len;
    samples[i].nx = -samples[i].ty;
    samples[i].ny = samples[i].tx;
  }
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const a = samples[(i - 3 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const b = samples[(i + 3) % SAMPLE_COUNT];
    const cross = a.tx * b.ty - a.ty * b.tx;
    const dot = a.tx * b.tx + a.ty * b.ty;
    samples[i].curve = Math.atan2(cross, dot);
  }
  // Corner speed from curvature, then a backward pass so braking zones
  // start before the corner, not inside it.
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const bend = Math.abs(samples[i].curve);
    samples[i].targetSpeed = Math.max(120, Math.min(540, 560 - bend * 620));
  }
  for (let pass = 0; pass < 3; pass++) {
    for (let i = SAMPLE_COUNT - 1; i >= 0; i--) {
      const next = samples[(i + 1) % SAMPLE_COUNT];
      const allowed = Math.sqrt(next.targetSpeed * next.targetSpeed + 2 * 260 * 9);
      if (samples[i].targetSpeed > allowed) samples[i].targetSpeed = allowed;
    }
  }
  // Racing line: drift toward the inside of each bend, smoothed.
  const raw = samples.map((s) => Math.max(-26, Math.min(26, -s.curve * 90)));
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    let sum = 0;
    for (let k = -14; k <= 14; k++) sum += raw[(i + k + SAMPLE_COUNT) % SAMPLE_COUNT];
    samples[i].lineOffset = sum / 29;
  }
  return samples;
}

export const SAMPLES = buildSamples();
export const START_INDEX = 8;

export function sampleAt(index) {
  const i = ((Math.round(index) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
  return SAMPLES[i];
}

export function pointAt(index, lateral) {
  const s = sampleAt(index);
  return { x: s.x + s.nx * lateral, y: s.y + s.ny * lateral, heading: Math.atan2(s.ty, s.tx) };
}

// Nearest centreline sample near the car's last known index; the search
// window keeps progress honest through corners.
export function nearestSample(x, y, aroundIndex) {
  let best = aroundIndex;
  let bestDist = Infinity;
  for (let k = -30; k <= 30; k++) {
    const i = ((aroundIndex + k) % SAMPLE_COUNT + SAMPLE_COUNT) % SAMPLE_COUNT;
    const s = SAMPLES[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return { index: best, distance: Math.sqrt(bestDist) };
}

export function wrapDelta(fromIndex, toIndex) {
  let d = toIndex - fromIndex;
  if (d > SAMPLE_COUNT / 2) d -= SAMPLE_COUNT;
  if (d < -SAMPLE_COUNT / 2) d += SAMPLE_COUNT;
  return d;
}
