// Keyboard and mouse input: arrows or WASD drive, Space is the
// handbrake, holding the mouse steers toward the pointer, and clicks
// press the on-screen buttons.

export const keys = { left: false, right: false, up: false, down: false, handbrake: false };
export const mouse = { down: false, x: 0, y: 0, clicked: false };

export function attachInput(canvas, onAnyKey) {
  const map = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    Space: 'handbrake',
  };
  window.addEventListener('keydown', (event) => {
    if (map[event.code]) {
      keys[map[event.code]] = true;
      event.preventDefault();
    }
    onAnyKey(event.code);
  });
  window.addEventListener('keyup', (event) => {
    if (map[event.code]) keys[map[event.code]] = false;
  });
  const toCanvas = (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    mouse.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
  };
  canvas.addEventListener('pointerdown', (event) => {
    toCanvas(event);
    mouse.down = true;
    mouse.clicked = true;
  });
  canvas.addEventListener('pointermove', toCanvas);
  window.addEventListener('pointerup', () => { mouse.down = false; });
}

export function applyPlayerInput(car, carScreenX) {
  car.throttle = keys.up ? 1 : 0;
  car.braking = keys.down;
  car.handbrake = keys.handbrake;
  car.steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  if (mouse.down) {
    const offset = (mouse.x - carScreenX) / 220;
    car.steer = Math.max(-1, Math.min(1, offset));
    car.throttle = 1;
  }
}
