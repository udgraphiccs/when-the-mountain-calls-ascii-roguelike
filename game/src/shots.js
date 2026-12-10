// shots.js — deterministic setups for the entry screenshots. Each setup
// drives the real engine (the bot plays whole runs for the end screen), so
// every screenshot is a genuine render of this game's own code and state.

import { createGame, act } from './game.js';
import { botAction } from './bot.js';
import { exploreRegions } from './render.js';
import { passable, regionOf } from './world.js';

/** Play a full bot run; returns the finished state (win or death). */
export function playBotRun(seed, maxTurns = 900) {
  const state = createGame(seed);
  let guard = 0;
  while (!state.outcome && guard++ < maxTurns) {
    act(state, botAction(state));
  }
  return state;
}

/** Find a seed whose quest is the one asked for, scanning from a base. */
function seedForQuest(questId, base = 7) {
  for (let s = base; s < base + 60; s++) {
    if (createGame(String(s)).questId === questId) return String(s);
  }
  return String(base);
}

function placePlayer(state, x, y) {
  state.player.x = x; state.player.y = y;
  state.visited.add(regionOf(x, y));
}

function freeNear(state, x, y) {
  for (let r = 0; r < 6; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx, ny = y + dy;
      if (passable(state.world.tiles, nx, ny)) return { x: nx, y: ny };
    }
  }
  return { x, y };
}

/**
 * Build the state a shot name asks for.
 * cover: title over a fresh pass. encounter: an ordinary fight with a real
 * choice. return: the changed pass on the way home. end: a real run's end.
 */
export function setupShot(name) {
  if (name === 'encounter') {
    const state = createGame(seedForQuest('beast'));
    const wolf = state.monsters.find((m) => m.type === 'wolf');
    const goat = state.monsters.find((m) => m.type === 'goat');
    // Stand the player where the wolf can bite and the goat can charge:
    // brace, throw, sidestep or strike — the choice is the picture.
    const spot = freeNear(state, wolf.x + 1, wolf.y);
    placePlayer(state, spot.x, spot.y);
    goat.x = spot.x; goat.y = spot.y - 3;
    if (!passable(state.world.tiles, goat.x, goat.y)) { const g = freeNear(state, spot.x, spot.y - 3); goat.x = g.x; goat.y = g.y; }
    state.player.gear = ['lantern', 'rope'];
    state.player.hp = 19;
    state.clueRead = true;
    state.visited = new Set([1, 2, 3, 5]);
    exploreRegions(state, [1, 2, 3, 4, 5]);
    act(state, { type: 'wait' }); // let intents settle: wolf to bite, goat to charge
    state.log.push('ENCOUNTER: the wolf means to bite and the goat is lining up a charge.');
    state.log.push('Brace (.), sidestep the charge, throw a stone (T), or strike first — each ends this differently.');
    return { state, mode: 'play' };
  }
  if (name === 'return') {
    const state = createGame(seedForQuest('relic'));
    // Lift the relic for real, so the pass changes through the engine.
    const obj = state.world.objective;
    const beside = freeNear(state, obj.x - 1, obj.y);
    placePlayer(state, beside.x, beside.y);
    act(state, { type: 'move', dx: Math.sign(obj.x - beside.x), dy: Math.sign(obj.y - beside.y) });
    state.player.gear = ['crampons', 'rope', 'lantern'];
    state.clueRead = true;
    state.visited = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    exploreRegions(state, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
    // A few bot turns home, so wolves are hunting and the storm is up.
    for (let i = 0; i < 6 && !state.outcome; i++) act(state, botAction(state));
    state.log.push('RETURN: rockslide, storm wind and hunting wolves — the pass you crossed is not the pass you recross.');
    return { state, mode: 'play' };
  }
  if (name === 'end') {
    // A whole run played by the bot; prefer a victory for the cover story.
    let state = playBotRun(seedForQuest('relic'));
    for (let s = 20; state.outcome !== 'won' && s < 80; s++) state = playBotRun(String(s));
    exploreRegions(state, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
    return { state, mode: 'end' };
  }
  // cover (default): the title over a fresh seeded pass.
  const state = createGame(seedForQuest('relic'));
  exploreRegions(state, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  return { state, mode: 'title' };
}
