// playtest.mjs — headless playtests of the real engine.
// Runs the bot across many seeds, checks quest completion, death, the
// changed return, and edge cases (invalid actions, EOF-style no-ops).
// Usage: node tools/playtest.mjs [seedCount]

import { createGame, act } from '../game/src/game.js';
import { botAction } from '../game/src/bot.js';
import { playBotRun } from '../game/src/shots.js';

const seedCount = Number(process.argv[2] ?? 30);
let wins = 0, deaths = 0, unfinished = 0, crashes = 0;
const byQuest = {};
const failures = [];

for (let s = 1; s <= seedCount; s++) {
  try {
    const state = playBotRun(String(s), 1200);
    const q = state.questId;
    byQuest[q] = byQuest[q] || { runs: 0, wins: 0 };
    byQuest[q].runs++;
    if (state.outcome === 'won') { wins++; byQuest[q].wins++; }
    else if (state.outcome === 'dead') deaths++;
    else { unfinished++; failures.push(`seed ${s} (${q}): unfinished after ${state.turn} turns, phase=${state.phase}, hp=${state.player.hp}, regions=${state.visited.size}`); }
    // Invariants every finished run must keep.
    if (state.outcome === 'won' && state.visited.size < 5) failures.push(`seed ${s}: won visiting only ${state.visited.size} regions`);
    if (state.outcome === 'won' && !state.objectiveDone) failures.push(`seed ${s}: won without objective`);
  } catch (err) {
    crashes++;
    failures.push(`seed ${s}: CRASH ${err.message}`);
  }
}

// Edge cases: malformed actions must be ignored, never crash.
try {
  const st = createGame('edge');
  const before = st.turn;
  act(st, null); act(st, {}); act(st, { type: 'move', dx: 0, dy: 0 });
  act(st, { type: 'drop', slot: 99 }); act(st, { type: 'nonsense' });
  st.player.x = 1; st.player.y = 1;
  act(st, { type: 'move', dx: -1, dy: 0 }); // into the border wall: no turn spent
  if (st.turn !== before) failures.push('edge: wall bump or bad action spent a turn');
  act(st, { type: 'brace' });
  if (st.turn !== before + 1) failures.push('edge: brace did not spend exactly one turn');
  // Throwing with no stones and quaffing at full HP are refused politely.
  st.player.stones = 0;
  if (act(st, { type: 'throw' })) failures.push('edge: throw with 0 stones spent a turn');
  if (act(st, { type: 'quaff' })) failures.push('edge: quaff at full HP spent a turn');
} catch (err) {
  failures.push(`edge: CRASH ${err.message}`);
}

console.log(`seeds=${seedCount} wins=${wins} deaths=${deaths} unfinished=${unfinished} crashes=${crashes}`);
for (const [q, v] of Object.entries(byQuest)) console.log(`  ${q}: ${v.wins}/${v.runs} bot wins`);
if (failures.length) { console.log('FAILURES:'); for (const f of failures) console.log('  ' + f); }
else console.log('no invariant failures');
process.exitCode = crashes > 0 ? 1 : 0;
