// render.js — draws the pass as coloured ASCII on a canvas, plus the title
// and end-of-run overlays. The side panel (DOM, in main.js) carries the
// seed, region, quest, clue and gear in crisp text beside the map.

import { MAP_W, MAP_H, REGION_W, REGION_H, regionOf, T } from './world.js';
import { GEAR } from './quests.js';

export const VIEW_W = 800;
export const VIEW_H = 720;
const MAP_X = 10, MAP_Y = 54;
const CELL_W = 11.8, CELL_H = 19.6;

const COLORS = {
  bg: '#10151d', panel: '#171e29', ink: '#e8eef6', dim: '#8fa3b8',
  wall: '#5b6b7d', floor: '#39434f', tree: '#57b26a', scree: '#c9a45c',
  ice: '#9fd8ef', ledge: '#d8b26a', water: '#4d8fd1', door: '#e8eef6',
  camp: '#ffb454', shrine: '#d9a7ff', rockslide: '#e06c5c',
  player: '#ffe45c', monster: '#ff7a6b', beast: '#ff4d6d', item: '#7ee2a8',
  objective: '#ffd166', intent: '#ff5c5c', regionLine: '#232e3d',
};

const exploredByState = new WeakMap();
function exploredSet(state) {
  let set = exploredByState.get(state);
  if (!set) { set = new Set(); exploredByState.set(state, set); }
  return set;
}

/** Mark every tile in visited regions as explored (used by shot setups). */
export function exploreRegions(state, regions) {
  const set = exploredSet(state);
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    if (regions.includes(regionOf(x, y))) set.add(x + ',' + y);
  }
}

function sightRadius(state) {
  return state.player.gear.includes('lantern') ? 9 : 4;
}

function isVisible(state, x, y) {
  const p = state.player;
  // Above ground the whole pass reads at a glance; the Dark Caves (Region 6)
  // are truly dark without a lantern.
  if (regionOf(x, y) !== 6) return true;
  const d = Math.max(Math.abs(x - p.x), Math.abs(y - p.y));
  return d <= sightRadius(state);
}

function tileGlyph(state, x, y) {
  const t = state.world.tiles[y][x];
  return t === T.FLOOR ? '·' : t;
}

function tileColor(state, x, y, dimmed) {
  const t = state.world.tiles[y][x];
  let c = COLORS.floor;
  if (t === T.WALL) c = COLORS.wall;
  else if (t === T.TREE) c = COLORS.tree;
  else if (t === T.SCREE) c = COLORS.scree;
  else if (t === T.ICE) c = COLORS.ice;
  else if (t === T.LEDGE) c = COLORS.ledge;
  else if (t === T.WATER) c = COLORS.water;
  else if (t === T.DOOR) c = COLORS.door;
  else if (t === T.CAMP) c = COLORS.camp;
  else if (t === T.SHRINE) c = COLORS.shrine;
  else if (t === T.ROCKSLIDE) c = COLORS.rockslide;
  return dimmed ? c + '55' : c;
}

