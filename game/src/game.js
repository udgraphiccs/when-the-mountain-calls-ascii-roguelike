// game.js — the run itself: state, player actions, hazards, quest progress.
// Pure logic with no DOM, so the same engine drives the browser game, the
// screenshot setups and the headless playtest harness.

import { makeRng } from './rng.js';
import { QUESTS, GEAR, PACK_LIMIT } from './quests.js';
import { buildWorld, changePassForReturn, passable, regionOf, REGION_NAMES, T } from './world.js';
import { makeMonster, monsterTurn, computeIntent, monsterAt, INTENT_TEXT, MONSTERS } from './combat.js';

export function createGame(seedText) {
  const seed = String(seedText ?? '1');
  const worldRng = makeRng(seed + ':world');
  const questId = worldRng.pick(['relic', 'curse', 'beast']);
  const world = buildWorld(worldRng, questId);
  const state = {
    seed, questId, quest: QUESTS[questId],
    rng: makeRng(seed + ':play'),
    world,
    player: {
      x: world.start.x, y: world.start.y, hp: 26, maxHp: 26,
      potions: 2, stones: 3, gear: [], braced: false, carrying: null,
    },
    monsters: world.spawns.map((s) => makeMonster(s.type, s.x, s.y, s)),
    turn: 0, phase: 'outbound', outcome: null,
    clueRead: false, curseBroken: false, objectiveDone: false,
    visited: new Set([1]), kills: 0,
    log: [
      `The mountain calls. Quest: ${QUESTS[questId].name}.`,
      'Cross the nine regions to Region 9, do the deed, and come home to this camp.',
      'A true clue waits at the Wind Gap camp in Region 5. Gear along the road opens the dangers ahead.',
      'First steps: east to the Pine Shelf (Region 2) for the Ward Charm, or south to Shrine Hollow (Region 4) for the Storm Lantern. Your pack holds 3 pieces — choose.',
    ],
  };
  refreshIntents(state);
  return state;
}

function refreshIntents(state) {
  for (const m of state.monsters) m.intent = computeIntent(state, m);
}

function say(state, line) { state.log.push(line); }

function beginReturn(state) {
  state.phase = 'return';
  state.objectiveDone = true;
  const { lines } = changePassForReturn(state.world, state.rng);
  for (const line of lines) say(state, line);
  say(state, 'RETURN: reach the Trailhead camp in Region 1 to end the run in victory.');
}

function checkObjective(state) {
  if (state.objectiveDone) return;
  if (state.questId === 'beast') {
    const beast = state.monsters.find((m) => m.type === 'beast');
    if (beast && (!beast.alive)) { say(state, beast.drivenOut ? 'The pass is rid of its beast.' : 'The beast is slain.'); beginReturn(state); }
  }
  if (state.questId === 'curse' && state.curseBroken) beginReturn(state);
}

function endTurn(state) {
  state.turn++;
  const p = state.player;
  // The curse drinks strength from a bare-handed carrier (the clue is true).
  if (p.carrying === 'idol' && !p.gear.includes('charm') && state.turn % 4 === 0) {
    p.hp -= 1;
    say(state, 'The idol drinks your strength (-1 HP). The Ward Charm would stop this.');
  }
  // Return storm: wind shoves you west on high ground unless roped.
  if (state.phase === 'return' && state.turn % 3 === 0 && !p.gear.includes('rope')) {
    const region = regionOf(p.x, p.y);
    if ([5, 7, 8, 9].includes(region) && passable(state.world.tiles, p.x - 1, p.y) && !monsterAt(state, p.x - 1, p.y)) {
      p.x -= 1;
      say(state, 'Storm wind shoves you west. A rope would anchor you.');
    }
  }
  for (const m of state.monsters) {
    monsterTurn(state, m, state.log);
    if (p.hp <= 0) break;
  }
  checkObjective(state);
  if (p.hp <= 0 && !state.outcome) {
    state.outcome = 'dead';
    say(state, `You fall in Region ${regionOf(p.x, p.y)} (${REGION_NAMES[regionOf(p.x, p.y) - 1]}). The mountain keeps its secret.`);
  }
  if (state.phase === 'return' && !state.outcome && p.x === state.world.start.x && p.y === state.world.start.y) {
    state.outcome = 'won';
    say(state, 'You reach the Trailhead camp, deed done. The mountain lets you go.');
  }
  // Braced stance persists until spent: halving a hit or powering a strike.
  refreshIntents(state);
}

