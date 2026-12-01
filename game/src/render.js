// Everything the eye sees: the vale, its creatures and fires, the day-night
// light, the weather, the HUD and the title, pause and ending screens. The
// renderer never changes the world; it only paints the state it is given.

import { BUILD, CONSUMABLES, FONT, ITEM_LABELS, ITEMS, NEEDS, NIGHTS_TO_WIN, PALETTE, POND, RECIPES, WORLD } from './config.js';
import { daylightFactor, phaseOf } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const HOTBAR_SLOT = 56;
const HOTBAR_GAP = 6;

/** Hotbar slot rectangles for this viewport, so clicks can be hit-tested. */
export function hotbarRects(viewW, viewH) {
  const total = ITEMS.length * HOTBAR_SLOT + (ITEMS.length - 1) * HOTBAR_GAP;
  const x0 = (viewW - total) / 2;
  const y0 = viewH - HOTBAR_SLOT - 12;
  return ITEMS.map((item, i) => ({ item, index: i, x: x0 + i * (HOTBAR_SLOT + HOTBAR_GAP), y: y0, w: HOTBAR_SLOT, h: HOTBAR_SLOT }));
}

/** Build-menu panel rectangles for this viewport. */
export function buildMenuRects(viewW) {
  const kinds = Object.keys(BUILD);
  return kinds.map((kind, i) => ({ kind, x: viewW - 238, y: 96 + i * 62, w: 224, h: 54 }));
}

