// All drawing: the pre-rendered circuit, cars, skid marks, particles,
// the HUD (lap counter, speed readout, minimap, position tower), the
// start countdown and the finish results.

import { ROAD_HALF_WIDTH, SAMPLES, START_INDEX, WORLD_HEIGHT, WORLD_WIDTH, sampleAt } from './track.js';

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function traceRoad(ctx) {
  ctx.beginPath();
  ctx.moveTo(SAMPLES[0].x, SAMPLES[0].y);
  for (let i = 1; i < SAMPLES.length; i++) ctx.lineTo(SAMPLES[i].x, SAMPLES[i].y);
  ctx.closePath();
}

function drawStartLine(ctx) {
  const s = sampleAt(START_INDEX);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(Math.atan2(s.ty, s.tx));
  const cell = 8;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 12; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#f5f5f5' : '#16181c';
      ctx.fillRect(row * cell - cell, -ROAD_HALF_WIDTH + col * cell, cell, cell);
    }
  }
  ctx.restore();
}

function drawTreesAndCones(ctx) {
  const rand = seededRandom(4242);
  ctx.fillStyle = '#2c6e35';
  for (let i = 0; i < 260; i++) {
    const x = rand() * WORLD_WIDTH;
    const y = rand() * WORLD_HEIGHT;
    let clear = true;
    for (let k = 0; k < SAMPLES.length; k += 12) {
      const dx = SAMPLES[k].x - x;
      const dy = SAMPLES[k].y - y;
      if (dx * dx + dy * dy < 110 * 110) { clear = false; break; }
    }
    if (!clear) continue;
    const r = 12 + rand() * 16;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#357d3f';
    ctx.beginPath();
    ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2c6e35';
  }
  ctx.fillStyle = '#e67e22';
  for (const index of [618, 632, 646, 660]) {
    const s = sampleAt(index);
    const x = s.x - s.nx * (ROAD_HALF_WIDTH + 10);
    const y = s.y - s.ny * (ROAD_HALF_WIDTH + 10);
    ctx.beginPath();
    ctx.moveTo(x, y - 7);
    ctx.lineTo(x - 5, y + 5);
    ctx.lineTo(x + 5, y + 5);
    ctx.closePath();
    ctx.fill();
  }
}

export function buildTrackCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD_WIDTH;
  canvas.height = WORLD_HEIGHT;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#3d8a44';
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  ctx.fillStyle = '#378040';
  for (let x = 0; x < WORLD_WIDTH; x += 160) ctx.fillRect(x, 0, 80, WORLD_HEIGHT);
  drawTreesAndCones(ctx);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  traceRoad(ctx);
  ctx.strokeStyle = '#e9e9e9';
  ctx.lineWidth = ROAD_HALF_WIDTH * 2 + 16;
  ctx.stroke();
  traceRoad(ctx);
  ctx.strokeStyle = '#c0392b';
  ctx.lineWidth = ROAD_HALF_WIDTH * 2 + 16;
  ctx.setLineDash([30, 30]);
  ctx.stroke();
  ctx.setLineDash([]);
  traceRoad(ctx);
  ctx.strokeStyle = '#3b4046';
  ctx.lineWidth = ROAD_HALF_WIDTH * 2;
  ctx.stroke();
  traceRoad(ctx);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 3;
  ctx.setLineDash([22, 26]);
  ctx.stroke();
  ctx.setLineDash([]);
  drawStartLine(ctx);
  const s = sampleAt(START_INDEX + 26);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(Math.atan2(s.ty, s.tx));
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HAIRPIN GP', 0, 8);
  ctx.restore();
  return canvas;
}

