// input.js — keyboard turns. Unknown keys are ignored, never fatal:
// the run only ever advances on a key the game understands.

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  y: [-1, -1], u: [1, -1], b: [-1, 1], n: [1, 1],
  '7': [-1, -1], '8': [0, -1], '9': [1, -1], '4': [-1, 0],
  '6': [1, 0], '1': [-1, 1], '2': [0, 1], '3': [1, 1],
};

/**
 * Translate a keyboard event into a game action or a UI command.
 * Returns {action} for engine actions, {ui} for screen commands, else null.
 */
export function keyToCommand(event) {
  const k = event.key;
  if (k === 'Enter') return { ui: 'confirm' };
  if (k === 'r' || k === 'R') return { ui: 'new-seed' };
  if (k === 'A') return { ui: 'autoplay' };
  if (k === '.') return { action: { type: 'brace' } };
  if (k === ' ' || k === '5') return { action: { type: 'wait' } };
  if (k === 't' || k === 'T') return { action: { type: 'throw' } };
  if (k === 'q' || k === 'Q') return { action: { type: 'quaff' } };
  if (k === '1' || k === '2' || k === '3') {
    // Numpad-style diagonals win when a numpad key is used with NumLock;
    // plain digit keys drop gear only while standing on gear is handled
    // by the engine returning false for an empty slot. Movement keys
    // 1/2/3 are ambiguous, so digits drop gear (diagonals live on YUBN).
    return { action: { type: 'drop', slot: Number(k) - 1 } };
  }
  const move = MOVES[k];
  if (move) return { action: { type: 'move', dx: move[0], dy: move[1] } };
  return null;
}