function attack(state, m) {
  const p = state.player;
  const def = MONSTERS[m.type];
  let dmg = state.rng.int(3, 6);
  if (p.braced) { dmg += 2; p.braced = false; say(state, 'From a braced stance, your blow lands harder.'); }
  if ((m.type === 'beast' || m.type === 'wraith') && p.gear.includes('blade')) { dmg += 3; say(state, 'The Silvered Blade bites deep.'); }
  else if (m.type === 'wraith') { dmg = state.rng.int(1, 2); say(state, 'Plain steel barely marks the wraith.'); }
  else if (m.type === 'beast') { dmg = state.rng.int(2, 4); say(state, 'The beast shrugs off ordinary steel.'); }
  m.hp -= dmg;
  say(state, `You strike the ${def.name} for ${dmg}.`);
  if (m.hp <= 0 && m.alive) {
    m.alive = false; state.kills++;
    say(state, `The ${def.name} falls.`);
    if (state.rng.chance(0.4)) { p.stones += 2; say(state, 'You gather 2 loose stones.'); }
  }
  checkObjective(state);
}

function tryPickup(state) {
  const p = state.player;
  const idx = state.world.items.findIndex((i) => i.x === p.x && i.y === p.y);
  if (idx < 0) return;
  const item = state.world.items[idx];
  if (item.kind === 'potion') { p.potions++; state.world.items.splice(idx, 1); say(state, 'Picked up a healing draught (Q to drink).'); }
  else if (item.kind === 'stones') { p.stones += 3; state.world.items.splice(idx, 1); say(state, 'Picked up 3 throwing stones (T to throw).'); }
  else if (item.kind === 'gear') {
    const g = GEAR[item.gearId];
    if (p.gear.length >= PACK_LIMIT) {
      say(state, `Your pack is full (${PACK_LIMIT}). Press 1-3 to drop a piece, then step here again for the ${g.name}.`);
    } else {
      p.gear.push(item.gearId); state.world.items.splice(idx, 1);
      say(state, `Took the ${g.name}. ${g.helps}`);
    }
  }
}

function onEnterTile(state) {
  const p = state.player;
  const region = regionOf(p.x, p.y);
  if (!state.visited.has(region)) {
    state.visited.add(region);
    say(state, `Region ${region} of 9: ${REGION_NAMES[region - 1]}.`);
  }
  if (p.x === state.world.clueCamp.x && p.y === state.world.clueCamp.y && !state.clueRead) {
    state.clueRead = true;
    say(state, `Carved at the Wind Gap camp, a true clue: ${state.quest.clue}`);
  }
  const obj = state.world.objective;
  if (p.x === obj.x && p.y === obj.y) {
    if (state.questId === 'relic' && p.carrying !== 'relic') {
      p.carrying = 'relic';
      const guardian = state.monsters.find((m) => m.type === 'guardian');
      if (guardian) { guardian.asleep = false; say(state, p.braced ? 'You lift the Sun Relic. The guardian wakes — but you are braced.' : 'You lift the Sun Relic. The guardian wakes!'); }
      beginReturn(state);
    } else if (state.questId === 'curse' && p.carrying !== 'idol' && !state.curseBroken) {
      p.carrying = 'idol';
      say(state, 'You take up the Cursed Idol. Carry it to the shrine in Region 4 (Shrine Hollow).');
      if (!p.gear.includes('charm')) say(state, 'Without the Ward Charm, it will drink your strength on the road.');
    }
  }
  tryPickup(state);
}

function tryMove(state, dx, dy) {
  const p = state.player;
  const nx = p.x + dx, ny = p.y + dy;
  const m = monsterAt(state, nx, ny);
  if (m) { attack(state, m); return true; }
  // The shrine: walking into it with the idol attempts the breaking.
  if (state.world.tiles[ny]?.[nx] === T.SHRINE) {
    if (p.carrying === 'idol') {
      if (p.gear.includes('charm')) {
        p.carrying = null; state.curseBroken = true;
        say(state, 'Under the Ward Charm’s shelter, you set the idol on the shrine. The curse breaks like ice.');
        checkObjective(state);
      } else say(state, 'The shrine rejects the idol from bare hands. You need the Ward Charm (Region 2).');
    } else say(state, 'An old shrine. ' + (state.questId === 'curse' ? 'Bring the Cursed Idol here, warded.' : 'Travellers leave stones here for luck.'));
    return true;
  }
  if (!passable(state.world.tiles, nx, ny)) {
    say(state, 'The way is blocked.');
    return false; // bumping a wall costs no turn
  }
  const tile = state.world.tiles[ny][nx];
  if (tile === T.LEDGE && !p.gear.includes('rope') && state.rng.chance(0.35)) {
    say(state, 'Wind tears at the ledge and shoves you back. A Climbing Rope would make this safe.');
    return true;
  }
  p.x = nx; p.y = ny;
  if (tile === T.ICE && !p.gear.includes('crampons') && state.rng.chance(0.4)) {
    p.hp -= 1;
    const sx = p.x + dx, sy = p.y + dy;
    if (passable(state.world.tiles, sx, sy) && !monsterAt(state, sx, sy)) { p.x = sx; p.y = sy; }
    say(state, 'You slip on the ice (-1 HP). Crampons would bite here.');
  }
  if (tile === T.SCREE) say(state, 'Loose scree underfoot — safe for you, treacherous for charging goats and the beast.');
  onEnterTile(state);
  return true;
}

