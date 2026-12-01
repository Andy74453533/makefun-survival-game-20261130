// The vale itself: terrain, the player, gatherable nodes, structures, wolves,
// the day-night clock, hunger and warmth, crafting and building. Pure logic —
// no canvas, no DOM — so the same step runs the live game and the staged
// screenshot scenes. All randomness comes from the world's seeded generator.

import { BUILD, CONSUMABLES, DAY_LENGTH, ITEMS, NEEDS, NIGHTS_TO_WIN, NODE, PHASES, PLAYER, POND, RECIPES, WOLF, WORLD } from './config.js';
import { createRandom } from './random.js';

export const EVENT_CHOP = 'chop';
export const EVENT_ROCK = 'rock';
export const EVENT_PICK = 'pick';
export const EVENT_BUILD = 'build';
export const EVENT_CRAFT = 'craft';
export const EVENT_EAT = 'eat';
export const EVENT_HURT = 'hurt';
export const EVENT_WOLF_DIE = 'wolf-die';
export const EVENT_WOLF_HOWL = 'wolf-howl';
export const EVENT_DAWN = 'dawn';
export const EVENT_NIGHT = 'night';
export const EVENT_SLEEP = 'sleep';
export const EVENT_WIN = 'win';
export const EVENT_LOSE = 'lose';
export const EVENT_ERROR = 'error';

const SPAWN = { x: 1200, y: 860 };

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function inPond(x, y) {
  const dx = (x - POND.x) / POND.rx;
  const dy = (y - POND.y) / POND.ry;
  return dx * dx + dy * dy < 1;
}

/** Which part of the day the clock is in: dawn, day, dusk or night. */
export function phaseOf(time) {
  if (time < PHASES.dawn) return 'dawn';
  if (time < PHASES.dawn + PHASES.day) return 'day';
  if (time < PHASES.dawn + PHASES.day + PHASES.dusk) return 'dusk';
  return 'night';
}

/** 1 in full daylight, 0 in the depth of night — drives the light overlay. */
export function daylightFactor(time) {
  const phase = phaseOf(time);
  if (phase === 'day') return 1;
  if (phase === 'night') return 0;
  if (phase === 'dawn') return 0.35 + 0.65 * (time / PHASES.dawn);
  const duskStart = PHASES.dawn + PHASES.day;
  return 1 - (time - duskStart) / PHASES.dusk;
}

