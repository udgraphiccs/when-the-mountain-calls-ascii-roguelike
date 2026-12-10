// main.js — boots the game in the browser: canvas map, side panel with the
// seed/region/quest/clue/gear, keyboard turns, autoplay demo, shot modes.

import { createGame, act, describeEncounter, regionNameAt } from './game.js';
import { drawMap, drawTitle, drawEnd, VIEW_W, VIEW_H } from './render.js';
import { keyToCommand } from './input.js';
import { botAction } from './bot.js';
import { setupShot } from './shots.js';
import { GEAR } from './quests.js';

const canvas = document.getElementById('map');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const el = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

let state;
let mode = 'title'; // title | play | end
let autoplay = false;
let autoplayTimer = null;

function newRun(seed) {
  state = createGame(seed || params.get('seed') || String(Math.floor(Math.random() * 90000) + 1));
  mode = 'title';
  render();
}

function hpBar(p) {
  const filled = Math.round((p.hp / p.maxHp) * 12);
  return '[' + '#'.repeat(Math.max(0, filled)) + '-'.repeat(Math.max(0, 12 - filled)) + ']';
}

function renderPanel() {
  const p = state.player;
  const region = regionNameAt(state);
  el('seed-line').textContent = `Seed ${state.seed} · Turn ${state.turn} · ${state.phase === 'return' ? 'RETURN' : 'OUTBOUND'}`;
  el('region-line').textContent = `Region ${region.n} of 9 — ${region.name}`;
  el('quest-line').textContent = `Quest: ${state.quest.name}`;
  el('goal-line').textContent = state.phase === 'return'
    ? 'The deed is done. Reach the Trailhead camp (F) in Region 1 — the pass has changed.'
    : state.quest.goal;
  el('clue-line').textContent = state.clueRead
    ? `True clue: ${state.quest.clue}`
    : 'True clue: not yet found — seek the campfire (F) in Region 5, the Wind Gap.';
  el('hp-line').textContent = `HP ${Math.max(0, p.hp)}/${p.maxHp} ${hpBar(p)}`;
  el('supplies-line').textContent = `Draughts (Q): ${p.potions} · Stones (T): ${p.stones}${p.carrying ? ' · Carrying: ' + (p.carrying === 'relic' ? 'Sun Relic Ω' : 'Cursed Idol Ψ') : ''}`;
  const gearList = el('gear-list');
  gearList.innerHTML = '';
  for (let i = 0; i < 3; i++) {
    const li = document.createElement('li');
    const g = p.gear[i];
    li.textContent = g ? `${i + 1}. ${GEAR[g].glyph} ${GEAR[g].name} — ${GEAR[g].helps}` : `${i + 1}. (empty pack slot)`;
    gearList.appendChild(li);
  }
  const enc = describeEncounter(state);
  el('encounter-line').textContent = enc
    ? `ENCOUNTER: ${enc.name} (HP ${enc.hp}/${enc.maxHp}) ${enc.intent}. ${enc.choices}`
    : 'No monster near. The pass is quiet — for now.';
  el('encounter-line').className = enc ? 'encounter hot' : 'encounter';
  el('log').innerHTML = state.log.slice(-5).map((l) => `<div>${l.replace(/</g, '&lt;')}</div>`).join('');
}

function render() {
  drawMap(ctx, state);
  if (mode === 'title') drawTitle(ctx, state);
  if (mode === 'end' || state.outcome) drawEnd(ctx, state);
  renderPanel();
}

function setAutoplay(on) {
  autoplay = on;
  el('autoplay-line').textContent = on ? 'Autoplay ON (A to stop) — the bot climbs.' : 'Press A for autoplay demo.';
  if (autoplayTimer) { clearInterval(autoplayTimer); autoplayTimer = null; }
  if (on) {
    if (mode === 'title') mode = 'play';
    autoplayTimer = setInterval(() => {
      if (state.outcome) { setAutoplay(false); mode = 'end'; render(); return; }
      act(state, botAction(state));
      if (state.outcome) mode = 'end';
      render();
    }, 110);
  }
}

window.addEventListener('keydown', (event) => {
  const cmd = keyToCommand(event);
  if (!cmd) return; // unknown keys do nothing
  event.preventDefault();
  if (cmd.ui === 'confirm') {
    if (mode === 'title') { mode = 'play'; render(); }
    else if (state.outcome) { newRun(state.seed); mode = 'play'; render(); }
    return;
  }
  if (cmd.ui === 'new-seed') { setAutoplay(false); newRun(String(Math.floor(Math.random() * 90000) + 1)); mode = 'play'; render(); return; }
  if (cmd.ui === 'autoplay') { setAutoplay(!autoplay); render(); return; }
  if (mode === 'title') { mode = 'play'; }
  if (cmd.action) {
    act(state, cmd.action);
    if (state.outcome) mode = 'end';
    render();
  }
});

el('seed-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const value = el('seed-input').value.trim();
  if (value) { setAutoplay(false); newRun(value); mode = 'play'; render(); }
});

if (shot) {
  const setup = setupShot(shot);
  state = setup.state;
  mode = setup.mode;
  render();
  document.body.dataset.shotReady = '1';
} else {
  newRun(params.get('seed') || '7');
}
