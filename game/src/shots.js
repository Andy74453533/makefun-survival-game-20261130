// The screenshot scenes behind ?shot=dawn|day|night|camp. Each one plays the
// real rules forward from a fresh world, steered by a small autopilot that
// gathers, builds and fights with the same input the player uses, so the
// frame is what a real game looks like and the same seed always gives the
// same frame. If the autopilot dies staging a long scene, the world is
// revived in place rather than showing a game-over screen.

import { BUILD, NEEDS, PHASES, PLAYER, STEP } from './config.js';
import { phaseOf } from './world.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';
const FIRE_SPOT = { x: 1200, y: 780 };
const WALL_SPOTS = [
  { x: 1200, y: 700 },
  { x: 1280, y: 780 },
  { x: 1120, y: 780 },
  { x: 1200, y: 860 },
];
const SHELTER_SPOT = { x: 1300, y: 900 };

/** Drive one fixed step with `input`, returning the world's events. */
function stepOnce(world, input) {
  return world.step(input, STEP);
}

function makeBot(world) {
  const state = world.state;
  let stuckT = 0;
  let lastX = state.player.x;
  let lastY = state.player.y;
  let detourT = 0;
  let detourAng = 0;

  function moveToward(x, y, range) {
    const dx = x - state.player.x;
    const dy = y - state.player.y;
    const d = Math.hypot(dx, dy);
    if (d <= range) return { moveX: 0, moveY: 0, arrived: true };
    return { moveX: dx / d, moveY: dy / d, arrived: false };
  }

  function nearestWolf(maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const wolf of state.wolves) {
      if (wolf.fade <= 0) continue;
      const d = Math.hypot(wolf.x - state.player.x, wolf.y - state.player.y);
      if (d < bestD) { bestD = d; best = wolf; }
    }
    return best;
  }

  /** One step of the bot against the current plan step. Returns true when the plan step is done. */
  function runPlanStep(plan, input) {
    const p = state.player;
    // Survival overrides, whatever the plan says.
    if (state.hunger < 45 && state.inventory.berries > 0) input.eat = 'berries';
    else if (state.hunger < 30 && state.inventory.berryroast > 0) input.eat = 'berryroast';
    else if (state.hunger < 30 && state.inventory.roastmeat > 0) input.eat = 'roastmeat';
    else if (state.hunger < 15 && state.inventory.rawmeat > 0) input.eat = 'rawmeat';
    const wolf = nearestWolf(150);
    if (wolf) {
      const d = Math.hypot(wolf.x - p.x, wolf.y - p.y);
      if (d > PLAYER.swingRange - 14) {
        const mv = moveToward(wolf.x, wolf.y, 0);
        input.moveX = mv.moveX;
        input.moveY = mv.moveY;
      }
      input.attack = true;
      input.attackX = wolf.x;
      input.attackY = wolf.y;
      return false;
    }

    // Stuck detection: if the player has not moved, sidestep for a moment.
    if (Math.hypot(p.x - lastX, p.y - lastY) < 0.5 && (input.moveX !== 0 || input.moveY !== 0)) {
      stuckT += STEP;
      if (stuckT > 1.2 && detourT <= 0) {
        detourT = 0.9;
        detourAng = state.rng.range(0, Math.PI * 2);
        stuckT = 0;
      }
    } else {
      stuckT = 0;
    }
    lastX = p.x;
    lastY = p.y;
    if (detourT > 0) {
      detourT -= STEP;
      input.moveX = Math.cos(detourAng);
      input.moveY = Math.sin(detourAng);
      return false;
    }

    if (plan.do === 'gather') {
      const have = state.inventory[plan.item] ?? 0;
      if (have >= plan.count) return true;
      const node = world.nearestNode(plan.kind);
      if (!node) return true; // Nothing left of that kind: move on.
      const d = Math.hypot(node.x - p.x, node.y - p.y);
      if (d > PLAYER.swingRange - 12) {
        const mv = moveToward(node.x, node.y, 0);
        input.moveX = mv.moveX;
        input.moveY = mv.moveY;
      } else {
        input.attack = true;
        input.attackX = node.x;
        input.attackY = node.y;
      }
      return false;
    }
    if (plan.do === 'build') {
      if (state.structures.some((s) => s.kind === plan.kind && Math.hypot(s.x - plan.x, s.y - plan.y) < 30)) return true;
      const def = BUILD[plan.kind];
      const afford = Object.entries(def.cost).every(([item, n]) => (state.inventory[item] ?? 0) >= n);
      if (!afford) return true; // Cannot afford it: skip rather than stall.
      const d = Math.hypot(plan.x - p.x, plan.y - p.y);
      if (d > 130) {
        const mv = moveToward(plan.x, plan.y, 0);
        input.moveX = mv.moveX;
        input.moveY = mv.moveY;
      } else {
        input.buildKind = plan.kind;
        input.buildX = plan.x;
        input.buildY = plan.y;
      }
      return false;
    }
    if (plan.do === 'craft') {
      input.craft = plan.id;
      return true;
    }
    if (plan.do === 'wait') {
      // Stay fed while waiting out the clock: cook what the wolves left, and
      // pick more berries when the pouch runs low.
      if (state.inventory.rawmeat > 0 && world.nearestCampfire()) {
        input.craft = 'roastmeat';
        return false;
      }
      if (state.hunger < 55 && (state.inventory.berries ?? 0) < 2) {
        const bush = world.nearestNode('bush');
        if (bush) {
          const d = Math.hypot(bush.x - p.x, bush.y - p.y);
          if (d > PLAYER.swingRange - 12) {
            const mv = moveToward(bush.x, bush.y, 0);
            input.moveX = mv.moveX;
            input.moveY = mv.moveY;
          } else {
            input.attack = true;
            input.attackX = bush.x;
            input.attackY = bush.y;
          }
          return false;
        }
      }
      return plan.until(state);
    }
    if (plan.do === 'idle') {
      const mv = moveToward(FIRE_SPOT.x, FIRE_SPOT.y + 40, 30);
      input.moveX = mv.moveX;
      input.moveY = mv.moveY;
      return false;
    }
    return true;
  }

  return { runPlanStep };
}

