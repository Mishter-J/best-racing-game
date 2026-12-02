// Hairpin GP: race state, the fixed-step loop, camera, particles and
// standings. The player races five AI rivals over 3 laps.

import { driveAi } from './ai.js';
import { collideCars, makeCar, placeOnGrid, stepCar } from './car.js';
import { applyPlayerInput, attachInput, mouse } from './input.js';
import { buildTrackCanvas, drawFrame } from './render.js';
import { SAMPLE_COUNT, START_INDEX, TOTAL_LAPS, sampleAt } from './track.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const demoMode = new URLSearchParams(window.location.search).has('demo');

const SPECS = [
  { name: 'VEX', color: '#d93b3b', stripe: '#f5f5f5', spoiler: true, skill: 0.985 },
  { name: 'MARA', color: '#3b7dd9', stripe: '#ffd83d', spoiler: false, skill: 0.975 },
  { name: 'YOU', color: '#ffd83d', stripe: '#1d2733', spoiler: true, skill: 0.99, isPlayer: true },
  { name: 'OTTO', color: '#39b56a', stripe: '#f5f5f5', spoiler: false, skill: 0.965 },
  { name: 'LINA', color: '#9b59d0', stripe: '#ffd83d', spoiler: true, skill: 0.955 },
  { name: 'BRUNO', color: '#e67e22', stripe: '#1d2733', spoiler: false, skill: 0.945 },
];

const state = {
  phase: 'menu',
  cars: SPECS.map((spec, i) => makeCar(spec, i)),
  player: null,
  standings: [],
  playerPosition: 6,
  raceTime: 0,
  countdownT: 0,
  finishDelayT: 0,
  camera: { x: 1300, y: 900, zoom: 0.4 },
  skidMarks: [],
  particles: [],
  trackCanvas: buildTrackCanvas(),
  scriptedDriftFrames: 0,
};
state.player = state.cars.find((c) => c.isPlayer);

function resetRace() {
  for (const car of state.cars) placeOnGrid(car, START_INDEX);
  state.skidMarks.length = 0;
  state.particles.length = 0;
  state.raceTime = 0;
  state.finishDelayT = 0;
  updateStandings();
  snapCameraToPlayer(0.95);
}

function startCountdown() {
  resetRace();
  state.phase = 'countdown';
  state.countdownT = 0;
}

