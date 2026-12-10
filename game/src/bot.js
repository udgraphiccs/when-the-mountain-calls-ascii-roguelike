// bot.js — a cautious auto-climber used for the title-screen demo, the
// screenshot setups and the headless playtests. It reads the same state a
// player sees (intents included) and answers with one legal action.

import { passable, regionOf, T } from './world.js';
import { monsterAt, hasLineOfSight } from './combat.js';

const key = (x, y) => x + ',' + y;

// Tiles the bot keeps revisiting grow dearer, which breaks chase loops.
const visitedByState = new WeakMap();
function visitedMap(state) {
  let map = visitedByState.get(state);
  if (!map) { map = new Map(); visitedByState.set(state, map); }
  return map;
}

/** Cost of stepping on a tile: hazards and monsters are dear, not forbidden. */
function stepCost(state, x, y) {
  const p = state.player;
  const t = state.world.tiles[y][x];
  let cost = 1 + (visitedMap(state).get(key(x, y)) || 0) * 2;
  if (monsterAt(state, x, y)) cost += 6;
  if (t === T.ICE && !p.gear.includes('crampons')) cost += 4;
  if (t === T.LEDGE && !p.gear.includes('rope')) cost += 4;
  // Tiles a bandit can shoot are dear; cover beside a pine is cheap.
  for (const m of state.monsters) {
    if (!m.alive || m.type !== 'bandit') continue;
    const d = Math.abs(m.x - x) + Math.abs(m.y - y);
    if (d <= 5 && hasLineOfSight(state, m, { x, y })) cost += 5;
  }
  return cost;
}

/** Dijkstra next step from the player toward a target tile. */
function nextStep(state, tx, ty) {
  const p = state.player;
  if (p.x === tx && p.y === ty) return null;
  const prev = new Map([[key(p.x, p.y), null]]);
  const dist = new Map([[key(p.x, p.y), 0]]);
  const open = [{ x: p.x, y: p.y, d: 0 }];
  while (open.length) {
    open.sort((a, b) => a.d - b.d);
    const cur = open.shift();
    if (cur.d > (dist.get(key(cur.x, cur.y)) ?? Infinity)) continue;
    if (cur.x === tx && cur.y === ty) {
      let node = cur, step = null;
      while (prev.get(key(node.x, node.y))) { step = node; node = prev.get(key(node.x, node.y)); }
      return step ? { dx: step.x - p.x, dy: step.y - p.y } : null;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      const isTarget = nx === tx && ny === ty;
      if (!passable(state.world.tiles, nx, ny) && !isTarget) continue;
      const nd = cur.d + stepCost(state, nx, ny);
      if (nd < (dist.get(key(nx, ny)) ?? Infinity)) {
        dist.set(key(nx, ny), nd);
        prev.set(key(nx, ny), cur);
        open.push({ x: nx, y: ny, d: nd });
      }
    }
  }
  return null;
}

function nearestMonster(state) {
  const p = state.player;
  return state.monsters.filter((m) => m.alive)
    .sort((a, b) => (Math.abs(a.x - p.x) + Math.abs(a.y - p.y)) - (Math.abs(b.x - p.x) + Math.abs(b.y - p.y)))[0] || null;
}

/** The bot's chosen loadout per quest — exactly 3, so it never swap-loops. */
function loadout(state) {
  if (state.questId === 'curse') return ['charm', 'lantern', 'rope'];
  if (state.questId === 'beast') return ['lantern', 'blade', 'rope'];
  return ['lantern', 'crampons', 'rope'];
}

function wantsGear(state) {
  return loadout(state).filter((g) => !state.player.gear.includes(g));
}

