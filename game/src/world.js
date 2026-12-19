// The Dusk Post world: a paper plane carrying the evening mail down a sunset
// canyon. This module owns the simulation only — canyon shape, flight physics,
// delivery rings, wind gusts, pickups, score and hearts. Painting lives in
// paint.js; input arrives as a plain intent object.

import { makeRng, makeNoise1d, clamp } from './rng.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const RUN_SECONDS = 90;
export const PLANE_X = 320; // the plane holds station; the canyon streams past

const GRAVITY = 520; // px/s^2, gentle: paper, not lead
const FLAP_LIFT = -1180; // px/s^2 while Space is held and stamina lasts
const STEER_ACCEL = 900;
const MAX_FALL = 430;
const MAX_CLIMB = -460;
const RING_RADIUS = 74;
const RING_SCORE = 150;
const GRAZE_SCORE = 40; // clipping a ring's rim: a near miss, still paid
const STAMP_SCORE = 50;

export function createWorld(seed) {
  const rng = makeRng(seed * 2654435761);
  const ceilingNoise = makeNoise1d(seed ^ 0x9e3779b9, 620);
  const floorNoise = makeNoise1d(seed ^ 0x85ebca6b, 540);
  const driftNoise = makeNoise1d(seed ^ 0xc2b2ae35, 1500);

  const world = {
    seed,
    mode: 'title', // title | flying | paused | over
    time: 0, // seconds into the run
    scrollX: 0, // world pixels travelled
    speed: 300, // px/s of canyon streaming past
    planeY: VIEW_H / 2,
    planeVy: 0,
    bank: 0, // visual roll, radians
    stamina: 1, // flap budget, 0..1
    hearts: 3,
    invulnerableFor: 0,
    shake: 0,
    ringsThreaded: 0,
    ringStreak: 0,
    grazes: 0,
    stamps: 0,
    ringPoints: 0,
    bonusPoints: 0,
    rings: [], // {x, y, state: 'open'|'threaded'|'grazed'|'missed', flash}
    pickups: [], // {x, y, kind: 'stamp'|'thermal'|'repair', taken, bob}
    particles: [], // {x, y, vx, vy, life, maxLife, size, hue}
    floaters: [], // floating score text {x, y, text, life, color}
    gust: { phase: 'calm', timer: 6, dirY: 1, strength: 0 },
    nextRingX: 900,
    nextPickupX: 1400,
    events: [], // sound cues for main.js: 'ring' | 'graze' | 'stamp' | 'hit' | 'gust' | 'repair'
    finishedReason: '',
  };

  /** Canyon gap at a world x: returns {top, bottom} rock edges in screen y. */
  world.gapAt = (worldX) => {
    const travelled = Math.max(0, worldX);
    // The canyon narrows as the evening wears on, but never below a fair gap.
    const narrowing = clamp(travelled / 26000, 0, 1) * 72;
    const halfGap = 208 - narrowing;
    const centre = VIEW_H / 2 + driftNoise(worldX) * 66;
    const top = centre - halfGap + ceilingNoise(worldX) * 38;
    const bottom = centre + halfGap + floorNoise(worldX) * 38;
    return { top: clamp(top, 26, VIEW_H - 240), bottom: clamp(bottom, 240, VIEW_H - 26) };
  };

  function spawnRing() {
    const gap = world.gapAt(world.nextRingX);
    const margin = RING_RADIUS + 26;
    const y = clamp(
      (gap.top + gap.bottom) / 2 + (rng() * 2 - 1) * ((gap.bottom - gap.top) / 2 - margin),
      gap.top + margin,
      gap.bottom - margin,
    );
    world.rings.push({ x: world.nextRingX, y, state: 'open', flash: 0 });
    world.nextRingX += 640 + rng() * 360;
  }

  function spawnPickup() {
    const gap = world.gapAt(world.nextPickupX);
    const roll = rng();
    const kind = roll < 0.55 ? 'stamp' : roll < 0.88 ? 'thermal' : 'repair';
    const y = gap.top + 90 + rng() * Math.max(60, gap.bottom - gap.top - 180);
    world.pickups.push({ x: world.nextPickupX, y, kind, taken: false, bob: rng() * Math.PI * 2 });
    world.nextPickupX += 900 + rng() * 900;
  }

  function burst(x, y, count, color, spread = 160) {
    for (let i = 0; i < count; i++) {
      const angle = rng() * Math.PI * 2;
      const speed = 40 + rng() * spread;
      world.particles.push({
        x, y,
        vx: Math.cos(angle) * speed - world.speed * 0.35,
        vy: Math.sin(angle) * speed,
        life: 0, maxLife: 0.5 + rng() * 0.7,
        size: 2 + rng() * 3.5, color,
      });
    }
  }

  function floater(x, y, text, color) {
    world.floaters.push({ x, y, text, color, life: 0 });
  }

  function hurt(cause) {
    if (world.invulnerableFor > 0 || world.mode !== 'flying') return;
    world.hearts -= 1;
    world.ringStreak = 0;
    world.shake = 14;
    world.invulnerableFor = 1.6;
    world.events.push('hit');
    burst(PLANE_X, world.planeY, 26, '#ff9d7a');
    floater(PLANE_X, world.planeY - 56, cause === 'ceiling' ? 'SCRAPED THE RIM!' : 'CRUMPLED A WING!', '#ffb59d');
    // Bounce back toward the middle of the gap so one scrape is not a death spiral.
    const gap = world.gapAt(world.scrollX + PLANE_X);
    world.planeY = clamp(world.planeY, gap.top + 70, gap.bottom - 70);
    world.planeVy = cause === 'ceiling' ? 240 : -240;
    if (world.hearts <= 0) finishRun('The mail plane came apart on the rocks.');
  }

  function finishRun(reason) {
    world.mode = 'over';
    world.finishedReason = reason;
    world.events.push('over');
  }

  world.startRun = () => {
    world.mode = 'flying';
    world.time = 0;
    world.scrollX = 0;
    world.speed = 300;
    world.planeY = VIEW_H / 2;
    world.planeVy = 0;
    world.stamina = 1;
    world.hearts = 3;
    world.invulnerableFor = 0;
    world.shake = 0;
    world.ringsThreaded = 0;
    world.ringStreak = 0;
    world.grazes = 0;
    world.stamps = 0;
    world.ringPoints = 0;
    world.bonusPoints = 0;
    world.rings = [];
    world.pickups = [];
    world.particles = [];
    world.floaters = [];
    world.gust = { phase: 'calm', timer: 5.5, dirY: 1, strength: 0 };
    world.nextRingX = 950;
    world.nextPickupX = 1500;
    world.finishedReason = '';
  };

  world.distanceMetres = () => Math.floor(world.scrollX / 24);
  world.score = () => world.distanceMetres() + world.ringPoints + world.bonusPoints;
  world.timeLeft = () => Math.max(0, RUN_SECONDS - world.time);

  /**
   * Advance the simulation. intent: {climb: -1..1, lean: -1..1, flap: bool,
   * pointerY: number|null} — keyboard and mouse already merged by main.js.
   */
  world.step = (dt, intent) => {
    // Ambient particles and floating text animate in every mode.
    for (const p of world.particles) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 60 * dt;
    }
    world.particles = world.particles.filter((p) => p.life < p.maxLife);
    for (const f of world.floaters) { f.life += dt; f.y -= 44 * dt; }
    world.floaters = world.floaters.filter((f) => f.life < 1.25);
    world.shake = Math.max(0, world.shake - dt * 30);
    for (const ring of world.rings) ring.flash = Math.max(0, ring.flash - dt * 2.2);

    if (world.mode === 'title') {
      // Slow scenic drift behind the title card; plane rides the gap centre.
      world.scrollX += 90 * dt;
      const gap = world.gapAt(world.scrollX + PLANE_X);
      const target = (gap.top + gap.bottom) / 2 + Math.sin(world.scrollX / 260) * 36;
      world.planeY += (target - world.planeY) * Math.min(1, dt * 2.4);
      world.bank = clamp((target - world.planeY) / 300, -0.3, 0.3);
      emitTrail(dt, 0.5);
      return;
    }
    if (world.mode !== 'flying') return;

    world.time += dt;
    if (world.time >= RUN_SECONDS) {
      finishRun('Dusk fell — the last delivery window closed.');
      return;
    }
    world.invulnerableFor = Math.max(0, world.invulnerableFor - dt);

    // Speed: a gentle ramp, leaning right hurries, braking left steadies.
    const cruise = 300 + clamp(world.time / RUN_SECONDS, 0, 1) * 190;
    world.speed += ((cruise + intent.lean * 95) - world.speed) * Math.min(1, dt * 1.8);
    const previousX = world.scrollX;
    world.scrollX += world.speed * dt;

    // --- vertical flight -------------------------------------------------
    let accel = GRAVITY + intent.climb * STEER_ACCEL;
    if (intent.pointerY != null) {
      // Mouse-follow: spring toward the pointer's height.
      accel += clamp((intent.pointerY - world.planeY) * 9, -1500, 1500);
    }
    if (intent.flap && world.stamina > 0.02) {
      accel += FLAP_LIFT;
      world.stamina = Math.max(0, world.stamina - dt * 0.42);
    } else {
      world.stamina = Math.min(1, world.stamina + dt * 0.3);
    }

    // Wind gusts: telegraphed, then they shove. Arrows + streaks warn first.
    const gust = world.gust;
    gust.timer -= dt;
    if (gust.phase === 'calm' && gust.timer <= 0) {
      gust.phase = 'warning';
      gust.timer = 1.25;
      gust.dirY = rng() < 0.5 ? -1 : 1;
      gust.strength = 340 + rng() * 260;
      world.events.push('gustWarn');
    } else if (gust.phase === 'warning' && gust.timer <= 0) {
      gust.phase = 'blowing';
      gust.timer = 1.7 + rng() * 0.9;
      world.events.push('gust');
    } else if (gust.phase === 'blowing') {
      accel += gust.dirY * gust.strength;
      if (rng() < 0.75) {
        world.particles.push({
          x: VIEW_W + 20, y: rng() * VIEW_H,
          vx: -world.speed - 420, vy: gust.dirY * 190,
          life: 0, maxLife: 1.1, size: 2.4, color: 'rgba(255,226,180,0.85)', streak: true,
        });
      }
      if (gust.timer <= 0) { gust.phase = 'calm'; gust.timer = 4.5 + rng() * 4; }
    }

    world.planeVy = clamp(world.planeVy + accel * dt, MAX_CLIMB, MAX_FALL);
    world.planeY += world.planeVy * dt;
    world.bank += (clamp(world.planeVy / 620, -0.62, 0.62) - world.bank) * Math.min(1, dt * 7);
    emitTrail(dt, intent.flap ? 1.6 : 1);

    // --- canyon collision --------------------------------------------------
    const gap = world.gapAt(world.scrollX + PLANE_X);
    if (world.planeY - 20 < gap.top) hurt('ceiling');
    else if (world.planeY + 20 > gap.bottom) hurt('floor');
    world.planeY = clamp(world.planeY, 30, VIEW_H - 30);
    if (world.mode !== 'flying') return; // hurt() may have ended the run

    // --- rings -------------------------------------------------------------
    while (world.nextRingX < world.scrollX + VIEW_W + 400) spawnRing();
    for (const ring of world.rings) {
      if (ring.state !== 'open') continue;
      const crossedBefore = previousX + PLANE_X < ring.x;
      const crossedNow = world.scrollX + PLANE_X >= ring.x;
      if (crossedBefore && crossedNow) {
        const offset = Math.abs(world.planeY - ring.y);
        if (offset <= RING_RADIUS - 14) {
          ring.state = 'threaded';
          ring.flash = 1;
          world.ringsThreaded += 1;
          world.ringStreak += 1;
          const streakBonus = Math.min(world.ringStreak - 1, 5) * 25;
          world.ringPoints += RING_SCORE + streakBonus;
          floater(PLANE_X + 30, ring.y - RING_RADIUS - 14,
            streakBonus > 0 ? `DELIVERED +${RING_SCORE + streakBonus} (streak x${world.ringStreak})` : `DELIVERED +${RING_SCORE}`,
            '#ffd98a');
          burst(PLANE_X, ring.y, 30, '#ffd98a', 220);
          world.events.push('ring');
        } else if (offset <= RING_RADIUS + 46) {
          ring.state = 'grazed';
          ring.flash = 0.7;
          world.grazes += 1;
          world.ringStreak = 0;
          world.bonusPoints += GRAZE_SCORE;
          floater(PLANE_X + 30, world.planeY - 52, `NEAR MISS +${GRAZE_SCORE}`, '#bfe3ff');
          world.events.push('graze');
        } else {
          ring.state = 'missed';
          world.ringStreak = 0;
        }
      }
    }
    world.rings = world.rings.filter((ring) => ring.x > world.scrollX - 220);

    // --- pickups -------------------------------------------------------------
    while (world.nextPickupX < world.scrollX + VIEW_W + 400) spawnPickup();
    for (const pickup of world.pickups) {
      if (pickup.taken) continue;
      const screenX = pickup.x - world.scrollX;
      const bobY = pickup.y + Math.sin(world.time * 2.4 + pickup.bob) * 8;
      if (pickup.kind === 'thermal') {
        // A rising column of warm air: fly through it and get lifted free.
        if (Math.abs(screenX - PLANE_X) < 54 && world.planeY > bobY - 150 && world.planeY < bobY + 190) {
          world.planeVy = Math.max(world.planeVy - 1500 * dt, -330);
          world.stamina = Math.min(1, world.stamina + dt * 0.8);
          if (rng() < 0.6) {
            world.particles.push({
              x: screenX + (rng() * 70 - 35), y: bobY + 150,
              vx: -world.speed * 0.4, vy: -240 - rng() * 120,
              life: 0, maxLife: 0.9, size: 3, color: 'rgba(255,190,120,0.8)',
            });
          }
        }
        continue;
      }
      const dx = screenX - PLANE_X;
      const dy = bobY - world.planeY;
      if (dx * dx + dy * dy < 52 * 52) {
        pickup.taken = true;
        if (pickup.kind === 'stamp') {
          world.stamps += 1;
          world.bonusPoints += STAMP_SCORE;
          floater(PLANE_X + 24, world.planeY - 48, `STAMP +${STAMP_SCORE}`, '#ffc4d6');
          burst(PLANE_X, world.planeY, 16, '#ffc4d6', 140);
          world.events.push('stamp');
        } else if (pickup.kind === 'repair') {
          if (world.hearts < 3) {
            world.hearts += 1;
            floater(PLANE_X + 24, world.planeY - 48, 'TAPE REPAIR +1 HEART', '#b8f2c0');
          } else {
            world.bonusPoints += 100;
            floater(PLANE_X + 24, world.planeY - 48, 'SPARE TAPE +100', '#b8f2c0');
          }
          burst(PLANE_X, world.planeY, 18, '#b8f2c0', 140);
          world.events.push('repair');
        }
      }
    }
    world.pickups = world.pickups.filter((p) => !p.taken && p.x > world.scrollX - 220);
  };

  let trailAccumulator = 0;
  function emitTrail(dt, rate) {
    trailAccumulator += dt * 46 * rate;
    while (trailAccumulator >= 1) {
      trailAccumulator -= 1;
      world.particles.push({
        x: PLANE_X - 44, y: world.planeY + 6 + (rng() * 10 - 5),
        vx: -world.speed * 0.55 - 30, vy: 16 + rng() * 26,
        life: 0, maxLife: 0.55 + rng() * 0.4,
        size: 1.8 + rng() * 2.6, color: 'rgba(255,214,150,0.9)',
      });
    }
  }

  // Pre-populate the title backdrop so the first frame already has rings.
  while (world.nextRingX < VIEW_W + 600) spawnRing();
  while (world.nextPickupX < VIEW_W + 600) spawnPickup();

  return world;
}

export { RING_RADIUS };
