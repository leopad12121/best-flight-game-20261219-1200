// Dusk Post — entry point. Wires controls into the world simulation, paints
// each frame, plays small WebAudio chimes, keeps the best score, and supports
// deterministic screenshot staging via ?shot=start|play|ring|end&seed=N
// (autopilot flies the staged scenes; window.__shotReady flips when ready).

import { createWorld, VIEW_W, VIEW_H, PLANE_X } from './world.js';
import { paintFrame } from './paint.js';
import { createControls } from './controls.js';
import { seedFromUrl, clamp } from './rng.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = seedFromUrl();
const world = createWorld(seed);
const controls = createControls(canvas);

const BEST_KEY = 'dusk-post-best-score';
const ui = {
  best: Number.parseInt(localStorage.getItem(BEST_KEY) ?? '0', 10) || 0,
  isNewBest: false,
};

// --- tiny synth: chimes and thuds, created only after a real user gesture ---
let audioCtx = null;
function ensureAudio() {
  if (audioCtx || shot) return; // staged screenshots stay silent
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    audioCtx = null;
  }
}
function bleep(freq, seconds, type = 'sine', gain = 0.12, slideTo = null) {
  if (!audioCtx) return;
  const osc = audioCtx.createOscillator();
  const amp = audioCtx.createGain();
  const start = audioCtx.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(amp).connect(audioCtx.destination);
  osc.start(start);
  osc.stop(start + seconds);
}
const SOUNDS = {
  ring: () => { bleep(880, 0.22, 'sine', 0.14); bleep(1318, 0.3, 'sine', 0.1); },
  graze: () => bleep(620, 0.16, 'triangle', 0.1, 840),
  stamp: () => bleep(1174, 0.14, 'triangle', 0.11),
  repair: () => { bleep(659, 0.16, 'sine', 0.12); bleep(988, 0.24, 'sine', 0.12); },
  hit: () => bleep(160, 0.3, 'sawtooth', 0.13, 70),
  gustWarn: () => bleep(440, 0.18, 'triangle', 0.06, 520),
  gust: () => bleep(300, 0.5, 'triangle', 0.07, 180),
  over: () => { bleep(523, 0.3, 'sine', 0.12); bleep(392, 0.45, 'sine', 0.12); },
};

function noteRunFinished() {
  const score = world.score();
  ui.isNewBest = score > ui.best;
  if (ui.isNewBest) {
    ui.best = score;
    try { localStorage.setItem(BEST_KEY, String(score)); } catch { /* private mode */ }
  }
}

function beginRun() {
  ensureAudio();
  ui.isNewBest = false;
  world.startRun();
}

function handleActions() {
  for (const action of controls.takeActions()) {
    if (action === 'pause') {
      if (world.mode === 'flying') world.mode = 'paused';
      else if (world.mode === 'paused') world.mode = 'flying';
    } else if (action === 'restart') {
      if (world.mode !== 'title') beginRun();
    } else if (action === 'confirm') {
      if (world.mode === 'title' || world.mode === 'over') beginRun();
      else ensureAudio();
    }
  }
}

function playerIntent() {
  const pointer = controls.pointer;
  const keyboardSteering = controls.climbIntent() !== 0;
  return {
    climb: controls.climbIntent(),
    lean: controls.leanIntent(),
    flap: controls.flapHeld() && world.mode === 'flying',
    // Mouse-follow only when the keyboard is not actively steering.
    pointerY: pointer.active && !keyboardSteering && world.mode === 'flying' ? pointer.y : null,
  };
}

// --- screenshot staging: an autopilot that aims for the next ring ----------
function autopilotIntent() {
  const nextRing = world.rings.find((r) => r.state === 'open' && r.x > world.scrollX + PLANE_X - 40);
  const gap = world.gapAt(world.scrollX + PLANE_X + 260);
  const targetY = nextRing && nextRing.x - world.scrollX < 900
    ? nextRing.y
    : (gap.top + gap.bottom) / 2;
  const error = targetY - world.planeY;
  return {
    // Velocity-damped steering: arrive at the ring, don't oscillate past it.
    climb: clamp((error - world.planeVy * 0.38) / 80, -1, 1),
    lean: 0.35,
    flap: error < -80 && world.planeVy > -120,
    pointerY: null,
  };
}

let shotClock = 0;
function stageShot(dt) {
  shotClock += dt;
  if (shot === 'start') {
    // Title over the drifting canyon, plane and rings in frame.
    if (shotClock > 1.6) window.__shotReady = true;
    return { climb: 0, lean: 0, flap: false, pointerY: null };
  }
  if (world.mode === 'title') world.startRun();
  if (shot === 'play') {
    // Mid-run: a few rings threaded, HUD numbers alive, next ring in view.
    if (world.ringsThreaded >= 2 && shotClock > 6) window.__shotReady = true;
    if (shotClock > 16) window.__shotReady = true; // never hang the capture
    return autopilotIntent();
  }
  if (shot === 'ring') {
    // Freeze the moment the plane is inside a ring, flash and floater up.
    const inside = world.rings.some(
      (r) => r.state === 'threaded' && Math.abs(r.x - (world.scrollX + PLANE_X)) < 26,
    );
    if (inside && shotClock > 3 && world.invulnerableFor === 0) window.__shotReady = true;
    if (shotClock > 20) window.__shotReady = true;
    return autopilotIntent();
  }
  if (shot === 'end') {
    // Fly a strong run, then end it so the breakdown panel shows real numbers.
    if (world.mode === 'flying' && (world.ringsThreaded >= 4 || shotClock > 22)) {
      world.mode = 'over';
      world.finishedReason = 'Dusk fell — the last delivery window closed.';
      noteRunFinished();
    }
    if (world.mode === 'over' && shotClock > 2) window.__shotReady = true;
    return autopilotIntent();
  }
  return playerIntent();
}

// --- main loop: fixed-step simulation, paint every animation frame ---------
const STEP = 1 / 120;
let lastTimestamp = performance.now();
let accumulator = 0;
let elapsed = 0;

function frame(timestamp) {
  requestAnimationFrame(frame);
  const frameDt = Math.min(0.1, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  elapsed += frameDt;

  if (!shot) handleActions();
  accumulator += frameDt;
  while (accumulator >= STEP) {
    accumulator -= STEP;
    const wasFlying = world.mode === 'flying';
    const intent = shot ? stageShot(STEP) : playerIntent();
    if (world.mode !== 'paused') world.step(STEP, intent);
    if (wasFlying && world.mode === 'over' && !shot) noteRunFinished();
  }
  for (const event of world.events.splice(0)) SOUNDS[event]?.();
  paintFrame(ctx, world, ui, elapsed);
}
requestAnimationFrame(frame);

// Exposed for local play-testing in devtools; harmless in production.
window.__duskPost = { world, beginRun };
