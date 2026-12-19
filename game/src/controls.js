// Player input for Dusk Post: keyboard steering plus mouse-follow, merged into
// one intent object the flight model reads each tick. Edge-triggered keys
// (pause, restart, start) are queued as one-shot actions.

export function createControls(canvas) {
  const held = new Set();
  const actions = [];
  const pointer = { x: 0, y: 0, active: false, down: false };

  const STEER_KEYS = new Set([
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
    'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space',
  ]);

  addEventListener('keydown', (event) => {
    if (STEER_KEYS.has(event.code)) event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    if (event.code === 'KeyP' || event.code === 'Escape') actions.push('pause');
    if (event.code === 'KeyR') actions.push('restart');
    if (event.code === 'Enter' || event.code === 'Space') actions.push('confirm');
  });
  addEventListener('keyup', (event) => held.delete(event.code));
  addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    pointer.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    pointer.active = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    pointer.down = true;
    actions.push('confirm');
    canvas.setPointerCapture?.(event.pointerId);
  });
  addEventListener('pointerup', () => { pointer.down = false; });
  canvas.addEventListener('pointerleave', () => { pointer.active = false; });

  return {
    pointer,
    /** Vertical steering intent: -1 climb, +1 dive (screen coordinates). */
    climbIntent() {
      let intent = 0;
      if (held.has('ArrowUp') || held.has('KeyW')) intent -= 1;
      if (held.has('ArrowDown') || held.has('KeyS')) intent += 1;
      return intent;
    },
    /** Horizontal intent: -1 brake, +1 lean into the wind for speed. */
    leanIntent() {
      let intent = 0;
      if (held.has('ArrowRight') || held.has('KeyD')) intent += 1;
      if (held.has('ArrowLeft') || held.has('KeyA')) intent -= 1;
      return intent;
    },
    /** Space (or holding the mouse) flaps: lift now, stamina spent. */
    flapHeld() {
      return held.has('Space') || pointer.down;
    },
    /** Drain queued one-shot actions ('pause' | 'restart' | 'confirm'). */
    takeActions() {
      return actions.splice(0, actions.length);
    },
  };
}
