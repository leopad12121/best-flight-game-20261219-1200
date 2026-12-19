// Painting Dusk Post: a layered dusk canyon on Canvas 2D. Gradient sunset sky,
// low sun, three parallax mesa silhouettes, near rock walls with strata bands,
// glowing delivery rings, a big folded-paper plane with a mail stripe, and a
// chunky readable HUD. Everything is drawn from code — no image assets.

import { VIEW_W, VIEW_H, PLANE_X, RING_RADIUS, RUN_SECONDS } from './world.js';
import { clamp } from './rng.js';

const INK = '#2a1638';
const CREAM = '#fff3dd';

function skyGradient(ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#241238');
  grad.addColorStop(0.34, '#5b2358');
  grad.addColorStop(0.58, '#b23a5e');
  grad.addColorStop(0.78, '#ef7d54');
  grad.addColorStop(1, '#ffc46b');
  return grad;
}

// Deterministic star field (fixed pseudo-random positions, twinkle by time).
const STARS = Array.from({ length: 110 }, (_, i) => ({
  x: ((i * 733) % 1280) + ((i * 37) % 23),
  y: (i * 389) % 300,
  r: 0.8 + ((i * 13) % 10) / 6,
  phase: i * 1.7,
}));

function paintSky(ctx, world, now) {
  ctx.fillStyle = skyGradient(ctx);
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  for (const star of STARS) {
    const twinkle = 0.35 + 0.4 * (0.5 + 0.5 * Math.sin(now * 1.6 + star.phase));
    ctx.globalAlpha = twinkle * clamp(1 - star.y / 320, 0, 1);
    ctx.fillStyle = '#ffe9c9';
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // The low sun, parked over the far end of the canyon.
  const sunX = VIEW_W * 0.72;
  const sunY = VIEW_H * 0.56;
  const halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 330);
  halo.addColorStop(0, 'rgba(255,214,140,0.85)');
  halo.addColorStop(0.35, 'rgba(255,160,90,0.38)');
  halo.addColorStop(1, 'rgba(255,140,80,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 340, sunY - 340, 680, 680);
  ctx.fillStyle = '#ffd98f';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff0c4';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 48, 0, Math.PI * 2);
  ctx.fill();
}

/** One parallax mesa layer: flat-topped silhouettes scrolling at `parallax`. */
function paintMesas(ctx, scrollX, parallax, baseY, height, color, seedStep) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, VIEW_H);
  const offset = (scrollX * parallax) % seedStep;
  for (let x = -seedStep; x < VIEW_W + seedStep; x += seedStep) {
    const worldIndex = Math.floor((scrollX * parallax + x) / seedStep);
    const wobble = Math.sin(worldIndex * 12.9898) * 43758.5453;
    const frac = wobble - Math.floor(wobble);
    const top = baseY - height * (0.55 + frac * 0.7);
    const left = x - offset;
    ctx.lineTo(left, top + 26);
    ctx.lineTo(left + seedStep * 0.18, top);
    ctx.lineTo(left + seedStep * 0.82, top);
    ctx.lineTo(left + seedStep, top + 30);
  }
  ctx.lineTo(VIEW_W, VIEW_H);
  ctx.closePath();
  ctx.fill();
}