function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.heading);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(-16, -6, 34, 16);
  ctx.fillStyle = '#14161a';
  for (const [wx, wy] of [[10, -10], [10, 6], [-13, -10], [-13, 6]]) ctx.fillRect(wx, wy, 7, 4);
  ctx.fillStyle = car.color;
  ctx.beginPath();
  ctx.roundRect(-17, -8.5, 34, 17, 5);
  ctx.fill();
  ctx.fillStyle = car.stripe;
  ctx.fillRect(-17, -2.5, 34, 5);
  ctx.fillStyle = '#1d2733';
  ctx.beginPath();
  ctx.roundRect(-6, -6, 13, 12, 3);
  ctx.fill();
  if (car.spoiler) {
    ctx.fillStyle = '#14161a';
    ctx.fillRect(-19, -11, 4, 22);
  }
  ctx.fillStyle = '#f7f3e8';
  ctx.beginPath();
  ctx.arc(11, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (car.isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y - 26);
    ctx.fillStyle = '#ffd83d';
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(-6, -3);
    ctx.lineTo(6, -3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(12,16,22,0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
}

function drawMinimap(ctx, state) {
  const x = VIEW_WIDTH - 246;
  const y = 14;
  const w = 232;
  const h = 162;
  panel(ctx, x, y, w, h);
  const scale = Math.min((w - 16) / WORLD_WIDTH, (h - 16) / WORLD_HEIGHT);
  const ox = x + (w - WORLD_WIDTH * scale) / 2;
  const oy = y + (h - WORLD_HEIGHT * scale) / 2;
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(ox + SAMPLES[0].x * scale, oy + SAMPLES[0].y * scale);
  for (let i = 1; i < SAMPLES.length; i += 4) ctx.lineTo(ox + SAMPLES[i].x * scale, oy + SAMPLES[i].y * scale);
  ctx.closePath();
  ctx.stroke();
  for (const car of state.cars) {
    ctx.fillStyle = car.isPlayer ? '#ffd83d' : car.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, car.isPlayer ? 4.5 : 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHud(ctx, state) {
  const player = state.player;
  panel(ctx, 14, 14, 208, 104);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`LAP ${player.lap}/3`, 28, 50);
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillStyle = '#ffd83d';
  ctx.fillText(`P${state.playerPosition} / 6`, 28, 80);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = '#d7dee8';
  ctx.fillText(`TIME ${formatTime(state.raceTime)}`, 28, 104);

  panel(ctx, 14, 128, 208, 128);
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillStyle = '#9fb2c8';
  ctx.fillText('STANDINGS', 28, 148);
  ctx.font = '15px system-ui, sans-serif';
  state.standings.forEach((car, i) => {
    ctx.fillStyle = car.isPlayer ? '#ffd83d' : '#e8edf4';
    ctx.fillText(`${i + 1}. ${car.name}`, 28, 170 + i * 15);
  });

  panel(ctx, VIEW_WIDTH - 226, VIEW_HEIGHT - 118, 212, 104);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.fillText(String(player.speedKmh), VIEW_WIDTH - 84, VIEW_HEIGHT - 52);
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillStyle = '#9fb2c8';
  ctx.fillText('km/h', VIEW_WIDTH - 30, VIEW_HEIGHT - 52);
  ctx.strokeStyle = '#ffd83d';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(VIEW_WIDTH - 172, VIEW_HEIGHT - 62, 29, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * Math.min(1, player.speedKmh / 185));
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = '#d7dee8';
  ctx.fillText(`BEST ${formatTime(player.bestLap)}`, VIEW_WIDTH - 212, VIEW_HEIGHT - 24);

  drawMinimap(ctx, state);
  if (player.drifting) {
    ctx.fillStyle = '#ffd83d';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DRIFT!', VIEW_WIDTH / 2, VIEW_HEIGHT - 36);
    ctx.textAlign = 'left';
  }
}

function drawCountdown(ctx, state) {
  const t = state.countdownT;
  const stage = t < 1 ? 3 : t < 2 ? 2 : t < 3 ? 1 : 0;
  ctx.textAlign = 'center';
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = stage > 0 && i < 4 - stage ? '#e23b3b' : 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(VIEW_WIDTH / 2 - 46 + i * 46, 120, 16, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = stage === 0 ? '#57e389' : '#ffffff';
  ctx.font = 'bold 110px system-ui, sans-serif';
  ctx.fillText(stage === 0 ? 'GO!' : String(stage), VIEW_WIDTH / 2, 300);
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('3 laps · 6 cars · brake early for the hairpin', VIEW_WIDTH / 2, 344);
  ctx.textAlign = 'left';
}

function drawMenu(ctx, state) {
  ctx.fillStyle = 'rgba(10,14,20,0.55)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd83d';
  ctx.font = 'bold 76px system-ui, sans-serif';
  ctx.fillText('HAIRPIN GP', VIEW_WIDTH / 2, 210);
  ctx.fillStyle = '#ffffff';
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillText('A 3-lap top-down grand prix: one hairpin, one chicane, five rivals.', VIEW_WIDTH / 2, 254);
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText('Drive: Arrow keys or WASD · Handbrake: Space · Mouse: hold to steer', VIEW_WIDTH / 2, 306);
  ctx.fillText('Brake early for the hairpin. Drift with Space to rotate the car.', VIEW_WIDTH / 2, 336);
  ctx.fillStyle = '#57e389';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('Click or press Space to start', VIEW_WIDTH / 2, 410);
  ctx.textAlign = 'left';
}

function drawFinish(ctx, state) {
  panel(ctx, VIEW_WIDTH / 2 - 250, 120, 500, 330);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd83d';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText(`FINISH — P${state.playerPosition}`, VIEW_WIDTH / 2, 180);
  ctx.fillStyle = '#ffffff';
  ctx.font = '19px system-ui, sans-serif';
  state.standings.forEach((car, i) => {
    ctx.fillStyle = car.isPlayer ? '#ffd83d' : '#e8edf4';
    const time = car.finished ? formatTime(car.finishTime) : 'racing';
    ctx.fillText(`${i + 1}. ${car.name} — ${time}`, VIEW_WIDTH / 2, 226 + i * 26);
  });
  ctx.fillStyle = '#d7dee8';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText(`Your best lap: ${formatTime(state.player.bestLap)}`, VIEW_WIDTH / 2, 398);
  ctx.fillStyle = '#57e389';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Press R or click to race again', VIEW_WIDTH / 2, 430);
  ctx.textAlign = 'left';
}

export function drawFrame(ctx, state) {
  const cam = state.camera;
  ctx.fillStyle = '#2c6e35';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.save();
  ctx.translate(VIEW_WIDTH / 2, VIEW_HEIGHT / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  ctx.drawImage(state.trackCanvas, 0, 0);
  ctx.strokeStyle = 'rgba(20,20,24,0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (const mark of state.skidMarks) {
    ctx.moveTo(mark.x1, mark.y1);
    ctx.lineTo(mark.x2, mark.y2);
  }
  ctx.stroke();
  for (const car of state.cars) if (!car.isPlayer) drawCar(ctx, car);
  drawCar(ctx, state.player);
  for (const p of state.particles) {
    ctx.fillStyle = p.color;
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife)) * 0.42;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  if (state.player.speedKmh > 145 && state.phase === 'racing') {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      const edge = i % 2 === 0 ? 30 : VIEW_WIDTH - 30;
      const y = ((i * 137 + state.raceTime * 900) % VIEW_HEIGHT);
      ctx.beginPath();
      ctx.moveTo(edge, y);
      ctx.lineTo(edge + (i % 2 === 0 ? 46 : -46), y + 8);
      ctx.stroke();
    }
  }

  if (state.phase === 'menu') drawMenu(ctx, state);
  else drawHud(ctx, state);
  if (state.phase === 'countdown') drawCountdown(ctx, state);
  if (state.phase === 'finished') drawFinish(ctx, state);
}