function updateStandings() {
  state.standings = [...state.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  state.playerPosition = state.standings.indexOf(state.player) + 1;
}

function snapCameraToPlayer(zoom) {
  state.camera.x = state.player.x;
  state.camera.y = state.player.y;
  state.camera.zoom = zoom;
}

function spawnParticle(x, y, vx, vy, life, size, color, grow) {
  if (state.particles.length > 420) return;
  state.particles.push({ x, y, vx, vy, life, maxLife: life, size, color, grow });
}

function rearPoint(car) {
  return { x: car.x - Math.cos(car.heading) * 12, y: car.y - Math.sin(car.heading) * 12 };
}

function updateEffects(car, dt) {
  const rear = rearPoint(car);
  if (car.drifting) {
    if (car.prevRear) {
      state.skidMarks.push({ x1: car.prevRear.x, y1: car.prevRear.y, x2: rear.x, y2: rear.y });
      if (state.skidMarks.length > 1400) state.skidMarks.shift();
    }
    spawnParticle(rear.x, rear.y, -car.vx * 0.08, -car.vy * 0.08, 0.5, 3.2, '#cfd6de', 7);
  }
  if (car.offRoad && Math.hypot(car.vx, car.vy) > 90) {
    spawnParticle(rear.x, rear.y, -car.vx * 0.15, -car.vy * 0.15, 0.55, 4, '#c9a86a', 9);
  }
  car.prevRear = rear;
}

function updateParticles(dt) {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.size += p.grow * dt;
    p.life -= dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
}

function celebrateFinish() {
  const colors = ['#ffd83d', '#d93b3b', '#3b7dd9', '#39b56a', '#9b59d0'];
  for (let i = 0; i < 90; i++) {
    const angle = (i / 90) * Math.PI * 2;
    spawnParticle(
      state.player.x, state.player.y,
      Math.cos(angle) * (60 + (i % 7) * 22), Math.sin(angle) * (60 + (i % 5) * 22) - 40,
      1.6, 3.5, colors[i % colors.length], 0,
    );
  }
}

function update(dt) {
  if (state.phase === 'menu') {
    state.camera.x = 1300;
    state.camera.y = 900;
    state.camera.zoom = 0.4;
    if (mouse.clicked) startCountdown();
    mouse.clicked = false;
    return;
  }
  if (state.phase === 'countdown') {
    state.countdownT += dt;
    if (Math.random() < 0.3) {
      const rear = rearPoint(state.player);
      spawnParticle(rear.x, rear.y, -20, 0, 0.5, 4, '#cfd6de', 10);
    }
    updateParticles(dt);
    snapCameraToPlayer(0.95);
    if (state.countdownT >= 3.4) {
      state.phase = 'racing';
      state.raceTime = 0;
      for (const car of state.cars) car.lapStartTime = 0;
    }
    mouse.clicked = false;
    return;
  }

  state.raceTime += dt;
  const playerProgress = state.player.progress;
  for (const car of state.cars) {
    if (car.isPlayer && !demoMode && state.scriptedDriftFrames <= 0) {
      const screenX = 640 + (car.x - state.camera.x) * state.camera.zoom;
      applyPlayerInput(car, screenX);
    } else {
      driveAi(car, state.cars, playerProgress);
    }
    if (car.isPlayer && state.scriptedDriftFrames > 0) {
      state.scriptedDriftFrames -= 1;
      car.handbrake = true;
      car.throttle = 0.35;
      car.braking = false;
      car.steer = Math.max(-1, Math.min(1, car.steer * 1.5));
    }
    if (car.finished) {
      car.throttle = 0;
      car.braking = Math.hypot(car.vx, car.vy) > 60;
    }
    stepCar(car, dt, state.raceTime);
    updateEffects(car, dt);
    if (!car.finished && car.progress >= TOTAL_LAPS * SAMPLE_COUNT) {
      car.finished = true;
      car.finishTime = state.raceTime;
      if (car.isPlayer) celebrateFinish();
    }
  }
  collideCars(state.cars);
  updateParticles(dt);
  updateStandings();

  const speed = Math.hypot(state.player.vx, state.player.vy);
  const lookX = state.player.x + state.player.vx * 0.32;
  const lookY = state.player.y + state.player.vy * 0.32;
  const blend = 1 - Math.exp(-4.5 * dt);
  state.camera.x += (lookX - state.camera.x) * blend;
  state.camera.y += (lookY - state.camera.y) * blend;
  const targetZoom = 1.06 - Math.min(0.27, (speed / 545) * 0.27);
  state.camera.zoom += (targetZoom - state.camera.zoom) * blend;

  if (state.phase === 'racing' && state.player.finished) {
    state.finishDelayT += dt;
    if (state.finishDelayT > 1.1) state.phase = 'finished';
  }
  if (state.phase === 'finished' && mouse.clicked) startCountdown();
  mouse.clicked = false;
}

attachInput(canvas, (code) => {
  if (state.phase === 'menu' && (code === 'Space' || code === 'Enter')) startCountdown();
  if (code === 'KeyR' && state.phase !== 'menu') startCountdown();
});

resetRace();
state.phase = 'menu';
if (demoMode) startCountdown();

let lastTime = performance.now();
let accumulator = 0;
function frame(now) {
  accumulator += Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  while (accumulator >= 1 / 60) {
    update(1 / 60);
    accumulator -= 1 / 60;
  }
  drawFrame(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Hooks the screenshot run uses to stage real renders of the game.
window.__hairpin = {
  state,
  startCountdown,
  stepFrames(count) {
    for (let i = 0; i < count; i++) update(1 / 60);
    drawFrame(ctx, state);
  },
  stageHairpinDrift() {
    const s = sampleAt(606);
    const p = state.player;
    p.x = s.x + s.nx * s.lineOffset;
    p.y = s.y + s.ny * s.lineOffset;
    p.heading = Math.atan2(s.ty, s.tx);
    p.vx = s.tx * 390;
    p.vy = s.ty * 390;
    p.sampleIndex = 606;
    p.progress = 606 + SAMPLE_COUNT;
    p.lap = 2;
    p.prevRear = null;
    state.scriptedDriftFrames = 30;
    state.phase = 'racing';
    snapCameraToPlayer(1.0);
  },
};