export function drawMap(ctx, state) {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Title bar.
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(0, 0, VIEW_W, 44);
  ctx.fillStyle = COLORS.ink;
  ctx.font = 'bold 21px ui-monospace, Menlo, Consolas, monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText('WHEN THE MOUNTAIN CALLS', 14, 23);
  ctx.font = '14px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillStyle = COLORS.dim;
  const phase = state.phase === 'return' ? 'RETURN — the pass has changed' : 'OUTBOUND';
  ctx.textAlign = 'right';
  ctx.fillText(`seed ${state.seed} · turn ${state.turn} · ${phase}`, VIEW_W - 12, 23);
  ctx.textAlign = 'left';

  const explored = exploredSet(state);
  ctx.font = '16px ui-monospace, Menlo, Consolas, monospace';
  // Region grid lines.
  ctx.strokeStyle = COLORS.regionLine;
  ctx.lineWidth = 1;
  for (let i = 1; i < 3; i++) {
    ctx.beginPath(); ctx.moveTo(MAP_X + i * REGION_W * CELL_W, MAP_Y); ctx.lineTo(MAP_X + i * REGION_W * CELL_W, MAP_Y + MAP_H * CELL_H); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(MAP_X, MAP_Y + i * REGION_H * CELL_H); ctx.lineTo(MAP_X + MAP_W * CELL_W, MAP_Y + i * REGION_H * CELL_H); ctx.stroke();
  }
  // Region numbers in each region's corner.
  ctx.font = '11px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillStyle = COLORS.dim;
  for (let r = 1; r <= 9; r++) {
    const rx = (r - 1) % 3, ry = Math.floor((r - 1) / 3);
    ctx.fillText(String(r), MAP_X + rx * REGION_W * CELL_W + 3, MAP_Y + ry * REGION_H * CELL_H + 8);
  }

  ctx.font = '16px ui-monospace, Menlo, Consolas, monospace';
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const visible = isVisible(state, x, y);
      if (visible) explored.add(x + ',' + y);
      if (!visible && !explored.has(x + ',' + y)) continue;
      const dimmed = !visible;
      ctx.fillStyle = tileColor(state, x, y, dimmed);
      ctx.fillText(tileGlyph(state, x, y), MAP_X + x * CELL_W, MAP_Y + y * CELL_H + CELL_H / 2);
    }
  }
  // Items and the quest objective.
  for (const item of state.world.items) {
    if (!isVisible(state, item.x, item.y)) continue;
    ctx.fillStyle = COLORS.item;
    const glyph = item.kind === 'gear' ? GEAR[item.gearId].glyph : item.kind === 'potion' ? '!' : 'o';
    ctx.fillText(glyph, MAP_X + item.x * CELL_W, MAP_Y + item.y * CELL_H + CELL_H / 2);
  }
  const obj = state.world.objective;
  if (state.world.objectiveGlyph && isVisible(state, obj.x, obj.y)) {
    const taken = state.player.carrying === 'relic' || state.player.carrying === 'idol' || state.curseBroken;
    if (!taken) {
      ctx.fillStyle = COLORS.objective;
      ctx.fillText(state.world.objectiveGlyph, MAP_X + obj.x * CELL_W, MAP_Y + obj.y * CELL_H + CELL_H / 2);
    }
  }
  // Monsters with intent markers: ! means danger next turn, ? stalking.
  for (const m of state.monsters) {
    if (!m.alive || !isVisible(state, m.x, m.y)) continue;
    ctx.fillStyle = m.type === 'beast' || m.type === 'guardian' ? COLORS.beast : COLORS.monster;
    const glyph = { wolf: 'w', goat: 'g', bandit: 'b', wraith: 'W', beast: 'B', guardian: 'G' }[m.type];
    ctx.fillText(glyph, MAP_X + m.x * CELL_W, MAP_Y + m.y * CELL_H + CELL_H / 2);
    const danger = ['bite', 'charge', 'windup', 'shoot', 'drain', 'smash', 'butt', 'stab'].includes(m.intent);
    if (danger || m.intent === 'stalk') {
      ctx.fillStyle = danger ? COLORS.intent : COLORS.dim;
      ctx.font = 'bold 11px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillText(danger ? '!' : '?', MAP_X + m.x * CELL_W + 7, MAP_Y + m.y * CELL_H + 5);
      ctx.font = '16px ui-monospace, Menlo, Consolas, monospace';
    }
  }
  // The adventurer.
  const p = state.player;
  ctx.fillStyle = COLORS.player;
  ctx.font = 'bold 17px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText('@', MAP_X + p.x * CELL_W - 1, MAP_Y + p.y * CELL_H + CELL_H / 2);
  ctx.strokeStyle = COLORS.player;
  ctx.strokeRect(MAP_X + p.x * CELL_W - 2, MAP_Y + p.y * CELL_H + 1, CELL_W + 3, CELL_H - 2);
  // Return storm banner over the high ground.
  if (state.phase === 'return') {
    ctx.fillStyle = 'rgba(224,108,92,0.16)';
    ctx.fillRect(MAP_X, MAP_Y, MAP_W * CELL_W, MAP_H * CELL_H);
  }
}

