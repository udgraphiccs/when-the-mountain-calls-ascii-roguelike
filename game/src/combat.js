// combat.js — monsters, their telegraphed intents, and how they take a turn.
// Every monster shows what it means to do next, so an ordinary encounter is
// a choice: strike, brace, throw a stone, take cover, or sidestep a charge.

import { T, passable } from './world.js';

export const MONSTERS = {
  wolf: { glyph: 'w', name: 'Wolf', hp: 9, bite: [2, 3] },
  goat: { glyph: 'g', name: 'Crag Goat', hp: 10, butt: [1, 3], charge: [4, 6] },
  bandit: { glyph: 'b', name: 'Pass Bandit', hp: 11, shot: [2, 4], stab: [2, 3] },
  wraith: { glyph: 'W', name: 'Pale Wraith', hp: 8, drain: [2, 3] },
  beast: { glyph: 'B', name: 'The Pass Beast', hp: 30, bite: [4, 7] },
  guardian: { glyph: 'G', name: 'Summit Guardian', hp: 18, hit: [3, 6] },
};

export function makeMonster(type, x, y, extra = {}) {
  const def = MONSTERS[type];
  return {
    type, x, y, hp: def.hp, maxHp: def.hp,
    intent: extra.asleep ? 'sleep' : 'stalk',
    asleep: !!extra.asleep, stunned: 0, charging: null, distracted: null,
    alive: true,
  };
}

const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function monsterAt(state, x, y) {
  return state.monsters.find((m) => m.alive && m.x === x && m.y === y) || null;
}

function occupied(state, x, y, self) {
  if (state.player.x === x && state.player.y === y) return true;
  return state.monsters.some((m) => m.alive && m !== self && m.x === x && m.y === y);
}

function canStep(state, m, x, y) {
  if (!passable(state.world.tiles, x, y) || occupied(state, x, y, m)) return false;
  // The clue is true: the beast will not set foot on scree.
  if (m.type === 'beast' && state.world.tiles[y][x] === T.SCREE) return false;
  return true;
}

/** One greedy step toward (or away from) a target tile. */
function stepToward(state, m, tx, ty, flee = false) {
  const options = [
    { dx: Math.sign(tx - m.x), dy: 0 }, { dx: 0, dy: Math.sign(ty - m.y) },
    { dx: Math.sign(tx - m.x), dy: Math.sign(ty - m.y) },
    { dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 },
  ];
  let best = null, bestScore = flee ? -Infinity : Infinity;
  for (const o of options) {
    if (o.dx === 0 && o.dy === 0) continue;
    const nx = m.x + o.dx, ny = m.y + o.dy;
    if (!canStep(state, m, nx, ny)) continue;
    const d = Math.abs(tx - nx) + Math.abs(ty - ny);
    if (flee ? d > bestScore : d < bestScore) { bestScore = d; best = { x: nx, y: ny }; }
  }
  if (best) { m.x = best.x; m.y = best.y; return true; }
  return false;
}

function blocksSight(state, x, y) {
  const t = state.world.tiles[y]?.[x];
  return t === T.WALL || t === T.TREE || t === T.ROCKSLIDE;
}

/** Supercover line of sight: no leaking through wall corners. */
function hasLineOfSight(state, a, b) {
  let x = a.x, y = a.y;
  const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
  const sx = Math.sign(b.x - a.x), sy = Math.sign(b.y - a.y);
  let err = dx - dy;
  while (x !== b.x || y !== b.y) {
    const e2 = 2 * err;
    let nx = x, ny = y;
    if (e2 > -dy) { err -= dy; nx += sx; }
    if (e2 < dx) { err += dx; ny += sy; }
    // A diagonal step needs both orthogonal neighbours clear too.
    if (nx !== x && ny !== y && (blocksSight(state, nx, y) || blocksSight(state, x, ny))) return false;
    x = nx; y = ny;
    if ((x !== b.x || y !== b.y) && blocksSight(state, x, y)) return false;
  }
  return true;
}

export { hasLineOfSight };

function playerInCover(state) {
  const p = state.player;
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => state.world.tiles[p.y + dy]?.[p.x + dx] === T.TREE);
}

function hurtPlayer(state, amount, source, log) {
  let dmg = amount;
  if (state.player.braced) { dmg = Math.max(1, Math.floor(dmg / 2)); state.player.braced = false; log.push(`Braced, you take only ${dmg} from ${source}.`); }
  else log.push(`${source} hits you for ${dmg}.`);
  state.player.hp -= dmg;
}

/** What a monster means to do next turn — shown to the player as its intent. */
export function computeIntent(state, m) {
  const p = state.player;
  const d = dist(m, p);
  if (!m.alive) return 'dead';
  if (m.asleep) return 'sleep';
  if (m.stunned > 0) return 'stunned';
  if (m.distracted) return 'distracted';
  switch (m.type) {
    case 'wolf': return d <= 1 ? 'bite' : 'stalk';
    case 'goat': {
      if (m.charging) return 'charge';
      const aligned = (m.x === p.x || m.y === p.y) && d >= 2 && d <= 4 && hasLineOfSight(state, m, p);
      return aligned ? 'windup' : d <= 1 ? 'butt' : 'stalk';
    }
    case 'bandit': return d <= 1 ? 'stab' : d <= 5 && hasLineOfSight(state, m, p) ? 'shoot' : 'stalk';
    case 'wraith': return state.player.gear.includes('lantern') && d <= 4 ? 'flee' : d <= 1 ? 'drain' : 'stalk';
    case 'beast': return m.hp <= m.maxHp * 0.3 ? 'flee' : d <= 1 ? 'bite' : 'stalk';
    case 'guardian': return d <= 1 ? 'smash' : 'stalk';
    default: return 'stalk';
  }
}