/** Craft-menu panel rectangles for this viewport. */
export function craftMenuRects(viewW) {
  const ids = Object.keys(RECIPES);
  return ids.map((id, i) => ({ id, x: viewW - 238, y: 96 + i * 62, w: 224, h: 54 }));
}

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  h = (h ^ (h >> 16)) >>> 0;
  return h / 4294967296;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, label, text) {
  ctx.fillStyle = 'rgba(12, 14, 10, 0.72)';
  roundRect(ctx, x, y, w, h, 5);
  ctx.fill();
  ctx.fillStyle = fill;
  const inner = Math.max(0, Math.min(1, frac)) * (w - 4);
  if (inner > 0) {
    roundRect(ctx, x + 2, y + 2, inner, h - 4, 3);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 11px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 7, y + h / 2 + 0.5);
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w - 7, y + h / 2 + 0.5);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let viewW = 1280;
  let viewH = 720;
  let dpr = 1;
  let groundCanvas = null;
  let groundNodes = null;
  let lightCanvas = null;
  let camera = { x: 0, y: 0 };

  function resize() {
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    viewW = canvas.clientWidth || 1280;
    viewH = canvas.clientHeight || 720;
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = Math.round(viewW * dpr);
    lightCanvas.height = Math.round(viewH * dpr);
  }

  function paintGround(state) {
    if (groundCanvas && groundNodes === state.nodes) return;
    groundNodes = state.nodes;
    groundCanvas = document.createElement('canvas');
    groundCanvas.width = WORLD.width;
    groundCanvas.height = WORLD.height;
    const g = groundCanvas.getContext('2d');
    g.fillStyle = PALETTE.grass;
    g.fillRect(0, 0, WORLD.width, WORLD.height);
    // Mottled grass: deterministic patches from a tile hash.
    for (let ty = 0; ty < WORLD.height / 80; ty += 1) {
      for (let tx = 0; tx < WORLD.width / 80; tx += 1) {
        const h = hash2(tx, ty);
        if (h < 0.5) continue;
        g.fillStyle = h < 0.72 ? PALETTE.grassDark : PALETTE.grassDry;
        g.globalAlpha = 0.16 + h * 0.14;
        g.beginPath();
        g.ellipse(tx * 80 + 40, ty * 80 + 40, 34 + h * 26, 24 + h * 20, h * 3, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.globalAlpha = 1;
    // A worn dirt ring around the home clearing.
    g.fillStyle = PALETTE.dirt;
    g.globalAlpha = 0.55;
    g.beginPath();
    g.ellipse(1200, 860, 150, 110, 0, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
    // The pond.
    g.fillStyle = PALETTE.waterDeep;
    g.beginPath();
    g.ellipse(POND.x, POND.y, POND.rx, POND.ry, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = PALETTE.water;
    g.beginPath();
    g.ellipse(POND.x, POND.y, POND.rx - 16, POND.ry - 12, 0, 0, Math.PI * 2);
    g.fill();
    // Flowers and pebbles, placed by the world's seeded scatter.
    for (const f of state.flowers ?? []) {
      g.fillStyle = f.color;
      g.beginPath();
      g.arc(f.x, f.y, 3, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#f2ead8';
      g.beginPath();
      g.arc(f.x, f.y, 1.2, 0, Math.PI * 2);
      g.fill();
    }
    for (const p of state.pebbles ?? []) {
      g.fillStyle = '#7a7a72';
      g.beginPath();
      g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      g.fill();
    }
  }

  function drawNode(node, now) {
    const { x, y } = node;
    if (node.kind === 'tree') {
      const sway = Math.sin(now * 1.1 + node.sway) * 2;
      ctx.fillStyle = PALETTE.oakTrunk;
      ctx.fillRect(x - 5, y - 6, 10, 16);
      const pine = node.variant !== 2;
      if (pine) {
        ctx.fillStyle = node.depleted ? '#3a4a3a' : PALETTE.pine;
        for (let i = 0; i < 3; i += 1) {
          const w = 44 - i * 11;
          const ty = y - 14 - i * 20;
          ctx.beginPath();
          ctx.moveTo(x + sway * (i + 1) * 0.3 - w / 2, ty + 16);
          ctx.lineTo(x + sway * (i + 1) * 0.3, ty - 14);
          ctx.lineTo(x + sway * (i + 1) * 0.3 + w / 2, ty + 16);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        ctx.fillStyle = node.depleted ? '#5a6a4a' : PALETTE.oak;
        ctx.beginPath();
        ctx.arc(x + sway, y - 30, 26, 0, Math.PI * 2);
        ctx.arc(x - 16 + sway, y - 18, 17, 0, Math.PI * 2);
        ctx.arc(x + 16 + sway, y - 18, 17, 0, Math.PI * 2);
        ctx.fill();
      }
      if (node.depleted) {
        ctx.fillStyle = PALETTE.oakTrunk;
        ctx.beginPath();
        ctx.ellipse(x, y + 2, 12, 5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (node.kind === 'rock') {
      ctx.fillStyle = node.depleted ? PALETTE.rockDark : PALETTE.rock;
      ctx.beginPath();
      ctx.moveTo(x - 20, y + 8);
      ctx.lineTo(x - 12, y - 16);
      ctx.lineTo(x + 8, y - 20);
      ctx.lineTo(x + 20, y + 2);
      ctx.lineTo(x + 12, y + 10);
      ctx.lineTo(x - 12, y + 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.moveTo(x - 12, y - 16);
      ctx.lineTo(x + 8, y - 20);
      ctx.lineTo(x + 2, y - 4);
      ctx.closePath();
      ctx.fill();
    } else if (node.kind === 'bush') {
      if (!node.depleted) {
        ctx.fillStyle = '#3f6a2e';
        ctx.beginPath();
        ctx.arc(x, y - 6, 18, 0, Math.PI * 2);
        ctx.arc(x - 12, y + 2, 12, 0, Math.PI * 2);
        ctx.arc(x + 12, y + 2, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = PALETTE.berry;
        for (let i = 0; i < 5; i += 1) {
          const a = hash2(node.x | 0, i) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(x + Math.cos(a) * 12, y - 6 + Math.sin(a) * 9, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.strokeStyle = '#3f6a2e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x - 14, y + 6);
        ctx.lineTo(x - 4, y - 12);
        ctx.moveTo(x + 2, y + 6);
        ctx.lineTo(x + 10, y - 10);
        ctx.moveTo(x + 14, y + 6);
        ctx.lineTo(x + 16, y - 6);
        ctx.stroke();
      }
    } else {
      // Grass tuft: a few blades, or a cut stump when gathered.
      ctx.strokeStyle = node.depleted ? '#6a7a4a' : '#8fb45e';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = -2; i <= 2; i += 1) {
        ctx.moveTo(x + i * 5, y + 4);
        ctx.lineTo(x + i * 6, y - (node.depleted ? 4 : 12 - Math.abs(i) * 2));
      }
      ctx.stroke();
    }
    if (!node.depleted && node.hp < node.maxHp) {
      ctx.fillStyle = 'rgba(12,14,10,0.7)';
      ctx.fillRect(x - 18, y - 52, 36, 5);
      ctx.fillStyle = '#e8b34b';
      ctx.fillRect(x - 17, y - 51, 34 * (node.hp / node.maxHp), 3);
    }
  }

  function drawStructure(s, now) {
    const { x, y } = s;
    if (s.kind === 'campfire') {
      ctx.fillStyle = '#6f6f77';
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * 20, y + Math.sin(a) * 12, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#5a3a22';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x - 14, y - 4);
      ctx.lineTo(x + 14, y + 4);
      ctx.moveTo(x + 14, y - 4);
      ctx.lineTo(x - 14, y + 4);
      ctx.stroke();
      const flick = Math.sin(now * 11) * 3 + Math.sin(now * 23) * 2;
      ctx.fillStyle = PALETTE.fire;
      ctx.beginPath();
      ctx.moveTo(x - 11, y + 2);
      ctx.quadraticCurveTo(x - 8, y - 22 - flick, x, y - 30 - flick);
      ctx.quadraticCurveTo(x + 8, y - 22 - flick, x + 11, y + 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.fireCore;
      ctx.beginPath();
      ctx.moveTo(x - 6, y + 2);
      ctx.quadraticCurveTo(x - 4, y - 14 - flick * 0.6, x, y - 19 - flick * 0.6);
      ctx.quadraticCurveTo(x + 4, y - 14 - flick * 0.6, x + 6, y + 2);
      ctx.closePath();
      ctx.fill();
    } else if (s.kind === 'wall') {
      ctx.fillStyle = '#7a5a34';
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x + i * 11 - 5, y + 12);
        ctx.lineTo(x + i * 11, y - 16 - (i % 2) * 3);
        ctx.lineTo(x + i * 11 + 5, y + 12);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = '#5a3f22';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - 26, y + 2);
      ctx.lineTo(x + 26, y + 2);
      ctx.stroke();
    } else {
      // Lean-to: a slanted roof of woven branches on two posts.
      ctx.strokeStyle = '#5a3f22';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x - 26, y + 10);
      ctx.lineTo(x - 26, y - 18);
      ctx.moveTo(x + 26, y + 10);
      ctx.lineTo(x + 26, y - 18);
      ctx.stroke();
      ctx.fillStyle = '#8a6b46';
      ctx.beginPath();
      ctx.moveTo(x - 32, y - 16);
      ctx.lineTo(x + 32, y - 16);
      ctx.lineTo(x + 24, y + 12);
      ctx.lineTo(x - 24, y + 12);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#6f5638';
      ctx.lineWidth = 2;
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x + i * 12 - 6, y - 16);
        ctx.lineTo(x + i * 12 - 3, y + 12);
        ctx.stroke();
      }
      ctx.fillStyle = '#3f6a2e';
      ctx.beginPath();
      ctx.ellipse(x, y + 12, 16, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawWolf(wolf, now) {
    const bob = Math.sin(now * 10 + wolf.x) * 2;
    ctx.globalAlpha = Math.max(0, wolf.fade);
    ctx.fillStyle = wolf.hurtT > 0 ? '#6a5560' : PALETTE.wolf;
    // Body, head, ears, tail.
    ctx.beginPath();
    ctx.ellipse(wolf.x, wolf.y + bob, 22, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    const facing = wolf.x < 1200 ? 1 : -1;
    ctx.beginPath();
    ctx.arc(wolf.x + facing * 20, wolf.y - 8 + bob, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(wolf.x + facing * 14, wolf.y - 16 + bob);
    ctx.lineTo(wolf.x + facing * 18, wolf.y - 26 + bob);
    ctx.lineTo(wolf.x + facing * 24, wolf.y - 15 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(wolf.x - facing * 20, wolf.y + bob);
    ctx.quadraticCurveTo(wolf.x - facing * 34, wolf.y - 8 + bob, wolf.x - facing * 30, wolf.y - 16 + bob);
    ctx.quadraticCurveTo(wolf.x - facing * 24, wolf.y - 6 + bob, wolf.x - facing * 20, wolf.y + bob);
    ctx.fill();
    // Legs.
    ctx.strokeStyle = PALETTE.wolf;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(wolf.x - 12, wolf.y + 8);
    ctx.lineTo(wolf.x - 12, wolf.y + 18 + bob * 0.5);
    ctx.moveTo(wolf.x + 12, wolf.y + 8);
    ctx.lineTo(wolf.x + 12, wolf.y + 18 - bob * 0.5);
    ctx.stroke();
    // Glowing eyes — the thing you see first in the dark.
    ctx.fillStyle = PALETTE.wolfEye;
    ctx.beginPath();
    ctx.arc(wolf.x + facing * 23, wolf.y - 10 + bob, 2.2, 0, Math.PI * 2);
    ctx.arc(wolf.x + facing * 17, wolf.y - 10 + bob, 2.2, 0, Math.PI * 2);
    ctx.fill();
    if (wolf.hp < 3) {
      ctx.fillStyle = 'rgba(12,14,10,0.7)';
      ctx.fillRect(wolf.x - 16, wolf.y - 34, 32, 4);
      ctx.fillStyle = PALETTE.danger;
      ctx.fillRect(wolf.x - 15, wolf.y - 33, 30 * (wolf.hp / 3), 2);
    }
    ctx.globalAlpha = 1;
  }

  function drawPlayer(p, now, hasTorch) {
    const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * 3 : Math.sin(now * 2) * 1;
    const x = p.x;
    const y = p.y - bob;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 14, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cloak body.
    ctx.fillStyle = p.hurtCd > 0 && Math.floor(now * 12) % 2 === 0 ? '#c96a5a' : PALETTE.playerCloak;
    ctx.beginPath();
    ctx.moveTo(x - 13, y + 14);
    ctx.quadraticCurveTo(x - 15, y - 4, x, y - 8);
    ctx.quadraticCurveTo(x + 15, y - 4, x + 13, y + 14);
    ctx.closePath();
    ctx.fill();
    // Head and hair.
    ctx.fillStyle = '#e8c39a';
    ctx.beginPath();
    ctx.arc(x, y - 14, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a3220';
    ctx.beginPath();
    ctx.arc(x, y - 17, 9, Math.PI, Math.PI * 2);
    ctx.fill();
    // Eyes look where the player faces.
    ctx.fillStyle = '#20241f';
    ctx.beginPath();
    ctx.arc(x + p.faceX * 3 - 3, y - 14 + p.faceY * 2, 1.4, 0, Math.PI * 2);
    ctx.arc(x + p.faceX * 3 + 3, y - 14 + p.faceY * 2, 1.4, 0, Math.PI * 2);
    ctx.fill();
    // Hatchet in hand, raised while swinging.
    const swing = p.swingT > 0 ? (0.22 - p.swingT) / 0.22 : 0;
    const armAngle = Math.atan2(p.faceY, p.faceX) - (swing > 0 ? (1 - swing) * 1.4 : 0);
    const hx = x + Math.cos(armAngle) * 16;
    const hy = y + Math.sin(armAngle) * 12;
    ctx.strokeStyle = '#6b4a2c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + p.faceX * 8, y + 2);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    ctx.fillStyle = '#b9c4cc';
    ctx.beginPath();
    ctx.arc(hx + Math.cos(armAngle) * 5, hy + Math.sin(armAngle) * 4, 5, 0, Math.PI * 2);
    ctx.fill();
    // Torch flame when one is carried.
    if (hasTorch) {
      const fx = x - p.faceX * 14;
      const fy = y - 6;
      ctx.fillStyle = PALETTE.fire;
      ctx.beginPath();
      ctx.moveTo(fx - 4, fy);
      ctx.quadraticCurveTo(fx, fy - 12 - Math.sin(now * 13) * 2, fx + 4, fy);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawItemIcon(item, x, y, size) {
    const s = size;
    const cx = x + s / 2;
    const cy = y + s / 2;
    if (item === 'wood') {
      ctx.fillStyle = '#8a6b46';
      ctx.fillRect(cx - 11, cy - 5, 22, 10);
      ctx.fillStyle = '#6f5638';
      ctx.fillRect(cx - 11, cy - 5, 4, 10);
      ctx.fillStyle = '#d8c49a';
      ctx.beginPath();
      ctx.arc(cx + 11, cy, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (item === 'stone') {
      ctx.fillStyle = PALETTE.rock;
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy + 6);
      ctx.lineTo(cx - 5, cy - 8);
      ctx.lineTo(cx + 7, cy - 7);
      ctx.lineTo(cx + 10, cy + 5);
      ctx.closePath();
      ctx.fill();
    } else if (item === 'fiber') {
      ctx.strokeStyle = '#8fb45e';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = -2; i <= 2; i += 1) {
        ctx.moveTo(cx + i * 5, cy + 8);
        ctx.lineTo(cx + i * 6, cy - 8);
      }
      ctx.stroke();
    } else if (item === 'berries') {
      ctx.fillStyle = PALETTE.berry;
      for (const [ox, oy] of [[-5, -2], [5, -3], [0, 5]]) {
        ctx.beginPath();
        ctx.arc(cx + ox, cy + oy, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (item === 'rawmeat') {
      ctx.fillStyle = '#c96a5a';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 11, 7, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2ead8';
      ctx.beginPath();
      ctx.arc(cx + 9, cy - 5, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (item === 'berryroast') {
      ctx.strokeStyle = '#8a6b46';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy + 8);
      ctx.lineTo(cx + 12, cy - 8);
      ctx.stroke();
      ctx.fillStyle = PALETTE.berry;
      for (const [ox, oy] of [[-4, 2], [3, -2], [8, -6]]) {
        ctx.beginPath();
        ctx.arc(cx + ox, cy + oy, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (item === 'roastmeat') {
      ctx.fillStyle = '#a04a34';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 11, 7, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8b34b';
      ctx.beginPath();
      ctx.arc(cx - 4, cy - 3, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (item === 'wrap') {
      ctx.fillStyle = '#e8e0c8';
      ctx.fillRect(cx - 11, cy - 6, 22, 12);
      ctx.strokeStyle = '#7d9a52';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 11, cy);
      ctx.lineTo(cx + 11, cy);
      ctx.stroke();
    } else if (item === 'torch') {
      ctx.strokeStyle = '#6b4a2c';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 10);
      ctx.lineTo(cx, cy - 2);
      ctx.stroke();
      ctx.fillStyle = PALETTE.fire;
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy - 2);
      ctx.quadraticCurveTo(cx, cy - 16, cx + 5, cy - 2);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawHUD(state, ui, now) {
    const phase = phaseOf(state.time);
    // Top-left: the three needs.
    const px = 14;
    bar(ctx, px, 14, 230, 20, state.health / NEEDS.maxHealth, state.health < 30 ? PALETTE.danger : '#c96a5a', 'HEALTH', `${Math.ceil(state.health)}`);
    bar(ctx, px, 38, 230, 20, state.hunger / NEEDS.maxHunger, '#e8b34b', 'HUNGER', `${Math.ceil(state.hunger)}`);
    bar(ctx, px, 62, 230, 20, state.warmth / NEEDS.maxWarmth, '#e87a4b', 'WARMTH', `${Math.ceil(state.warmth)}`);

    // Top-centre: the day clock.
    const cx = viewW / 2;
    ctx.fillStyle = 'rgba(12, 14, 10, 0.72)';
    roundRect(ctx, cx - 120, 12, 240, 52, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`Day ${state.day} — ${phase[0].toUpperCase()}${phase.slice(1)}`, cx, 28);
    // Sun/moon arc across the clock.
    const frac = state.time / 240;
    const ax = cx - 100 + frac * 200;
    const ay = 56 - Math.sin(frac * Math.PI) * 14;
    ctx.strokeStyle = 'rgba(242, 234, 216, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 100, 56);
    ctx.quadraticCurveTo(cx, 28, cx + 100, 56);
    ctx.stroke();
    if (phase === 'night' || phase === 'dusk') {
      ctx.fillStyle = '#e8e4d0';
      ctx.beginPath();
      ctx.arc(ax, ay, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(12,14,10,0.85)';
      ctx.beginPath();
      ctx.arc(ax + 3, ay - 2, 6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#ffd34d';
      ctx.beginPath();
      ctx.arc(ax, ay, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    if (state.weather.kind === 'rain') {
      ctx.fillStyle = '#9fc4e8';
      ctx.font = `11px ${FONT}`;
      ctx.fillText('Rain', cx + 88, 28);
    }

    // Top-right: the goal and the tally.
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillText(`Survive ${NIGHTS_TO_WIN} nights`, viewW - 14, 24);
    ctx.font = `12px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`Wolves down: ${state.score.wolvesDown}   Gathered: ${state.score.gathered}   Built: ${state.score.built}`, viewW - 14, 44);
    if (ui.best > 0) {
      ctx.fillText(`Best: ${ui.best} night${ui.best === 1 ? '' : 's'}`, viewW - 14, 62);
    }

    // Toasts under the clock.
    ctx.textAlign = 'center';
    state.toasts.forEach((t, i) => {
      const alpha = t.t > 3.5 ? Math.max(0, 1 - (t.t - 3.5)) : 1;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(12, 14, 10, 0.72)';
      const w = ctx.measureText(t.text).width + 24;
      roundRect(ctx, cx - w / 2, 74 + i * 26, w, 22, 6);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `13px ${FONT}`;
      ctx.fillText(t.text, cx, 85 + i * 26);
      ctx.globalAlpha = 1;
    });

    // Hotbar.
    const slots = hotbarRects(viewW, viewH);
    for (const slot of slots) {
      const count = state.inventory[slot.item] ?? 0;
      const selected = ui.selected === slot.index;
      ctx.fillStyle = selected ? 'rgba(232, 179, 75, 0.35)' : 'rgba(12, 14, 10, 0.72)';
      roundRect(ctx, slot.x, slot.y, slot.w, slot.h, 7);
      ctx.fill();
      ctx.strokeStyle = selected ? '#ffd34d' : PALETTE.hudEdge;
      ctx.lineWidth = selected ? 2.5 : 1.5;
      roundRect(ctx, slot.x, slot.y, slot.w, slot.h, 7);
      ctx.stroke();
      ctx.globalAlpha = count > 0 ? 1 : 0.35;
      drawItemIcon(slot.item, slot.x + 6, slot.y + 4, 44);
      ctx.globalAlpha = 1;
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 13px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(String(count), slot.x + slot.w - 5, slot.y + slot.h - 6);
      ctx.font = `10px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.textAlign = 'left';
      ctx.fillText(String(slot.index + 1), slot.x + 5, slot.y + 12);
    }
    // Hint lines, under the needs bars on the left.
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('WASD move · Click to swing & gather', 14, 100);
    ctx.fillText('B build · C craft · E sleep · Q eat · P pause · M mute', 14, 118);

    // Build menu.
    if (ui.buildOpen) {
      ctx.fillStyle = 'rgba(12, 14, 10, 0.85)';
      roundRect(ctx, viewW - 250, 84, 236, 34, 8);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 13px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText('BUILD — click the vale to place', viewW - 238, 101);
      for (const r of buildMenuRects(viewW)) {
        const def = BUILD[r.kind];
        const afford = Object.entries(def.cost).every(([item, n]) => (state.inventory[item] ?? 0) >= n);
        ctx.fillStyle = ui.buildSelected === r.kind ? 'rgba(232, 179, 75, 0.3)' : 'rgba(12, 14, 10, 0.72)';
        roundRect(ctx, r.x, r.y, r.w, r.h, 7);
        ctx.fill();
        ctx.strokeStyle = ui.buildSelected === r.kind ? '#ffd34d' : PALETTE.hudEdge;
        ctx.lineWidth = 1.5;
        roundRect(ctx, r.x, r.y, r.w, r.h, 7);
        ctx.stroke();
        ctx.fillStyle = afford ? PALETTE.text : PALETTE.danger;
        ctx.font = `bold 13px ${FONT}`;
        ctx.fillText(def.name, r.x + 10, r.y + 18);
        ctx.fillStyle = PALETTE.muted;
        ctx.font = `11px ${FONT}`;
        ctx.fillText(Object.entries(def.cost).map(([i, n]) => `${n} ${i}`).join(' + '), r.x + 10, r.y + 37);
        ctx.fillText(def.blurb, r.x + 10, r.y + 48);
      }
    }
    // Craft menu.
    if (ui.craftOpen) {
      ctx.fillStyle = 'rgba(12, 14, 10, 0.85)';
      roundRect(ctx, viewW - 250, 84, 236, 34, 8);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 13px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText('CRAFT — click a recipe to make it', viewW - 238, 101);
      for (const r of craftMenuRects(viewW)) {
        const recipe = RECIPES[r.id];
        const afford = Object.entries(recipe.cost).every(([item, n]) => (state.inventory[item] ?? 0) >= n);
        const nearFire = !recipe.needsFire || worldNearFire(state);
        ctx.fillStyle = 'rgba(12, 14, 10, 0.72)';
        roundRect(ctx, r.x, r.y, r.w, r.h, 7);
        ctx.fill();
        ctx.strokeStyle = PALETTE.hudEdge;
        ctx.lineWidth = 1.5;
        roundRect(ctx, r.x, r.y, r.w, r.h, 7);
        ctx.stroke();
        ctx.fillStyle = afford && nearFire ? PALETTE.text : PALETTE.danger;
        ctx.font = `bold 13px ${FONT}`;
        ctx.fillText(recipe.name, r.x + 10, r.y + 18);
        ctx.fillStyle = PALETTE.muted;
        ctx.font = `11px ${FONT}`;
        const need = recipe.needsFire && !nearFire ? ' · needs campfire' : '';
        ctx.fillText(`${Object.entries(recipe.cost).map(([i, n]) => `${n} ${i}`).join(' + ')} → ${ITEM_LABELS[Object.keys(recipe.gives)[0]]}${need}`, r.x + 10, r.y + 37);
      }
    }
  }

  function worldNearFire(state) {
    // The craft panel only needs to know whether cooking is possible right now.
    return state.structures.some((s) => s.kind === 'campfire' && Math.hypot(s.x - state.player.x, s.y - state.player.y) < 300);
  }

  function drawGhost(ui) {
    const ghost = ui.ghost;
    if (!ghost) return;
    const def = BUILD[ghost.kind];
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = ghost.valid ? '#7fc76a' : '#e5534b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ghost.x, ghost.y, def.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = ghost.valid ? 'rgba(127, 199, 106, 0.2)' : 'rgba(229, 83, 75, 0.2)';
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = ghost.valid ? PALETTE.good : PALETTE.danger;
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(ghost.valid ? `${def.name} — click to place` : 'Cannot build here', ghost.x, ghost.y - def.radius - 10);
  }

  function drawLighting(state, now) {
    const daylight = daylightFactor(state.time);
    const darkness = (1 - daylight) * 0.78;
    if (darkness <= 0.02 && state.weather.kind !== 'rain') return;
    const lctx = lightCanvas.getContext('2d');
    lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, viewW, viewH);
    lctx.fillStyle = `rgba(8, 10, 26, ${darkness})`;
    lctx.fillRect(0, 0, viewW, viewH);
    // Punch light holes where the player, the fires and the torch shine.
    lctx.globalCompositeOperation = 'destination-out';
    const holes = [];
    holes.push({ x: state.player.x - camera.x, y: state.player.y - camera.y, r: state.inventory.torch > 0 ? 190 : 130 });
    for (const s of state.structures) {
      if (s.kind === 'campfire') holes.push({ x: s.x - camera.x, y: s.y - camera.y, r: BUILD.campfire.lightRadius * (state.weather.kind === 'rain' ? 0.85 : 1) });
      if (s.kind === 'shelter') holes.push({ x: s.x - camera.x, y: s.y - camera.y, r: 90 });
    }
    for (const h of holes) {
      const grad = lctx.createRadialGradient(h.x, h.y, 10, h.x, h.y, h.r);
      grad.addColorStop(0, 'rgba(0,0,0,0.95)');
      grad.addColorStop(0.6, 'rgba(0,0,0,0.55)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = grad;
      lctx.beginPath();
      lctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
      lctx.fill();
    }
    ctx.drawImage(lightCanvas, 0, 0, viewW, viewH);
    // Warm glow spilling from each fire.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of state.structures) {
      if (s.kind !== 'campfire') continue;
      const sx = s.x - camera.x;
      const sy = s.y - camera.y;
      const flick = 0.1 + Math.sin(now * 9) * 0.02;
      const grad = ctx.createRadialGradient(sx, sy, 8, sx, sy, 150);
      grad.addColorStop(0, `rgba(255, 154, 46, ${flick + 0.08})`);
      grad.addColorStop(1, 'rgba(255, 154, 46, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sx, sy, 150, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWeather(state, now) {
    if (state.weather.kind !== 'rain') return;
    ctx.strokeStyle = 'rgba(160, 190, 220, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 90; i += 1) {
      const rx = (hash2(i, Math.floor(now * 7)) * (viewW + 40) + now * 160) % (viewW + 40) - 20;
      const ry = (hash2(i, Math.floor(now * 7) + 500) * (viewH + 40) + now * 420) % (viewH + 40) - 20;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 6, ry + 16);
    }
    ctx.stroke();
  }

  function drawScreenText(state, ui, screen) {
    ctx.fillStyle = 'rgba(8, 10, 14, 0.62)';
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = '#ffd34d';
      ctx.font = `bold 54px ${FONT}`;
      ctx.fillText('BRAMBLEWICK VALE', viewW / 2, viewH / 2 - 130);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `20px ${FONT}`;
      ctx.fillText('A survival game in a valley that gets dark, cold and hungry', viewW / 2, viewH / 2 - 88);
      ctx.font = `15px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(`Gather wood, stone, fiber and berries by day. Build a campfire before night.`, viewW / 2, viewH / 2 - 48);
      ctx.fillText(`Gloomwolves hunt after dark — your hatchet, your fire and your walls are all you have.`, viewW / 2, viewH / 2 - 26);
      ctx.fillText(`Survive ${NIGHTS_TO_WIN} nights to win the vale.`, viewW / 2, viewH / 2 - 4);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 16px ${FONT}`;
      ctx.fillText('Click or press Enter to begin', viewW / 2, viewH / 2 + 44);
      ctx.font = `13px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('WASD / arrows move · mouse swings the hatchet · B build · C craft · E sleep · Q eat · P pause', viewW / 2, viewH / 2 + 84);
      if (ui.best > 0) ctx.fillText(`Best run: ${ui.best} night${ui.best === 1 ? '' : 's'} survived`, viewW / 2, viewH / 2 + 108);
    } else if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 40px ${FONT}`;
      ctx.fillText('Paused', viewW / 2, viewH / 2 - 20);
      ctx.font = `16px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('Press P or Esc to keep surviving · M to mute', viewW / 2, viewH / 2 + 18);
    } else if (screen === SCREEN_OVER) {
      ctx.fillStyle = PALETTE.danger;
      ctx.font = `bold 44px ${FONT}`;
      ctx.fillText('The vale claims another', viewW / 2, viewH / 2 - 70);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `18px ${FONT}`;
      ctx.fillText(`You survived ${state.day - 1} night${state.day - 1 === 1 ? '' : 's'} · ${state.score.wolvesDown} wolves down · ${state.score.gathered} things gathered`, viewW / 2, viewH / 2 - 22);
      ctx.font = `15px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('Press R to try again', viewW / 2, viewH / 2 + 18);
    } else if (screen === SCREEN_WIN) {
      ctx.fillStyle = '#ffd34d';
      ctx.font = `bold 44px ${FONT}`;
      ctx.fillText('The Vale Is Yours', viewW / 2, viewH / 2 - 70);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `18px ${FONT}`;
      ctx.fillText(`Five nights survived · ${state.score.wolvesDown} wolves down · ${state.score.built} things built`, viewW / 2, viewH / 2 - 22);
      ctx.font = `15px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('Press R to play again', viewW / 2, viewH / 2 + 18);
    }
  }

  function draw(state, ui, now) {
    resize();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintGround(state);
    // Camera follows the player, clamped to the vale.
    camera.x = Math.max(0, Math.min(WORLD.width - viewW, state.player.x - viewW / 2));
    camera.y = Math.max(0, Math.min(WORLD.height - viewH, state.player.y - viewH / 2));
    ctx.fillStyle = '#20241f';
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.save();
    ctx.translate(-camera.x, -camera.y);
    ctx.drawImage(groundCanvas, 0, 0);
    // Draw everything in depth order: lower on the screen draws later.
    const drawables = [];
    for (const node of state.nodes) drawables.push({ y: node.y, draw: () => drawNode(node, now) });
    for (const s of state.structures) drawables.push({ y: s.y, draw: () => drawStructure(s, now) });
    for (const wolf of state.wolves) drawables.push({ y: wolf.y, draw: () => drawWolf(wolf, now) });
    drawables.push({ y: state.player.y, draw: () => drawPlayer(state.player, now, state.inventory.torch > 0) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.draw();
    // Particles and floating text.
    for (const pt of state.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.font = `bold 14px ${FONT}`;
    for (const f of state.floaters) {
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    drawGhost(ui);
    ctx.restore();
    drawLighting(state, now);
    drawWeather(state, now);
    drawHUD(state, ui, now);
    if (ui.screen !== SCREEN_PLAY) drawScreenText(state, ui, ui.screen);
  }

  return {
    draw,
    resize,
    screenToWorld(sx, sy) {
      return { x: sx + camera.x, y: sy + camera.y };
    },
  };
}