function overlayBox(ctx, w, h) {
  const x = (VIEW_W - w) / 2, y = (VIEW_H - h) / 2;
  ctx.fillStyle = 'rgba(13,18,26,0.94)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = COLORS.camp;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  return { x, y, w, h };
}

export function drawTitle(ctx, state) {
  const { x, y, w } = overlayBox(ctx, 640, 470);
  let cy = y + 44;
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.camp;
  ctx.font = 'bold 30px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText('WHEN THE MOUNTAIN CALLS', x + w / 2, cy); cy += 30;
  ctx.fillStyle = COLORS.ink;
  ctx.font = '16px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText('an ASCII roguelike of nine regions', x + w / 2, cy); cy += 42;
  ctx.textAlign = 'left';
  const lines = [
    `Seed ${state.seed} · Quest: ${state.quest.name}`,
    '',
    'Cross the seeded pass from the Trailhead (Region 1)',
    'to the Summit Shrine (Region 9), do the deed,',
    'then come home — the pass changes on the way back.',
    '',
    'Move: arrows / WASD · diagonals Y U B N',
    'Bump a monster to strike · . brace · T throw stone',
    'Q drink draught · 1-3 drop gear · A autoplay',
    '',
    'Every monster shows its intent (! = danger).',
    'Gear opens dangers: your pack holds only 3 pieces.',
    '',
    'Press ENTER to climb.',
  ];
  ctx.font = '15px ui-monospace, Menlo, Consolas, monospace';
  for (const line of lines) { ctx.fillText(line, x + 36, cy); cy += 24; }
  ctx.fillStyle = COLORS.dim;
  ctx.font = '12px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText('Credits: all ASCII art and code original to this entry; no external assets.', x + 36, cy + 8);
  ctx.textAlign = 'left';
}

export function drawEnd(ctx, state) {
  const won = state.outcome === 'won';
  const { x, y, w } = overlayBox(ctx, 600, 420);
  let cy = y + 52;
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? COLORS.item : COLORS.beast;
  ctx.font = 'bold 30px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText(won ? 'THE DEED IS DONE' : 'THE MOUNTAIN KEEPS YOU', x + w / 2, cy); cy += 40;
  ctx.fillStyle = COLORS.ink;
  ctx.font = '16px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText(won ? 'You came home over a changed pass.' : 'Death ends the run.', x + w / 2, cy); cy += 44;
  ctx.textAlign = 'left';
  ctx.font = '15px ui-monospace, Menlo, Consolas, monospace';
  const lines = [
    `Outcome: ${won ? 'VICTORY' : 'DEATH'} — ${state.quest.name}`,
    `Seed: ${state.seed}`,
    `Turns: ${state.turn} · Regions visited: ${state.visited.size} of 9`,
    `Monsters felled: ${state.kills} · HP left: ${Math.max(0, state.player.hp)}/${state.player.maxHp}`,
    `Clue found: ${state.clueRead ? 'yes — and it was true' : 'no'}`,
    `Gear carried home: ${state.player.gear.map((g) => GEAR[g].name).join(', ') || 'none'}`,
    '',
    'Press R for a new seed, ENTER to replay this one.',
  ];
  for (const line of lines) { ctx.fillText(line, x + 36, cy); cy += 26; }
  ctx.fillStyle = COLORS.dim;
  ctx.font = '12px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText('Credits: all ASCII art and code original to this entry; no external assets.', x + 36, cy + 10);
  ctx.textAlign = 'left';
}