/**
 * Apply one player action. Returns true when a turn was spent.
 * Actions: {type:'move',dx,dy} {type:'brace'} {type:'wait'} {type:'throw'}
 * {type:'quaff'} {type:'drop',slot}
 */
export function act(state, action) {
  if (!state || state.outcome || !action || typeof action.type !== 'string') return false;
  const p = state.player;
  let spent = false;
  switch (action.type) {
    case 'move': {
      const dx = Math.sign(action.dx || 0), dy = Math.sign(action.dy || 0);
      if (dx === 0 && dy === 0) return false;
      spent = tryMove(state, dx, dy);
      break;
    }
    case 'brace':
      p.braced = true;
      say(state, 'You set your feet and brace: the next blow is halved, your next strike is stronger.');
      spent = true;
      break;
    case 'wait':
      say(state, 'You wait a turn, watching the pass.');
      spent = true;
      break;
    case 'throw': {
      if (p.stones <= 0) { say(state, 'No stones left to throw.'); return false; }
      const near = state.monsters.filter((m) => m.alive && !m.asleep)
        .sort((a, b) => (Math.abs(a.x - p.x) + Math.abs(a.y - p.y)) - (Math.abs(b.x - p.x) + Math.abs(b.y - p.y)))[0];
      p.stones--;
      if (near && Math.abs(near.x - p.x) + Math.abs(near.y - p.y) <= 5) {
        near.hp -= 2;
        near.distracted = { x: near.x + Math.sign(near.x - p.x), y: near.y + Math.sign(near.y - p.y) };
        say(state, `Your stone cracks the ${MONSTERS[near.type].name} for 2 and draws its eye away.`);
        if (near.hp <= 0) { near.alive = false; state.kills++; say(state, `The ${MONSTERS[near.type].name} falls.`); checkObjective(state); }
      } else say(state, 'Your stone clatters away into the pass.');
      spent = true;
      break;
    }
    case 'quaff':
      if (p.potions <= 0) { say(state, 'No draughts left.'); return false; }
      if (p.hp >= p.maxHp) { say(state, 'You are already hale.'); return false; }
      p.potions--; p.hp = Math.min(p.maxHp, p.hp + 10);
      say(state, `You drink a draught and recover to ${p.hp} HP.`);
      spent = true;
      break;
    case 'drop': {
      const slot = action.slot | 0;
      if (slot < 0 || slot >= p.gear.length) return false;
      const gearId = p.gear.splice(slot, 1)[0];
      state.world.items.push({ kind: 'gear', gearId, x: p.x, y: p.y });
      say(state, `You set down the ${GEAR[gearId].name}.`);
      return false; // rearranging the pack is free
    }
    default:
      return false;
  }
  if (spent && !state.outcome) endTurn(state);
  return spent;
}

/** The nearest live monster and what the player can do about it — for the UI. */
export function describeEncounter(state) {
  const p = state.player;
  const near = state.monsters.filter((m) => m.alive)
    .sort((a, b) => (Math.abs(a.x - p.x) + Math.abs(a.y - p.y)) - (Math.abs(b.x - p.x) + Math.abs(b.y - p.y)))[0];
  if (!near) return null;
  const d = Math.abs(near.x - p.x) + Math.abs(near.y - p.y);
  if (d > 6) return null;
  return {
    name: MONSTERS[near.type].name, hp: near.hp, maxHp: near.maxHp, distance: d,
    intent: INTENT_TEXT[near.intent] || near.intent,
    choices: 'Choices: move into it to strike · . brace · T throw a stone · step to cover or scree · Q drink',
  };
}

export function regionNameAt(state) {
  const r = regionOf(state.player.x, state.player.y);
  return { n: r, name: REGION_NAMES[r - 1] };
}