export function createWorld(seed) {
  const rng = createRandom(seed);
  const state = {
    rng,
    day: 1,
    time: 8,
    health: NEEDS.maxHealth,
    hunger: NEEDS.maxHunger,
    warmth: NEEDS.maxWarmth,
    inventory: { wood: 0, stone: 0, fiber: 0, berries: 0, rawmeat: 0, berryroast: 0, roastmeat: 0, wrap: 0, torch: 0 },
    selected: 0,
    player: { x: SPAWN.x, y: SPAWN.y, faceX: 0, faceY: -1, swingCd: 0, hurtCd: 0, walkPhase: 0, moving: false, swingT: 0 },
    nodes: [],
    structures: [],
    wolves: [],
    particles: [],
    floaters: [],
    toasts: [],
    weather: { kind: 'clear', t: 40, nextIn: 40 },
    nightWolvesSpawned: 0,
    wolfTimer: 0,
    score: { gathered: 0, wolvesDown: 0, built: 0, cooked: 0 },
    over: false,
    won: false,
    events: [],
  };

  function scatterNodes() {
    const place = (kind, count, minR, maxR) => {
      let placed = 0;
      let guard = 0;
      while (placed < count && guard < count * 40) {
        guard += 1;
        const x = state.rng.range(90, WORLD.width - 90);
        const y = state.rng.range(90, WORLD.height - 90);
        if (inPond(x, y)) continue;
        if (dist(x, y, SPAWN.x, SPAWN.y) < 190) continue;
        if (state.nodes.some((n) => dist(x, y, n.x, n.y) < 95)) continue;
        const def = NODE[kind];
        state.nodes.push({
          kind, x, y,
          radius: def.radius * state.rng.range(0.85, 1.2),
          hp: def.hits, maxHp: def.hits,
          depleted: false, regrowT: 0,
          variant: state.rng.int(0, 2),
          sway: state.rng.range(0, Math.PI * 2),
        });
        placed += 1;
      }
    };
    place('tree', 95);
    place('rock', 42);
    place('bush', 34);
    place('grass', 55);
  }

  function scatterDecor() {
    state.flowers = [];
    state.pebbles = [];
    for (let i = 0; i < 70; i += 1) {
      const x = state.rng.range(60, WORLD.width - 60);
      const y = state.rng.range(60, WORLD.height - 60);
      if (inPond(x, y)) continue;
      state.flowers.push({ x, y, color: state.rng.pick(['#e8a0b4', '#f2d16b', '#c9a0e8', '#f2f2f2']) });
    }
    for (let i = 0; i < 60; i += 1) {
      const x = state.rng.range(60, WORLD.width - 60);
      const y = state.rng.range(60, WORLD.height - 60);
      if (inPond(x, y)) continue;
      state.pebbles.push({ x, y, r: state.rng.range(2, 5) });
    }
  }

  function toast(text) {
    state.toasts.push({ text, t: 0 });
    if (state.toasts.length > 4) state.toasts.shift();
  }

  function floater(x, y, text, color) {
    state.floaters.push({ x, y, text, color, life: 1.4 });
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const a = state.rng.range(0, Math.PI * 2);
      const s = state.rng.range(speed * 0.3, speed);
      state.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: state.rng.range(0.3, 0.7), maxLife: 0.7, color, size: state.rng.range(2, 4.5), kind: 'spark' });
    }
  }

  function addItems(yieldMap) {
    const parts = [];
    for (const [item, count] of Object.entries(yieldMap)) {
      state.inventory[item] = (state.inventory[item] ?? 0) + count;
      parts.push(`+${count} ${item}`);
    }
    return parts.join(', ');
  }

  function nearestNode(kind, x, y, maxDist = 900) {
    let best = null;
    let bestD = maxDist;
    for (const node of state.nodes) {
      if (node.kind !== kind || node.depleted) continue;
      const d = dist(x, y, node.x, node.y);
      if (d < bestD) { bestD = d; best = node; }
    }
    return best;
  }

  function nearestCampfire(x, y, maxDist = 300) {
    let best = null;
    let bestD = maxDist;
    for (const s of state.structures) {
      if (s.kind !== 'campfire') continue;
      const d = dist(x, y, s.x, s.y);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  function nearestShelter(x, y, maxDist = 120) {
    for (const s of state.structures) {
      if (s.kind === 'shelter' && dist(x, y, s.x, s.y) < maxDist) return s;
    }
    return null;
  }

  function nearFireWarmth(x, y) {
    if (state.inventory.torch > 0) return true;
    for (const s of state.structures) {
      if (s.kind === 'campfire' && dist(x, y, s.x, s.y) < BUILD.campfire.warmthRadius) return true;
      if (s.kind === 'shelter' && dist(x, y, s.x, s.y) < BUILD.shelter.warmthRadius) return true;
    }
    return false;
  }

  function canAfford(cost) {
    return Object.entries(cost).every(([item, n]) => (state.inventory[item] ?? 0) >= n);
  }

  function pay(cost) {
    for (const [item, n] of Object.entries(cost)) state.inventory[item] -= n;
  }

  function canBuildAt(kind, x, y) {
    const def = BUILD[kind];
    if (!def) return false;
    if (x < 60 || x > WORLD.width - 60 || y < 60 || y > WORLD.height - 60) return false;
    if (inPond(x, y)) return false;
    if (dist(x, y, state.player.x, state.player.y) > PLAYER.buildRange + 40) return false;
    if (state.nodes.some((n) => !n.depleted && dist(x, y, n.x, n.y) < n.radius + def.radius - 6)) return false;
    if (state.structures.some((s) => dist(x, y, s.x, s.y) < s.radius + def.radius - 4)) return false;
    return true;
  }

  function tryBuild(kind, x, y) {
    const def = BUILD[kind];
    if (!def) return false;
    if (!canAfford(def.cost)) {
      toast(`Need ${Object.entries(def.cost).map(([i, n]) => `${n} ${i}`).join(' + ')} for a ${def.name}.`);
      state.events.push(EVENT_ERROR);
      return false;
    }
    if (!canBuildAt(kind, x, y)) {
      toast('No room to build there.');
      state.events.push(EVENT_ERROR);
      return false;
    }
    pay(def.cost);
    const placed = { kind, x, y, radius: def.radius, hp: kind === 'wall' ? 4 : 99, lit: kind === 'campfire' };
    state.structures.push(placed);
    state.score.built += 1;
    burst(x, y, '#e8b34b', 10, 60);
    floater(x, y - 30, `${def.name} built!`, '#ffd34d');
    toast(`${def.name} built.`);
    state.events.push(EVENT_BUILD);
    return true;
  }

  function tryCraft(id) {
    const recipe = RECIPES[id];
    if (!recipe) return false;
    if (recipe.needsFire && !nearestCampfire(state.player.x, state.player.y, 300)) {
      toast('Cook that at a campfire.');
      state.events.push(EVENT_ERROR);
      return false;
    }
    if (!canAfford(recipe.cost)) {
      toast(`Need ${Object.entries(recipe.cost).map(([i, n]) => `${n} ${i}`).join(' + ')}.`);
      state.events.push(EVENT_ERROR);
      return false;
    }
    pay(recipe.cost);
    addItems(recipe.gives);
    if (recipe.needsFire) state.score.cooked += 1;
    floater(state.player.x, state.player.y - 34, `Crafted ${recipe.name}`, '#7fc76a');
    state.events.push(EVENT_CRAFT);
    return true;
  }

  function tryEat(item) {
    const food = CONSUMABLES[item];
    if (!food) return false;
    if ((state.inventory[item] ?? 0) <= 0) return false;
    state.inventory[item] -= 1;
    state.hunger = Math.min(NEEDS.maxHunger, state.hunger + food.hunger);
    state.health = Math.min(NEEDS.maxHealth, Math.max(0, state.health + food.health));
    floater(state.player.x, state.player.y - 34, food.label, '#7fc76a');
    state.events.push(EVENT_EAT);
    return true;
  }

  function spawnWolf() {
    const angle = state.rng.range(0, Math.PI * 2);
    const x = Math.max(60, Math.min(WORLD.width - 60, state.player.x + Math.cos(angle) * WOLF.spawnDistance));
    const y = Math.max(60, Math.min(WORLD.height - 60, state.player.y + Math.sin(angle) * WOLF.spawnDistance));
    const night = state.day;
    state.wolves.push({
      x, y,
      hp: WOLF.health,
      speed: Math.min(WOLF.maxSpeed, WOLF.speed + WOLF.speedPerNight * (night - 1)),
      attackCd: 0, hurtT: 0, fleeing: false, fade: 1,
      wobble: state.rng.range(0, Math.PI * 2),
    });
  }

  function spawnNightWolves() {
    const target = Math.min(7, 2 + state.day);
    for (let i = 0; i < target; i += 1) spawnWolf();
    state.nightWolvesSpawned = target;
    state.events.push(EVENT_WOLF_HOWL);
    toast('Howls in the dark — gloomwolves are coming!');
  }

  function damagePlayer(amount, fromX, fromY) {
    if (state.player.hurtCd > 0 || state.over || state.won) return;
    state.health -= amount;
    state.player.hurtCd = 0.9;
    const dx = state.player.x - fromX;
    const dy = state.player.y - fromY;
    const d = Math.hypot(dx, dy) || 1;
    state.player.x += (dx / d) * 26;
    state.player.y += (dy / d) * 26;
    floater(state.player.x, state.player.y - 34, `-${amount}`, '#e5534b');
    burst(state.player.x, state.player.y, '#e5534b', 8, 70);
    state.events.push(EVENT_HURT);
    if (state.health <= 0) {
      state.health = 0;
      state.over = true;
      state.events.push(EVENT_LOSE);
    }
  }

  function collideCircle(x, y, r) {
    // Push the circle out of solid nodes, structures and the pond; returns the fixed position.
    for (const node of state.nodes) {
      if (node.depleted) continue;
      const rr = r + node.radius * 0.85;
      const d = dist(x, y, node.x, node.y);
      if (d < rr && d > 0.001) {
        x = node.x + ((x - node.x) / d) * rr;
        y = node.y + ((y - node.y) / d) * rr;
      }
    }
    for (const s of state.structures) {
      const rr = r + s.radius * 0.85;
      const d = dist(x, y, s.x, s.y);
      if (d < rr && d > 0.001) {
        x = s.x + ((x - s.x) / d) * rr;
        y = s.y + ((y - s.y) / d) * rr;
      }
    }
    if (inPond(x, y)) {
      // Step back out along the pond's edge.
      const dx = (x - POND.x) / POND.rx;
      const dy = (y - POND.y) / POND.ry;
      const len = Math.hypot(dx, dy) || 1;
      x = POND.x + (dx / len) * (POND.rx + r);
      y = POND.y + (dy / len) * (POND.ry + r);
    }
    x = Math.max(30, Math.min(WORLD.width - 30, x));
    y = Math.max(30, Math.min(WORLD.height - 30, y));
    return { x, y };
  }

  function swing(aimX, aimY) {
    const p = state.player;
    p.swingCd = PLAYER.swingCooldown;
    p.swingT = 0.22;
    const dx = aimX - p.x;
    const dy = aimY - p.y;
    if (Math.hypot(dx, dy) > 4) {
      const len = Math.hypot(dx, dy);
      p.faceX = dx / len;
      p.faceY = dy / len;
    }
    let hitSomething = false;
    // Wolves first: the hatchet answers the threat before the trees.
    for (const wolf of state.wolves) {
      if (wolf.fade <= 0) continue;
      const d = dist(p.x, p.y, wolf.x, wolf.y);
      if (d > PLAYER.swingRange + WOLF.radius) continue;
      const ang = Math.atan2(wolf.y - p.y, wolf.x - p.x) - Math.atan2(p.faceY, p.faceX);
      const wrapped = Math.atan2(Math.sin(ang), Math.cos(ang));
      if (Math.abs(wrapped) > PLAYER.swingArc) continue;
      wolf.hp -= 1;
      wolf.hurtT = 0.25;
      const kd = Math.hypot(wolf.x - p.x, wolf.y - p.y) || 1;
      wolf.x += ((wolf.x - p.x) / kd) * 34;
      wolf.y += ((wolf.y - p.y) / kd) * 34;
      burst(wolf.x, wolf.y, '#c9b8a8', 8, 80);
      hitSomething = true;
      if (wolf.hp <= 0) {
        wolf.fade = 0;
        state.score.wolvesDown += 1;
        addItems({ rawmeat: 1 });
        floater(wolf.x, wolf.y - 20, '+1 Raw Meat', '#e8b34b');
        toast('Gloomwolf down — it left raw meat.');
        state.events.push(EVENT_WOLF_DIE);
      }
    }
    // Then the nearest gatherable node in the swing arc.
    let bestNode = null;
    let bestD = PLAYER.swingRange + 30;
    for (const node of state.nodes) {
      if (node.depleted) continue;
      const d = dist(p.x, p.y, node.x, node.y);
      if (d > bestD) continue;
      const ang = Math.atan2(node.y - p.y, node.x - p.x) - Math.atan2(p.faceY, p.faceX);
      if (Math.abs(Math.atan2(Math.sin(ang), Math.cos(ang))) > PLAYER.swingArc) continue;
      bestD = d;
      bestNode = node;
    }
    if (bestNode) {
      bestNode.hp -= 1;
      hitSomething = true;
      burst(bestNode.x, bestNode.y, '#f2ead8', 6, 60);
      if (bestNode.kind === 'tree') state.events.push(EVENT_CHOP);
      else if (bestNode.kind === 'rock') state.events.push(EVENT_ROCK);
      else state.events.push(EVENT_PICK);
      if (bestNode.hp <= 0) {
        bestNode.depleted = true;
        bestNode.regrowT = NODE[bestNode.kind].regrow;
        const got = addItems(NODE[bestNode.kind].yield);
        state.score.gathered += 1;
        floater(bestNode.x, bestNode.y - 30, got, '#7fc76a');
        state.events.push(EVENT_PICK);
      }
    }
    if (!hitSomething) state.events.push('swish');
  }

  function stepWolves(dt) {
    const phase = phaseOf(state.time);
    for (const wolf of state.wolves) {
      if (wolf.fade <= 0) continue;
      wolf.attackCd = Math.max(0, wolf.attackCd - dt);
      wolf.hurtT = Math.max(0, wolf.hurtT - dt);
      if (phase !== 'night') {
        // Dawn breaks the hunt: wolves melt back into the treeline.
        wolf.fleeing = true;
        wolf.fade -= dt / 3;
        const dx = wolf.x - state.player.x;
        const dy = wolf.y - state.player.y;
        const d = Math.hypot(dx, dy) || 1;
        wolf.x += (dx / d) * wolf.speed * 1.15 * dt;
        wolf.y += (dy / d) * wolf.speed * 1.15 * dt;
        continue;
      }
      wolf.wobble += dt * 2;
      const dx = state.player.x - wolf.x;
      const dy = state.player.y - wolf.y;
      const d = Math.hypot(dx, dy) || 1;
      // Wolves steer around walls and the pond instead of walking through.
      let mx = dx / d;
      let my = dy / d;
      mx += Math.cos(wolf.wobble) * 0.25;
      my += Math.sin(wolf.wobble) * 0.25;
      const ml = Math.hypot(mx, my) || 1;
      const nx = wolf.x + (mx / ml) * wolf.speed * dt;
      const ny = wolf.y + (my / ml) * wolf.speed * dt;
      const fixed = collideCircle(nx, ny, WOLF.radius);
      wolf.x = fixed.x;
      wolf.y = fixed.y;
      if (d < WOLF.attackRange + PLAYER.radius && wolf.attackCd <= 0) {
        wolf.attackCd = WOLF.attackCooldown;
        damagePlayer(WOLF.damage, wolf.x, wolf.y);
      }
    }
    state.wolves = state.wolves.filter((w) => w.fade > 0);
  }

  function stepNeeds(dt) {
    const phase = phaseOf(state.time);
    state.hunger = Math.max(0, state.hunger - NEEDS.hungerDrain * dt);
    const warm = nearFireWarmth(state.player.x, state.player.y);
    if (phase === 'night' && !warm) {
      state.warmth = Math.max(0, state.warmth - NEEDS.nightChill * dt);
    } else if (phase === 'night') {
      state.warmth = Math.min(NEEDS.maxWarmth, state.warmth + NEEDS.warmUp * 0.4 * dt);
    } else {
      state.warmth = Math.min(NEEDS.maxWarmth, state.warmth + NEEDS.warmUp * dt);
    }
    if (state.hunger <= 0 || state.warmth <= 0) {
      state.health -= NEEDS.exposureDamage * dt;
      if (state.health <= 0) {
        state.health = 0;
        state.over = true;
        state.events.push(EVENT_LOSE);
      }
    } else if (state.hunger > 50 && state.warmth > 40) {
      state.health = Math.min(NEEDS.maxHealth, state.health + NEEDS.healRate * dt);
    }
  }

  function step(input, dt) {
    state.events = [];
    if (state.over || state.won) {
      // The world rests; particles and floaters still settle.
      updateFx(dt);
      return state.events;
    }
    const prevPhase = phaseOf(state.time);
    state.time += dt;
    if (state.time >= DAY_LENGTH) {
      state.time -= DAY_LENGTH;
      state.day += 1;
      state.nightWolvesSpawned = 0;
      state.events.push(EVENT_DAWN);
      toast(`Day ${state.day} — the vale wakes.`);
      if (state.day > NIGHTS_TO_WIN) {
        state.won = true;
        state.events.push(EVENT_WIN);
        updateFx(dt);
        return state.events;
      }
    }
    const phase = phaseOf(state.time);
    if (prevPhase !== 'night' && phase === 'night') {
      state.events.push(EVENT_NIGHT);
      spawnNightWolves();
    }
    if (phase === 'night') {
      state.wolfTimer += dt;
      if (state.wolfTimer > 26 && state.wolves.length < Math.min(7, 2 + state.day)) {
        state.wolfTimer = 0;
        spawnWolf();
        state.events.push(EVENT_WOLF_HOWL);
      }
    }

    // Weather drifts on its own clock.
    state.weather.t -= dt;
    if (state.weather.t <= 0) {
      state.weather.kind = state.rng.next() < 0.35 ? 'rain' : 'clear';
      state.weather.t = state.rng.range(22, 48);
    }

    const p = state.player;
    p.swingCd = Math.max(0, p.swingCd - dt);
    p.hurtCd = Math.max(0, p.hurtCd - dt);
    p.swingT = Math.max(0, p.swingT - dt);

    // Movement: keyboard vector, or a click-to-move target from the mouse.
    let mx = input.moveX ?? 0;
    let my = input.moveY ?? 0;
    if (input.moveTarget) {
      const dx = input.moveTarget.x - p.x;
      const dy = input.moveTarget.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 12) { mx = dx / d; my = dy / d; } else { input.moveTarget = null; }
    }
    const mLen = Math.hypot(mx, my);
    p.moving = mLen > 0.01;
    if (p.moving) {
      const nx = p.x + (mx / (mLen || 1)) * PLAYER.speed * dt;
      const ny = p.y + (my / (mLen || 1)) * PLAYER.speed * dt;
      const fixed = collideCircle(nx, ny, PLAYER.radius);
      p.x = fixed.x;
      p.y = fixed.y;
      p.faceX = mx / (mLen || 1);
      p.faceY = my / (mLen || 1);
      p.walkPhase += dt * 9;
    }

    if (input.attack && p.swingCd <= 0) swing(input.attackX ?? p.x + p.faceX * 60, input.attackY ?? p.y + p.faceY * 60);
    if (input.buildKind) tryBuild(input.buildKind, input.buildX ?? p.x, input.buildY ?? p.y);
    if (input.craft) tryCraft(input.craft);
    if (input.eat) tryEat(input.eat);
    if (input.sleep) {
      const shelter = nearestShelter(p.x, p.y);
      if (shelter && (phase === 'night' || phase === 'dusk')) {
        state.time = 0;
        state.day += 1;
        state.hunger = Math.max(0, state.hunger - 25);
        state.health = Math.min(NEEDS.maxHealth, state.health + 30);
        state.warmth = NEEDS.maxWarmth;
        state.wolves = [];
        state.events.push(EVENT_SLEEP);
        state.events.push(EVENT_DAWN);
        toast(`Day ${state.day} — you slept through the dark.`);
        if (state.day > NIGHTS_TO_WIN) {
          state.won = true;
          state.events.push(EVENT_WIN);
        }
      } else if (shelter) {
        toast('Sleep when night comes.');
      } else {
        toast('Build a lean-to to sleep in.');
      }
    }

    // Nodes regrow on their own timers.
    for (const node of state.nodes) {
      if (node.depleted) {
        node.regrowT -= dt;
        if (node.regrowT <= 0) {
          node.depleted = false;
          node.hp = node.maxHp;
        }
      }
    }

    stepWolves(dt);
    stepNeeds(dt);

    // Campfire embers and drifting leaves, purely visual.
    for (const s of state.structures) {
      if (s.kind === 'campfire' && state.rng.next() < dt * 14) {
        state.particles.push({
          x: s.x + state.rng.range(-8, 8), y: s.y + state.rng.range(-6, 6),
          vx: state.rng.range(-6, 6), vy: state.rng.range(-38, -18),
          life: state.rng.range(0.5, 1.1), maxLife: 1.1,
          color: state.rng.pick(['#ff9a2e', '#ffd34d', '#ff6b2e']), size: state.rng.range(1.5, 3.5), kind: 'ember',
        });
      }
    }
    if (state.rng.next() < dt * 3) {
      state.particles.push({
        x: p.x + state.rng.range(-500, 500), y: p.y + state.rng.range(-360, 360),
        vx: state.rng.range(-14, 6), vy: state.rng.range(6, 18),
        life: state.rng.range(2, 4), maxLife: 4,
        color: state.rng.pick(['#7d9a52', '#c9a0e8', '#e8d8a0']), size: state.rng.range(2, 3.5), kind: 'leaf',
      });
    }

    updateFx(dt);
    return state.events;
  }

  function updateFx(dt) {
    for (const pt of state.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
    }
    state.particles = state.particles.filter((pt) => pt.life > 0);
    for (const f of state.floaters) {
      f.y -= 26 * dt;
      f.life -= dt;
    }
    state.floaters = state.floaters.filter((f) => f.life > 0);
    for (const t of state.toasts) t.t += dt;
    state.toasts = state.toasts.filter((t) => t.t < 4.5);
  }

  /** Reset the world to a fresh morning from the same seed. The API closures
      keep working because the state object itself is refilled, not replaced. */
  function reset() {
    const fresh = createWorld(seed).state;
    for (const key of Object.keys(state)) delete state[key];
    Object.assign(state, fresh);
  }

  scatterNodes();
  scatterDecor();

  return {
    state,
    step,
    reset,
    /** Call in a wolf pack at the usual hunting distance (the night scene's threat). */
    summonWolves(count) {
      for (let i = 0; i < count; i += 1) spawnWolf();
    },
    phaseOf: () => phaseOf(state.time),
    daylight: () => daylightFactor(state.time),
    nearestNode: (kind) => nearestNode(kind, state.player.x, state.player.y),
    nearestCampfire: () => nearestCampfire(state.player.x, state.player.y),
    nearestShelter: () => nearestShelter(state.player.x, state.player.y),
    canBuildAt,
    canAfford,
    toast,
    floater,
  };
}