/** BFS distance from the player to every reachable tile (monsters block). */
function distanceMap(state) {
  const p = state.player;
  const dist = new Map([[key(p.x, p.y), 0]]);
  const queue = [{ x: p.x, y: p.y }];
  while (queue.length) {
    const cur = queue.shift();
    const d = dist.get(key(cur.x, cur.y));
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (dist.has(key(nx, ny))) continue;
      if (!passable(state.world.tiles, nx, ny)) continue;
      dist.set(key(nx, ny), d + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

function currentGoal(state) {
  const p = state.player;
  if (state.phase === 'return') return { ...state.world.start, why: 'home' };
  if (state.questId === 'curse' && p.carrying === 'idol') {
    if (!p.gear.includes('charm')) {
      const charm = state.world.items.find((i) => i.kind === 'gear' && i.gearId === 'charm');
      if (charm) return { x: charm.x, y: charm.y, why: 'gear:charm' };
    }
    return { ...state.world.shrine, why: 'shrine' };
  }
  // Hurt with no draughts: detour to the nearest draught on the ground.
  if (p.hp <= 9 && p.potions === 0) {
    const potion = state.world.items.filter((i) => i.kind === 'potion')
      .sort((a, b) => (Math.abs(a.x - p.x) + Math.abs(a.y - p.y)) - (Math.abs(b.x - p.x) + Math.abs(b.y - p.y)))[0];
    if (potion) return { x: potion.x, y: potion.y, why: 'potion' };
  }
  const dist = distanceMap(state);
  const dTo = (x, y) => dist.get(key(x, y)) ?? Infinity;
  const objective = state.questId === 'beast'
    ? (() => { const b = state.monsters.find((m) => m.type === 'beast' && m.alive); return b ? { x: b.x, y: b.y, why: 'beast' } : { ...state.world.objective, why: 'objective' }; })()
    : { ...state.world.objective, why: 'objective' };
  const dObjective = dTo(objective.x, objective.y);
  // Fetch wanted gear when it is not a long detour from the road onward.
  let bestGear = null, bestGearDist = Infinity;
  for (const gearId of wantsGear(state)) {
    const item = state.world.items.find((i) => i.kind === 'gear' && i.gearId === gearId);
    if (!item) continue;
    const d = dTo(item.x, item.y);
    if (d < bestGearDist) { bestGearDist = d; bestGear = { x: item.x, y: item.y, why: 'gear:' + gearId }; }
  }
  if (bestGear && bestGearDist <= dObjective + 25) return bestGear;
  if (!state.clueRead && dTo(state.world.clueCamp.x, state.world.clueCamp.y) <= dObjective + 15) {
    return { ...state.world.clueCamp, why: 'clue' };
  }
  return objective;
}

/** One bot decision for the current state (never a wall bump). */
export function botAction(state) {
  const seen = visitedMap(state);
  const here = key(state.player.x, state.player.y);
  seen.set(here, (seen.get(here) || 0) + 1);
  const action = decide(state);
  if (action.type === 'move') {
    const nx = state.player.x + action.dx, ny = state.player.y + action.dy;
    const tile = state.world.tiles[ny]?.[nx];
    if (!passable(state.world.tiles, nx, ny) && !monsterAt(state, nx, ny) && tile !== T.SHRINE) {
      return { type: 'wait' };
    }
  }
  return action;
}

function decide(state) {
  const p = state.player;
  if (state.outcome) return { type: 'wait' };
  const near = nearestMonster(state);
  const d = near ? Math.abs(near.x - p.x) + Math.abs(near.y - p.y) : 99;

  // Heal before a fight turns fatal.
  if (p.hp <= 13 && p.potions > 0 && d <= 3) return { type: 'quaff' };
  // On the way home, break contact instead of fighting every wolf.
  if (state.phase === 'return' && near && d <= 2 && p.stones > 0 && p.hp <= 15) return { type: 'throw' };
  // Sidestep a goat that is about to charge down our row or column.
  if (near && near.type === 'goat' && (near.intent === 'windup' || near.intent === 'charge')) {
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, -1]]) {
      const nx = p.x + dx, ny = p.y + dy;
      if (nx !== near.x && ny !== near.y && passable(state.world.tiles, nx, ny) && !monsterAt(state, nx, ny)) {
        return { type: 'move', dx, dy };
      }
    }
    return { type: 'brace' };
  }
  // Fight what is adjacent; brace once against a healthy, dangerous foe,
  // then strike — never brace twice in a row while it bites for free.
  if (near && d <= 1) {
    const dangerous = ['bite', 'drain', 'smash', 'stab'].includes(near.intent);
    const bigFoe = near.type === 'beast' || near.type === 'guardian';
    // Alternate brace and strike against big foes (turn parity), so the
    // bot never braces forever while the beast bites for free.
    if (!p.braced && near.hp > 6 && ((dangerous && p.hp <= 16) || (bigFoe && state.turn % 2 === 0))) return { type: 'brace' };
    return { type: 'move', dx: Math.sign(near.x - p.x), dy: Math.sign(near.y - p.y) };
  }
  // Hurt and pursued: a thrown stone breaks the chase.
  if (near && d <= 2 && p.hp <= 13 && p.stones > 0 && near.type !== 'beast') return { type: 'throw' };
  // A bandit is aiming: distract it once, then close and finish it in melee.
  if (near && near.type === 'bandit' && near.intent === 'shoot') {
    if (p.stones > 0 && d >= 3 && d <= 5 && near.hp > 6) return { type: 'throw' };
    const step = nextStep(state, near.x, near.y);
    if (step) return { type: 'move', dx: step.dx, dy: step.dy };
    return { type: 'brace' };
  }

  // Make room in the pack for wanted gear underfoot.
  const under = state.world.items.find((i) => i.x === p.x && i.y === p.y && i.kind === 'gear');
  if (under && p.gear.length >= 3 && wantsGear(state).includes(under.gearId)) {
    const dropIdx = p.gear.findIndex((g) => !wantsGear(state).includes(g));
    if (dropIdx >= 0) return { type: 'drop', slot: dropIdx };
  }

  const goal = currentGoal(state);
  // Standing on the goal (a dropped piece of gear): step off and back on,
  // since pickups happen when a tile is entered.
  if (goal.x === p.x && goal.y === p.y) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (passable(state.world.tiles, p.x + dx, p.y + dy) && !monsterAt(state, p.x + dx, p.y + dy)) {
        return { type: 'move', dx, dy };
      }
    }
  }
  const step = nextStep(state, goal.x, goal.y);
  if (step) return { type: 'move', dx: step.dx, dy: step.dy };
  // Blocked (a monster in the doorway, say): fight through or wait.
  if (near && d <= 2) return { type: 'move', dx: Math.sign(near.x - p.x), dy: Math.sign(near.y - p.y) };
  return { type: 'wait' };
}
