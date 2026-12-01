// Keyboard and mouse, read fresh every frame. The game listens on the window
// so clicks on the HUD and the canvas share one input state; main.js decides
// what a click means from where it landed.

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_BUILD = 'build';
export const ACTION_CRAFT = 'craft';
export const ACTION_SLEEP = 'sleep';
export const ACTION_EAT = 'eat';
export const ACTION_MUTE = 'mute';
export const ACTION_RESTART = 'restart';

const KEY_ACTIONS = {
  Enter: ACTION_CONFIRM,
  ' ': ACTION_CONFIRM,
  Escape: ACTION_PAUSE,
  p: ACTION_PAUSE,
  P: ACTION_PAUSE,
  b: ACTION_BUILD,
  B: ACTION_BUILD,
  c: ACTION_CRAFT,
  C: ACTION_CRAFT,
  e: ACTION_SLEEP,
  E: ACTION_SLEEP,
  q: ACTION_EAT,
  Q: ACTION_EAT,
  m: ACTION_MUTE,
  M: ACTION_MUTE,
  r: ACTION_RESTART,
  R: ACTION_RESTART,
};

const MOVE_KEYS = {
  w: [0, -1], W: [0, -1], ArrowUp: [0, -1],
  s: [0, 1], S: [0, 1], ArrowDown: [0, 1],
  a: [-1, 0], A: [-1, 0], ArrowLeft: [-1, 0],
  d: [1, 0], D: [1, 0], ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, down: false, clicked: false, clickedX: 0, clickedY: 0, rightClicked: false };
  let slotPressed = -1;

  function onKeyDown(event) {
    if (event.repeat) return;
    held.add(event.key);
    pressed.add(event.key);
    if (MOVE_KEYS[event.key] || event.key === ' ') event.preventDefault();
  }

  function onKeyUp(event) {
    held.delete(event.key);
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
  }

  function onMouseDown(event) {
    onMouseMove(event);
    if (event.button === 0) {
      mouse.down = true;
      mouse.clicked = true;
      mouse.clickedX = mouse.x;
      mouse.clickedY = mouse.y;
    } else if (event.button === 2) {
      mouse.rightClicked = true;
    }
  }

  function onMouseUp(event) {
    if (event.button === 0) mouse.down = false;
  }

  function onContextMenu(event) {
    event.preventDefault();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('contextmenu', onContextMenu);

  return {
    mouse,
    /** The movement vector from held keys, each axis -1, 0 or 1, normalised. */
    moveVector() {
      let x = 0;
      let y = 0;
      for (const key of held) {
        const vec = MOVE_KEYS[key];
        if (vec) { x += vec[0]; y += vec[1]; }
      }
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    },
    /** True while the left mouse button is held (hold to swing). */
    attackHeld() {
      return mouse.down;
    },
    /** One-shot actions pressed since the last frame; each fires once. */
    takeActions() {
      const found = new Set();
      for (const key of pressed) {
        const action = KEY_ACTIONS[key];
        if (action) found.add(action);
        const slot = Number.parseInt(key, 10);
        if (slot >= 1 && slot <= 9) slotPressed = slot - 1;
      }
      pressed.clear();
      return found;
    },
    /** A number key 1-9 pressed since the last frame, as a slot index, or -1. */
    takeSlot() {
      const slot = slotPressed;
      slotPressed = -1;
      return slot;
    },
    /** A left click since the last frame, with its canvas position, or null. */
    takeClick() {
      if (!mouse.clicked) return null;
      mouse.clicked = false;
      return { x: mouse.clickedX, y: mouse.clickedY };
    },
    /** A right click since the last frame, or null. Right-click cancels build mode. */
    takeRightClick() {
      if (!mouse.rightClicked) return null;
      mouse.rightClicked = false;
      return true;
    },
    /** True while any key is held — used to wake audio on first input. */
    anyKey() {
      return held.size > 0 || mouse.down;
    },
  };
}