/** Near canyon walls: the actual collision rock, with strata and a lit rim. */
function paintCanyonWalls(ctx, world) {
  const step = 16;
  const drawWall = (edgeAt, isCeiling, bodyColor, rimColor) => {
    ctx.beginPath();
    if (isCeiling) {
      ctx.moveTo(-step, -4);
      for (let x = -step; x <= VIEW_W + step; x += step) ctx.lineTo(x, edgeAt(x));
      ctx.lineTo(VIEW_W + step, -4);
    } else {
      ctx.moveTo(-step, VIEW_H + 4);
      for (let x = -step; x <= VIEW_W + step; x += step) ctx.lineTo(x, edgeAt(x));
      ctx.lineTo(VIEW_W + step, VIEW_H + 4);
    }
    ctx.closePath();
    ctx.fillStyle = bodyColor;
    ctx.fill();

    // Strata bands following the rock edge.
    ctx.save();
    ctx.clip();
    for (let band = 1; band <= 4; band++) {
      ctx.beginPath();
      for (let x = -step; x <= VIEW_W + step; x += step) {
        const y = edgeAt(x) + (isCeiling ? -1 : 1) * band * 30;
        if (x === -step) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = band % 2 ? 'rgba(255,170,110,0.16)' : 'rgba(20,8,32,0.35)';
      ctx.lineWidth = 9;
      ctx.stroke();
    }
    ctx.restore();

    // Sunlit rim along the edge the plane must not touch.
    ctx.beginPath();
    for (let x = -step; x <= VIEW_W + step; x += step) {
      const y = edgeAt(x);
      if (x === -step) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.stroke();
  };

  drawWall((x) => world.gapAt(world.scrollX + x).top, true, '#3d1a44', '#ff9e64');
  drawWall((x) => world.gapAt(world.scrollX + x).bottom, false, '#33163e', '#ffb877');
}

function paintRing(ctx, ring, screenX, now) {
  const pulse = 1 + Math.sin(now * 3.4 + ring.x * 0.01) * 0.045;
  const radius = RING_RADIUS * pulse;
  const done = ring.state === 'threaded';
  const dead = ring.state === 'missed' || ring.state === 'grazed';

  ctx.save();
  ctx.translate(screenX, ring.y);
  if (!dead) {
    const glow = ctx.createRadialGradient(0, 0, radius * 0.4, 0, 0, radius * 1.9);
    glow.addColorStop(0, done ? 'rgba(160,255,190,0.5)' : 'rgba(255,190,90,0.42)');
    glow.addColorStop(1, 'rgba(255,170,80,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
  // Threading flash: an expanding halo the moment mail goes through.
  if (ring.flash > 0) {
    ctx.globalAlpha = ring.flash * 0.8;
    ctx.strokeStyle = '#c9ffd6';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, radius + (1 - ring.flash) * 70, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.lineWidth = 13;
  ctx.strokeStyle = done ? '#7fe8a8' : dead ? 'rgba(190,150,170,0.45)' : '#ffbe55';
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = done ? '#eafff0' : dead ? 'rgba(230,200,215,0.4)' : '#fff0c4';
  ctx.beginPath();
  ctx.arc(0, 0, radius - 6, 0, Math.PI * 2);
  ctx.stroke();
  // Little envelope tab on top of each delivery hoop.
  if (!dead) {
    ctx.fillStyle = done ? '#7fe8a8' : '#ffbe55';
    ctx.fillRect(-17, -radius - 22, 34, 22);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-17, -radius - 22, 34, 22);
    ctx.beginPath();
    ctx.moveTo(-17, -radius - 22);
    ctx.lineTo(0, -radius - 9);
    ctx.lineTo(17, -radius - 22);
    ctx.stroke();
  }
  ctx.restore();
}

function paintPickup(ctx, pickup, screenX, now) {
  const bobY = pickup.y + Math.sin(now * 2.4 + pickup.bob) * 8;
  ctx.save();
  ctx.translate(screenX, bobY);
  if (pickup.kind === 'stamp') {
    ctx.rotate(Math.sin(now * 2 + pickup.bob) * 0.16);
    ctx.fillStyle = '#ff8fab';
    ctx.fillRect(-19, -15, 38, 30);
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 3;
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(-19, -15, 38, 30);
    ctx.setLineDash([]);
    ctx.fillStyle = '#7c1d3f';
    ctx.font = 'bold 17px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('1st', 0, 1);
  } else if (pickup.kind === 'repair') {
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 52);
    glow.addColorStop(0, 'rgba(150,255,180,0.55)');
    glow.addColorStop(1, 'rgba(150,255,180,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8fff0';
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2e7d4f';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#e5484d';
    ctx.fillRect(-4, -13, 8, 26);
    ctx.fillRect(-13, -4, 26, 8);
  } else {
    // Thermal: a shimmering column of rising warm air.
    const grad = ctx.createLinearGradient(0, 190, 0, -170);
    grad.addColorStop(0, 'rgba(255,170,90,0)');
    grad.addColorStop(0.5, 'rgba(255,190,110,0.20)');
    grad.addColorStop(1, 'rgba(255,170,90,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(-52, -170, 104, 360);
    ctx.strokeStyle = 'rgba(255,220,170,0.75)';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const rise = ((now * 130 + i * 110 + pickup.bob * 40) % 300) - 150;
      ctx.beginPath();
      ctx.moveTo(-26 + i * 26, -rise + 16);
      ctx.lineTo(-13 + i * 26, -rise);
      ctx.lineTo(0 + i * 26, -rise + 16);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** The hero: a big folded paper plane, mail stripe, envelope tucked in the fold. */
function paintPlane(ctx, world, now) {
  const blink = world.invulnerableFor > 0 && Math.floor(now * 14) % 2 === 0;
  ctx.save();
  ctx.translate(PLANE_X, world.planeY);
  ctx.rotate(world.bank);
  ctx.scale(1.32, 1.32); // big enough to read at thumbnail size
  if (blink) ctx.globalAlpha = 0.35;

  // Soft shadow-glow so the white plane pops off the sunset.
  ctx.fillStyle = 'rgba(42,16,56,0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 16, 58, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  const nose = [64, 0];
  const tailTop = [-52, -30];
  const tailBottom = [-40, 26];
  const keel = [-14, 10];

  // Far wing (shaded).
  ctx.fillStyle = '#d9c8e8';
  ctx.beginPath();
  ctx.moveTo(...nose);
  ctx.lineTo(-58, -8);
  ctx.lineTo(...keel);
  ctx.closePath();
  ctx.fill();

  // Near wing (bright paper).
  const paper = ctx.createLinearGradient(0, -34, 0, 30);
  paper.addColorStop(0, '#ffffff');
  paper.addColorStop(1, '#ffe3c2');
  ctx.fillStyle = paper;
  ctx.beginPath();
  ctx.moveTo(...nose);
  ctx.lineTo(...tailTop);
  ctx.lineTo(...keel);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,50,110,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Underside fold.
  ctx.fillStyle = '#f2cfae';
  ctx.beginPath();
  ctx.moveTo(...nose);
  ctx.lineTo(...keel);
  ctx.lineTo(...tailBottom);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Red mail stripe along the near wing.
  ctx.strokeStyle = '#e5484d';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(38, -7);
  ctx.lineTo(-30, -20);
  ctx.stroke();

  // The evening mail: a little envelope riding in the fold.
  ctx.save();
  ctx.translate(-6, -16);
  ctx.rotate(-0.12);
  ctx.fillStyle = '#fff8ea';
  ctx.fillRect(-17, -11, 34, 22);
  ctx.strokeStyle = '#8a5a3b';
  ctx.lineWidth = 2;
  ctx.strokeRect(-17, -11, 34, 22);
  ctx.beginPath();
  ctx.moveTo(-17, -11);
  ctx.lineTo(0, 2);
  ctx.lineTo(17, -11);
  ctx.stroke();
  ctx.fillStyle = '#e5484d';
  ctx.fillRect(8, -9, 7, 7);
  ctx.restore();

  ctx.restore();
}

function paintParticles(ctx, world) {
  for (const p of world.particles) {
    const fade = 1 - p.life / p.maxLife;
    ctx.globalAlpha = fade * 0.9;
    ctx.fillStyle = p.color;
    if (p.streak) {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + 46, p.y - p.vy * 0.05);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + fade * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function paintFloaters(ctx, world) {
  ctx.textAlign = 'center';
  ctx.font = 'bold 27px "Trebuchet MS", Verdana, sans-serif';
  for (const f of world.floaters) {
    ctx.globalAlpha = clamp(1.25 - f.life, 0, 1);
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(42,16,56,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function heartPath(ctx, x, y, size, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 20, size / 20);
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.bezierCurveTo(-13, -4, -8, -15, 0, -7);
  ctx.bezierCurveTo(8, -15, 13, -4, 0, 7);
  ctx.closePath();
  ctx.fillStyle = filled ? '#ff5d73' : 'rgba(255,240,220,0.22)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(42,16,56,0.7)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

function paintHud(ctx, world) {
  // Top bar: translucent ink panel so numbers read over any sky.
  ctx.fillStyle = 'rgba(34,14,48,0.62)';
  ctx.fillRect(0, 0, VIEW_W, 64);
  ctx.fillStyle = 'rgba(255,190,110,0.9)';
  ctx.fillRect(0, 64, VIEW_W, 3);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = CREAM;
  ctx.font = 'bold 30px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(`SCORE ${world.score().toLocaleString('en-US')}`, 22, 33);

  ctx.font = 'bold 24px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#ffd98a';
  const ringLabel = world.ringStreak > 1
    ? `RINGS ${world.ringsThreaded}  streak x${world.ringStreak}`
    : `RINGS ${world.ringsThreaded}`;
  ctx.fillText(ringLabel, 330, 33);

  for (let i = 0; i < 3; i++) heartPath(ctx, 640 + i * 40, 34, 30, i < world.hearts);

  // Wind indicator: calm dot, warning arrows, or a hard shove arrow.
  ctx.fillStyle = CREAM;
  ctx.font = 'bold 22px "Trebuchet MS", Verdana, sans-serif';
  const gust = world.gust;
  let windText = 'WIND calm';
  let windColor = '#cfe8d8';
  if (gust.phase === 'warning') {
    windText = gust.dirY < 0 ? 'WIND rising ^^^' : 'WIND falling vvv';
    windColor = '#ffd98a';
  } else if (gust.phase === 'blowing') {
    windText = gust.dirY < 0 ? 'WIND UP!' : 'WIND DOWN!';
    windColor = '#ff9d7a';
  }
  ctx.fillStyle = windColor;
  ctx.fillText(windText, 790, 33);

  ctx.textAlign = 'right';
  ctx.fillStyle = CREAM;
  ctx.font = 'bold 26px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(`${Math.round(world.speed / 9)} kn`, 1090, 33);
  ctx.fillStyle = world.timeLeft() <= 10 ? '#ff9d7a' : '#ffd98a';
  ctx.fillText(`${Math.ceil(world.timeLeft())}s`, 1256, 33);

  // Dusk countdown bar + flap stamina, bottom-left.
  const frac = clamp(world.timeLeft() / RUN_SECONDS, 0, 1);
  ctx.fillStyle = 'rgba(34,14,48,0.55)';
  ctx.fillRect(20, VIEW_H - 44, 300, 13);
  ctx.fillStyle = '#ffb877';
  ctx.fillRect(22, VIEW_H - 42, 296 * frac, 9);
  ctx.fillStyle = 'rgba(34,14,48,0.55)';
  ctx.fillRect(20, VIEW_H - 26, 300, 13);
  ctx.fillStyle = world.stamina > 0.25 ? '#9fe8b8' : '#ff9d7a';
  ctx.fillRect(22, VIEW_H - 24, 296 * world.stamina, 9);
  ctx.textAlign = 'left';
  ctx.font = 'bold 15px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = CREAM;
  ctx.fillText('DUSK', 328, VIEW_H - 37);
  ctx.fillText('FLAP', 328, VIEW_H - 19);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(34,14,48,0.78)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 22);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,110,0.85)';
  ctx.lineWidth = 3;
  ctx.stroke();
}

function paintTitle(ctx, world, best, now) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 118px Georgia, "Times New Roman", serif';
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(42,16,56,0.9)';
  ctx.strokeText('DUSK POST', VIEW_W / 2, 168);
  const titleGrad = ctx.createLinearGradient(0, 105, 0, 235);
  titleGrad.addColorStop(0, '#fff3dd');
  titleGrad.addColorStop(1, '#ffb877');
  ctx.fillStyle = titleGrad;
  ctx.fillText('DUSK POST', VIEW_W / 2, 168);

  ctx.font = 'italic 30px Georgia, serif';
  ctx.fillStyle = CREAM;
  ctx.lineWidth = 6;
  ctx.strokeText('One paper plane. The evening mail. Ninety seconds of sunset.', VIEW_W / 2, 244);
  ctx.fillText('One paper plane. The evening mail. Ninety seconds of sunset.', VIEW_W / 2, 244);

  panel(ctx, VIEW_W / 2 - 360, 292, 720, 252);
  ctx.font = 'bold 27px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('Thread the glowing delivery rings. Mind the rocks.', VIEW_W / 2, 332);
  ctx.font = '24px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = CREAM;
  const lines = [
    'Steer:  W / S or Arrow keys  —  or just move the mouse',
    'SPACE (hold): flap for lift    A / D: brake / lean faster',
    'Stamps +50 · thermals lift free · tape mends a heart',
    'Wind gusts warn with arrows before they shove you',
    'P pause · R restart · 3 hearts · score = distance + deliveries',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 378 + i * 34));

  const pulse = 0.72 + 0.28 * Math.sin(now * 4);
  ctx.globalAlpha = pulse;
  ctx.font = 'bold 36px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#fff3dd';
  ctx.lineWidth = 7;
  ctx.strokeStyle = 'rgba(42,16,56,0.9)';
  ctx.strokeText('Press SPACE or click to fly', VIEW_W / 2, 604);
  ctx.fillText('Press SPACE or click to fly', VIEW_W / 2, 604);
  ctx.globalAlpha = 1;
  if (best > 0) {
    ctx.font = 'bold 23px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText(`Best delivery run: ${best.toLocaleString('en-US')}`, VIEW_W / 2, 650);
  }
}

function paintPaused(ctx) {
  ctx.fillStyle = 'rgba(26,10,40,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 250, VIEW_H / 2 - 110, 500, 220);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 58px Georgia, serif';
  ctx.fillStyle = CREAM;
  ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 42);
  ctx.font = '25px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('The mail waits. P to resume · R to restart', VIEW_W / 2, VIEW_H / 2 + 34);
}

function paintGameOver(ctx, world, best, isNewBest) {
  ctx.fillStyle = 'rgba(26,10,40,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 340, 118, 680, 484);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 66px Georgia, serif';
  ctx.fillStyle = CREAM;
  ctx.fillText('LAST POST', VIEW_W / 2, 182);
  ctx.font = 'italic 25px Georgia, serif';
  ctx.fillStyle = '#ffd9b0';
  ctx.fillText(world.finishedReason || 'The run is over.', VIEW_W / 2, 232);

  const rows = [
    ['Distance flown', `${world.distanceMetres().toLocaleString('en-US')} m`, world.distanceMetres()],
    [`Rings threaded x${world.ringsThreaded}`, 'deliveries', world.ringPoints],
    [`Near misses x${world.grazes} · stamps x${world.stamps}`, 'bonuses', world.bonusPoints],
  ];
  ctx.font = '26px "Trebuchet MS", Verdana, sans-serif';
  rows.forEach(([label, , points], i) => {
    const y = 302 + i * 46;
    ctx.textAlign = 'left';
    ctx.fillStyle = CREAM;
    ctx.fillText(label, VIEW_W / 2 - 270, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText(points.toLocaleString('en-US'), VIEW_W / 2 + 270, y);
  });

  ctx.strokeStyle = 'rgba(255,190,110,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(VIEW_W / 2 - 270, 448);
  ctx.lineTo(VIEW_W / 2 + 270, 448);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.font = 'bold 52px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#fff3dd';
  ctx.fillText(`SCORE ${world.score().toLocaleString('en-US')}`, VIEW_W / 2, 496);
  ctx.font = 'bold 25px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = isNewBest ? '#9fe8b8' : '#ffd98a';
  ctx.fillText(
    isNewBest ? 'A new best delivery run!' : `Best: ${best.toLocaleString('en-US')}`,
    VIEW_W / 2, 544,
  );
  ctx.font = '24px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = CREAM;
  ctx.fillText('Press R or SPACE to fly the dusk again', VIEW_W / 2, 584);
}

/** Wind warning arrows streaming across the screen before a gust lands. */
function paintGustWarning(ctx, world, now) {
  if (world.gust.phase !== 'warning') return;
  const dir = world.gust.dirY;
  ctx.save();
  ctx.fillStyle = 'rgba(255,217,138,0.9)';
  ctx.strokeStyle = 'rgba(42,16,56,0.8)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const x = ((i * 197 - now * 520) % (VIEW_W + 160) + VIEW_W + 160) % (VIEW_W + 160) - 80;
    const y = 130 + ((i * 83) % 460) + Math.sin(now * 6 + i) * 8;
    ctx.beginPath();
    ctx.moveTo(x, y + dir * 20);
    ctx.lineTo(x - 17, y - dir * 12);
    ctx.lineTo(x - 5, y - dir * 12);
    ctx.lineTo(x - 5, y - dir * 30);
    ctx.lineTo(x + 5, y - dir * 30);
    ctx.lineTo(x + 5, y - dir * 12);
    ctx.lineTo(x + 17, y - dir * 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** Draw one full frame. `ui` carries best-score bookkeeping from main.js. */
export function paintFrame(ctx, world, ui, now) {
  ctx.save();
  if (world.shake > 0) {
    const magnitude = world.shake;
    ctx.translate((Math.random() * 2 - 1) * magnitude, (Math.random() * 2 - 1) * magnitude);
  }
  paintSky(ctx, world, now);
  paintMesas(ctx, world.scrollX, 0.12, 600, 130, 'rgba(94,38,84,0.55)', 340);
  paintMesas(ctx, world.scrollX, 0.3, 650, 100, 'rgba(66,26,72,0.7)', 260);

  for (const pickup of world.pickups) {
    const screenX = pickup.x - world.scrollX;
    if (screenX > -140 && screenX < VIEW_W + 140) paintPickup(ctx, pickup, screenX, now);
  }
  paintCanyonWalls(ctx, world);
  for (const ring of world.rings) {
    const screenX = ring.x - world.scrollX;
    if (screenX > -220 && screenX < VIEW_W + 220) paintRing(ctx, ring, screenX, now);
  }
  paintParticles(ctx, world);
  paintPlane(ctx, world, now);
  paintGustWarning(ctx, world, now);
  paintFloaters(ctx, world);
  ctx.restore();

  if (world.mode !== 'title') paintHud(ctx, world);
  if (world.mode === 'title') {
    paintTitle(ctx, world, ui.best, now);
    paintPlane(ctx, world, now); // hero plane rides over the title panel edge
  }
  if (world.mode === 'paused') paintPaused(ctx);
  if (world.mode === 'over') paintGameOver(ctx, world, ui.best, ui.isNewBest);
}