export const INTENT_TEXT = {
  bite: 'means to BITE', butt: 'means to BUTT', windup: 'is winding up to CHARGE — sidestep!',
  charge: 'is CHARGING', shoot: 'is AIMING a shot — find cover!', stab: 'means to STAB',
  drain: 'means to DRAIN you', smash: 'means to SMASH', stalk: 'is stalking closer',
  sleep: 'sleeps', stunned: 'is stunned', distracted: 'chases your stone', flee: 'is fleeing', dead: 'is dead',
};

/** One monster's turn. Appends narration to log; may end the run. */
export function monsterTurn(state, m, log) {
  const p = state.player;
  const rng = state.rng;
  const def = MONSTERS[m.type];
  if (!m.alive || state.outcome) return;
  if (m.asleep) return;
  if (m.stunned > 0) { m.stunned--; log.push(`The ${def.name} shakes its head, stunned.`); return; }
  if (m.distracted) {
    stepToward(state, m, m.distracted.x, m.distracted.y);
    m.distracted = null;
    return;
  }
  const d = dist(m, p);
  const active = d <= 9 || (state.phase === 'return' && m.type === 'wolf');
  if (!active) return;

  if (m.type === 'goat' && m.charging) {
    const { dx, dy } = m.charging;
    m.charging = null;
    let crashed = false;
    for (let i = 0; i < 5; i++) {
      const nx = m.x + dx, ny = m.y + dy;
      if (nx === p.x && ny === p.y) {
        hurtPlayer(state, rng.int(def.charge[0], def.charge[1]), 'The charging goat', log);
        crashed = true; break;
      }
      const t = state.world.tiles[ny]?.[nx];
      if (!passable(state.world.tiles, nx, ny) || t === T.SCREE || occupied(state, nx, ny, m)) {
        m.hp -= 3; m.stunned = 1; crashed = true;
        log.push(t === T.SCREE ? 'The goat skids on scree and crashes! It is stunned.' : 'The goat crashes into stone and staggers, stunned.');
        break;
      }
      m.x = nx; m.y = ny;
    }
    if (!crashed) log.push('The goat thunders past.');
    return;
  }

  switch (m.type) {
    case 'wolf': {
      if (d <= 1) hurtPlayer(state, rng.int(def.bite[0], def.bite[1]), 'The wolf', log);
      else stepToward(state, m, p.x, p.y);
      break;
    }
    case 'goat': {
      const aligned = (m.x === p.x || m.y === p.y) && d >= 2 && d <= 4 && hasLineOfSight(state, m, p);
      if (aligned) { m.charging = { dx: Math.sign(p.x - m.x), dy: Math.sign(p.y - m.y) }; log.push('The goat paws the ground, lining up a charge!'); }
      else if (d <= 1) hurtPlayer(state, rng.int(def.butt[0], def.butt[1]), 'The goat', log);
      else stepToward(state, m, p.x, p.y);
      break;
    }
    case 'bandit': {
      if (d <= 1) hurtPlayer(state, rng.int(def.stab[0], def.stab[1]), 'The bandit', log);
      else if (d <= 5 && hasLineOfSight(state, m, p)) {
        if (playerInCover(state) && rng.chance(0.6)) log.push('The bandit’s shot thunks into the pine beside you. Cover works.');
        else hurtPlayer(state, rng.int(def.shot[0], def.shot[1]), 'The bandit’s shot', log);
      } else if (d < 3) stepToward(state, m, p.x, p.y, true);
      else stepToward(state, m, p.x, p.y);
      break;
    }
    case 'wraith': {
      if (p.gear.includes('lantern') && d <= 4) { stepToward(state, m, p.x, p.y, true); log.push('The wraith shrinks from your lantern light.'); }
      else if (d <= 1) hurtPlayer(state, rng.int(def.drain[0], def.drain[1]), 'The wraith', log);
      else stepToward(state, m, p.x, p.y);
      break;
    }
    case 'beast': {
      if (m.hp <= m.maxHp * 0.3) {
        // Driven out: it bolts for the nearest door and is gone through it.
        const door = state.world.doors.reduce((best, dr) => (dist(m, dr) < dist(m, best) ? dr : best), state.world.doors[0]);
        if (m.x === door.x && m.y === door.y) { m.alive = false; m.drivenOut = true; log.push('The beast crashes through the pass and is gone — driven out!'); }
        else stepToward(state, m, door.x, door.y);
      } else if (d <= 1) {
        let dmg = rng.int(def.bite[0], def.bite[1]);
        if (p.gear.includes('lantern')) { dmg = Math.max(1, Math.floor(dmg / 2)); log.push('Your lantern light halves the beast’s bite.'); }
        hurtPlayer(state, dmg, 'The beast', log);
      } else stepToward(state, m, p.x, p.y);
      break;
    }
    case 'guardian': {
      if (d <= 1) hurtPlayer(state, rng.int(def.hit[0], def.hit[1]), 'The guardian', log);
      else stepToward(state, m, p.x, p.y);
      break;
    }
  }
}