/** Run a plan of steps, at most `maxSeconds` of simulation. */
function runPlan(world, plan, maxSeconds) {
  const bot = makeBot(world);
  let planIndex = 0;
  const maxSteps = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < maxSteps; i += 1) {
    if (world.state.over || world.state.won) break;
    if (planIndex >= plan.length) break;
    const input = { moveX: 0, moveY: 0 };
    if (bot.runPlanStep(plan[planIndex], input)) planIndex += 1;
    stepOnce(world, input);
  }
}

/** Revive a bot that died mid-staging, so the scene still shows the game. */
function revive(world) {
  const s = world.state;
  s.over = false;
  s.health = NEEDS.maxHealth;
  s.hunger = NEEDS.maxHunger;
  s.warmth = NEEDS.maxWarmth;
  s.wolves = [];
  if (phaseOf(s.time) === 'night') s.time = PHASES.dawn + PHASES.day + PHASES.dusk - 1;
}

const GATHER_OPENING = [
  { do: 'gather', kind: 'tree', item: 'wood', count: 8 },
  { do: 'gather', kind: 'bush', item: 'berries', count: 6 },
];

const BUILD_CAMP = [
  { do: 'gather', kind: 'tree', item: 'wood', count: 12 },
  { do: 'gather', kind: 'rock', item: 'stone', count: 6 },
  { do: 'build', kind: 'campfire', x: FIRE_SPOT.x, y: FIRE_SPOT.y },
];

/**
 * Set `world` to the named scene (dawn, day, night or camp; any other name is
 * dawn) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name === 'day') {
    // Gather through the morning and be mid-swing on a tree when the frame is taken.
    runPlan(world, [
      ...GATHER_OPENING,
      { do: 'gather', kind: 'rock', item: 'stone', count: 4 },
      { do: 'gather', kind: 'tree', item: 'wood', count: 999 },
    ], 55);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'night') {
    runPlan(world, [
      ...BUILD_CAMP,
      { do: 'wait', until: (s) => phaseOf(s.time) === 'night' && s.time > PHASES.dawn + PHASES.day + PHASES.dusk + 18 },
    ], 260);
    if (state.over) revive(world);
    // A fresh pack, still closing in: the threat on screen, not yet on the player.
    world.summonWolves(3);
    for (let i = 0; i < 3 / STEP; i += 1) stepOnce(world, { moveX: 0, moveY: 0 });
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'camp') {
    runPlan(world, [
      { do: 'gather', kind: 'tree', item: 'wood', count: 32 },
      { do: 'gather', kind: 'rock', item: 'stone', count: 6 },
      { do: 'gather', kind: 'grass', item: 'fiber', count: 8 },
      { do: 'gather', kind: 'bush', item: 'berries', count: 6 },
      { do: 'build', kind: 'campfire', x: FIRE_SPOT.x, y: FIRE_SPOT.y },
      ...WALL_SPOTS.map((spot) => ({ do: 'build', kind: 'wall', x: spot.x, y: spot.y })),
      { do: 'build', kind: 'shelter', x: SHELTER_SPOT.x, y: SHELTER_SPOT.y },
      { do: 'craft', id: 'torch' },
      { do: 'craft', id: 'berryroast' },
      { do: 'wait', until: (s) => s.day >= 3 && phaseOf(s.time) === 'day' },
    ], 700);
    if (state.over) revive(world);
    // Walk back to the fire so the frame shows the player in their camp.
    const p = state.player;
    for (let i = 0; i < 5 / STEP; i += 1) {
      const dx = FIRE_SPOT.x - p.x;
      const dy = FIRE_SPOT.y + 40 - p.y;
      const d = Math.hypot(dx, dy);
      if (d < 50) break;
      stepOnce(world, { moveX: dx / d, moveY: dy / d });
    }
    return { screen: SCREEN_PLAY, best: 2 };
  }
  // dawn: a quiet first morning, title screen over the waking vale.
  for (let i = 0; i < 5 / STEP; i += 1) stepOnce(world, { moveX: 0, moveY: 0 });
  return { screen: SCREEN_TITLE, best: 0 };
}
