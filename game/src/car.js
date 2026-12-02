// One car's arcade physics: throttle, brake, steering, grip and drift.
// Velocity is split into forward and sideways parts; sideways velocity
// bleeds off through grip, and what survives reads as a drift.

import { ROAD_HALF_WIDTH, nearestSample, sampleAt, wrapDelta } from './track.js';

export const CAR_LENGTH = 34;
export const CAR_WIDTH = 17;

export function makeCar(spec, gridSlot) {
  return {
    name: spec.name,
    color: spec.color,
    stripe: spec.stripe,
    spoiler: spec.spoiler,
    skill: spec.skill,
    isPlayer: Boolean(spec.isPlayer),
    x: 0, y: 0, heading: 0, vx: 0, vy: 0,
    steer: 0, throttle: 0, braking: false, handbrake: false,
    sampleIndex: 0, progress: 0, lap: 1,
    lapStartTime: 0, bestLap: Infinity, lastLap: 0,
    finished: false, finishTime: 0,
    offRoad: false, drifting: false, speedKmh: 0,
    gridSlot,
    skidCooldown: 0,
  };
}

export function placeOnGrid(car, startIndex) {
  const row = Math.floor(car.gridSlot / 2);
  const side = car.gridSlot % 2 === 0 ? -14 : 14;
  const index = startIndex - 10 - row * 12;
  const s = sampleAt(index);
  car.x = s.x + s.nx * side;
  car.y = s.y + s.ny * side;
  car.heading = Math.atan2(s.ty, s.tx);
  car.vx = 0;
  car.vy = 0;
  car.sampleIndex = ((index % 720) + 720) % 720;
  car.progress = -10 - row * 12;
  car.lap = 1;
  car.finished = false;
  car.finishTime = 0;
  car.bestLap = Infinity;
  car.lastLap = 0;
  car.lapStartTime = 0;
}

export function stepCar(car, dt, raceTime) {
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const lx = -fy;
  const ly = fx;
  let forward = car.vx * fx + car.vy * fy;
  let lateral = car.vx * lx + car.vy * ly;

  const maxSpeed = car.offRoad ? 210 : 545;
  if (car.throttle > 0) forward += car.throttle * 300 * dt * (1 - Math.max(0, forward) / 700);
  if (car.braking) {
    if (forward > 8) forward -= 430 * dt;
    else forward = Math.max(-95, forward - 130 * dt);
  }
  forward -= forward * (car.offRoad ? 1.5 : 0.32) * dt;
  if (forward > maxSpeed) forward = Math.max(maxSpeed, forward - 260 * dt);

  // Hard steering at speed breaks the rear loose a little; the
  // handbrake breaks it loose a lot. What grip cannot bleed off
  // becomes visible drift.
  const pushingHard = Math.abs(car.steer) > 0.65 && forward > 250;
  const grip = car.handbrake ? 1.5 : pushingHard ? 4.2 : 9.0;
  lateral *= Math.exp(-grip * dt);
  if (car.handbrake) forward -= forward * 0.55 * dt;

  // Rebuild the world velocity along the OLD heading, then rotate the
  // heading on its own: the gap between where the car points and where
  // it travels is the slip angle grip has to bleed off.
  car.vx = fx * forward - fy * lateral;
  car.vy = fy * forward + fx * lateral;

  const steerAuthority = Math.max(-1, Math.min(1, forward / 130));
  const turnRate = car.handbrake ? 3.45 : 2.2;
  car.heading += car.steer * turnRate * steerAuthority * dt * (forward < 0 ? -1 : 1);
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  const near = nearestSample(car.x, car.y, car.sampleIndex);
  // A car moves about one sample per frame; clamp the gain so cutting
  // across grass can never bank progress faster than driving the road.
  car.progress += Math.max(-3, Math.min(3, wrapDelta(car.sampleIndex, near.index)));
  car.sampleIndex = near.index;
  car.offRoad = near.distance > ROAD_HALF_WIDTH;
  car.drifting = Math.abs(lateral) > 42 && forward > 90;
  car.speedKmh = Math.round(Math.abs(forward) * 0.34);

  const newLap = Math.max(1, Math.min(3, Math.floor(Math.max(0, car.progress) / 720) + 1));
  if (newLap > car.lap && !car.finished) {
    car.lastLap = raceTime - car.lapStartTime;
    if (car.lastLap < car.bestLap) car.bestLap = car.lastLap;
    car.lapStartTime = raceTime;
    car.lap = newLap;
  }
  return { forward, lateral };
}

export function collideCars(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = 25;
      if (dist > 0.01 && dist < minDist) {
        const push = ((minDist - dist) / dist) * 0.5;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
        // Trade a little momentum instead of braking both cars: a
        // scrape costs speed, it does not stop the race.
        const ax = a.vx * 0.93 + b.vx * 0.07;
        const ay = a.vy * 0.93 + b.vy * 0.07;
        b.vx = b.vx * 0.93 + a.vx * 0.07;
        b.vy = b.vy * 0.93 + a.vy * 0.07;
        a.vx = ax;
        a.vy = ay;
      }
    }
  }
}
