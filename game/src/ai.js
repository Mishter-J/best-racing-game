// Rival drivers: aim at a point on the racing line ahead, brake to the
// corner speed the track data promises, and ease off when the car ahead
// is close. A gentle catch-up keeps the field together for 3 laps.

import { pointAt, sampleAt } from './track.js';

function angleTo(from, to) {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function driveAi(car, cars, playerProgress) {
  const speed = Math.hypot(car.vx, car.vy);
  const lookAhead = 16 + speed * 0.075;
  const laneWobble = Math.sin(car.progress * 0.012 + car.gridSlot * 1.7) * 7;
  const target = pointAt(car.sampleIndex + lookAhead, sampleAt(car.sampleIndex + lookAhead).lineOffset + laneWobble);
  const desired = Math.atan2(target.y - car.y, target.x - car.x);
  const error = angleTo(car.heading, desired);
  car.steer = Math.max(-1, Math.min(1, error * 2.6));

  let cornerSpeed = Infinity;
  for (let k = 4; k <= 42; k += 6) {
    cornerSpeed = Math.min(cornerSpeed, sampleAt(car.sampleIndex + k).targetSpeed);
  }
  const gap = playerProgress - car.progress;
  const catchUp = Math.max(0.94, Math.min(1.07, 1 + gap * 0.00035));
  const wanted = cornerSpeed * car.skill * catchUp;

  car.throttle = speed < wanted - 6 ? 1 : 0;
  car.braking = speed > wanted + 26;
  car.handbrake = Math.abs(error) > 0.85 && speed > 240;

  for (const other of cars) {
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const ahead = dx * Math.cos(car.heading) + dy * Math.sin(car.heading);
    const side = Math.abs(-dx * Math.sin(car.heading) + dy * Math.cos(car.heading));
    if (ahead > 0 && ahead < 40 && side < 15) {
      car.throttle = 0;
      if (ahead < 24) car.braking = true;
      car.steer += side > 0 ? 0.35 : -0.35;
      car.steer = Math.max(-1, Math.min(1, car.steer));
    }
  }
}
