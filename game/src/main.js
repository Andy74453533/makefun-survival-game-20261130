// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens: title,
// play, paused, game over and win.
//
// ?seed=N fixes the vale's layout. ?shot=dawn|day|night|camp (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, ITEMS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BUILD, EVENT_CHOP, EVENT_CRAFT, EVENT_DAWN, EVENT_EAT, EVENT_HURT, EVENT_LOSE, EVENT_NIGHT, EVENT_PICK, EVENT_ROCK, EVENT_WIN, EVENT_WOLF_DIE, EVENT_WOLF_HOWL } from './world.js';
import { ACTION_BUILD, ACTION_CONFIRM, ACTION_CRAFT, ACTION_EAT, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_SLEEP, createInput } from './input.js';
import { buildMenuRects, craftMenuRects, createRenderer, hotbarRects, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio();
const state = world.state;

const SOUND_FOR_EVENT = {
  [EVENT_CHOP]: 'chop',
  [EVENT_ROCK]: 'rockHit',
  [EVENT_PICK]: 'pick',
  [EVENT_BUILD]: 'build',
  [EVENT_CRAFT]: 'craft',
  [EVENT_EAT]: 'eat',
  [EVENT_HURT]: 'hurt',
  [EVENT_WOLF_DIE]: 'wolfDie',
  [EVENT_WOLF_HOWL]: 'wolfHowl',
  [EVENT_DAWN]: 'dawn',
  [EVENT_NIGHT]: 'nightfall',
  [EVENT_WIN]: 'win',
  [EVENT_LOSE]: 'lose',
};

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

function runShot(name) {
  try {
    const scene = stageShot(name, world);
    let painted = 0;
    const ui = {
      screen: scene.screen,
      buildOpen: false,
      buildSelected: null,
      craftOpen: false,
      ghost: null,
      selected: 0,
      best: scene.best,
      muted: false,
    };
    function paint() {
      renderer.draw(state, ui, performance.now() / 1000);
      painted += 1;
      if (painted < 2) requestAnimationFrame(paint);
      else window.__shotReady = true;
    }
    requestAnimationFrame(paint);
  } catch (err) {
    window.__shotError = String(err && err.stack ? err.stack : err);
  }
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let buildOpen = false;
  let buildSelected = 'campfire';
  let craftOpen = false;
  let moveTarget = null;
  let accumulator = 0;
  let last = performance.now();
  let birdTimer = 6;
  let cricketTimer = 4;

  function playEventSounds(events) {
    for (const event of events) {
      const sound = SOUND_FOR_EVENT[event];
      if (sound) audio[sound]();
    }
    if (events.includes(EVENT_WIN) || events.includes(EVENT_LOSE)) {
      const nights = state.day - 1;
      if (nights > best) {
        best = nights;
        saveBest(best);
      }
    }
  }

  function startGame() {
    world.reset();
    screen = SCREEN_PLAY;
    buildOpen = false;
    craftOpen = false;
    moveTarget = null;
    status.textContent = 'Bramblewick Vale: gather by day, survive the night.';
  }

  function eatSelected() {
    const item = ITEMS[state.selected];
    if (!item) return;
    const before = state.inventory[item] ?? 0;
    world.step({ moveX: 0, moveY: 0, eat: item }, 0);
    // A zero-length step only eats; no time passes.
    if ((state.inventory[item] ?? 0) < before) audio.eat();
  }

  function onClick(click) {
    audio.ensure();
    if (screen === SCREEN_TITLE) {
      startGame();
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const viewW = canvas.clientWidth;
    const viewH = canvas.clientHeight;
    // The hotbar: click a food or wrap to use it, anything else to select it.
    for (const slot of hotbarRects(viewW, viewH)) {
      if (click.x >= slot.x && click.x < slot.x + slot.w && click.y >= slot.y && click.y < slot.y + slot.h) {
        state.selected = slot.index;
        const item = slot.item;
        if ((state.inventory[item] ?? 0) > 0 && (item === 'berries' || item === 'berryroast' || item === 'roastmeat' || item === 'rawmeat' || item === 'wrap')) {
          if (world.step({ moveX: 0, moveY: 0, eat: item }, 0).includes(EVENT_EAT)) audio.eat();
        } else {
          audio.click();
        }
        return;
      }
    }
    // The build menu: pick what to build.
    if (buildOpen) {
      for (const rect of buildMenuRects(viewW)) {
        if (click.x >= rect.x && click.x < rect.x + rect.w && click.y >= rect.y && click.y < rect.y + rect.h) {
          buildSelected = rect.kind;
          audio.click();
          return;
        }
      }
    }
    // The craft menu: click a recipe to make it.
    if (craftOpen) {
      for (const rect of craftMenuRects(viewW)) {
        if (click.x >= rect.x && click.x < rect.x + rect.w && click.y >= rect.y && click.y < rect.y + rect.h) {
          const events = world.step({ moveX: 0, moveY: 0, craft: rect.id }, 0);
          if (events.includes(EVENT_CRAFT)) audio.craft();
          else if (events.includes('error')) audio.error();
          return;
        }
      }
    }
    // The vale itself: place a building, or swing the hatchet that way.
    const target = renderer.screenToWorld(click.x, click.y);
    if (buildOpen) {
      const events = world.step({ moveX: 0, moveY: 0, buildKind: buildSelected, buildX: target.x, buildY: target.y }, 0);
      if (events.includes(EVENT_BUILD)) audio.build();
      else audio.error();
      return;
    }
    moveTarget = target;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    const actions = input.takeActions();
    const click = input.takeClick();
    const slot = input.takeSlot();
    if (input.takeRightClick()) {
      buildOpen = false;
      craftOpen = false;
    }
    if (actions.has(ACTION_MUTE)) {
      audio.ensure();
      audio.toggleMute();
    }
    if (actions.has(ACTION_RESTART) && (screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      startGame();
    }
    if (actions.has(ACTION_CONFIRM) && screen === SCREEN_TITLE) {
      audio.ensure();
      startGame();
    }
    if (actions.has(ACTION_PAUSE) && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED)) {
      screen = screen === SCREEN_PLAY ? SCREEN_PAUSED : SCREEN_PLAY;
      audio.click();
    }
    if (screen === SCREEN_PLAY) {
      if (actions.has(ACTION_BUILD)) {
        buildOpen = !buildOpen;
        if (buildOpen) craftOpen = false;
        audio.click();
      }
      if (actions.has(ACTION_CRAFT)) {
        craftOpen = !craftOpen;
        if (craftOpen) buildOpen = false;
        audio.click();
      }
      if (actions.has(ACTION_EAT)) eatSelected();
      if (slot >= 0 && slot < ITEMS.length) state.selected = slot;
    }
    if (click) onClick(click);

    // The build ghost follows the mouse while the menu is open.
    let ghost = null;
    if (screen === SCREEN_PLAY && buildOpen) {
      const target = renderer.screenToWorld(input.mouse.x, input.mouse.y);
      ghost = {
        kind: buildSelected,
        x: target.x,
        y: target.y,
        valid: world.canBuildAt(buildSelected, target.x, target.y) && world.canAfford({ wood: 0 }),
      };
      const cost = { campfire: { wood: 5, stone: 3 }, wall: { wood: 4 }, shelter: { wood: 8, fiber: 4 } }[buildSelected];
      ghost.valid = world.canBuildAt(buildSelected, target.x, target.y) && world.canAfford(cost);
    }

    if (screen === SCREEN_PLAY) {
      const move = input.moveVector();
      const stepInput = {
        moveX: move.x,
        moveY: move.y,
        moveTarget,
        attack: input.attackHeld() && !buildOpen,
        attackX: 0,
        attackY: 0,
        sleep: actions.has(ACTION_SLEEP),
      };
      if (stepInput.attack) {
        const aim = renderer.screenToWorld(input.mouse.x, input.mouse.y);
        stepInput.attackX = aim.x;
        stepInput.attackY = aim.y;
      }
      accumulator += elapsed;
      let guard = 0;
      while (accumulator >= STEP && guard < 8) {
        accumulator -= STEP;
        guard += 1;
        const events = world.step(stepInput, STEP);
        stepInput.sleep = false;
        playEventSounds(events);
        if (state.over) screen = SCREEN_OVER;
        else if (state.won) screen = SCREEN_WIN;
      }
      if (guard >= 8) accumulator = 0;
      // Ambient life: birds by day, crickets by night.
      birdTimer -= elapsed;
      cricketTimer -= elapsed;
      const phase = world.phaseOf();
      if (phase === 'day' && birdTimer <= 0) {
        birdTimer = 6 + Math.random() * 8;
        audio.birdCall();
      }
      if (phase === 'night' && cricketTimer <= 0) {
        cricketTimer = 4 + Math.random() * 5;
        audio.cricket();
      }
      status.textContent = `Day ${state.day}, health ${Math.ceil(state.health)}, hunger ${Math.ceil(state.hunger)}.`;
    }

    renderer.draw(state, {
      screen,
      buildOpen,
      buildSelected,
      craftOpen,
      ghost,
      selected: state.selected,
      best,
      muted: audio.muted,
    }, now / 1000);
  }

  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
