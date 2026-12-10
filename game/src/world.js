// world.js — generates the seeded mountain pass: nine connected regions on
// one map, with terrain, doors, gear, monsters and the quest objective.
// The pass is a 3x3 grid of regions; seeded doors join neighbours so every
// region is reachable, and the return phase can change the pass under you.

import { GEAR_HOME } from './quests.js';

export const MAP_W = 66;
export const MAP_H = 33;
export const REGION_W = 22;
export const REGION_H = 11;

export const REGION_NAMES = [
  'Trailhead', 'Pine Shelf', 'Goat Ledge',
  'Shrine Hollow', 'Wind Gap', 'Dark Caves',
  'Icefall', 'Scree Slope', 'Summit Shrine',
];

// Terrain glyphs. Walls ring every region; doors (+) are the seeded passes.
export const T = {
  WALL: '#', FLOOR: '.', TREE: 'T', SCREE: '^', ICE: '=', LEDGE: '-',
  WATER: '~', DOOR: '+', CAMP: 'F', SHRINE: 'A', ROCKSLIDE: 'R',
};

export function regionOf(x, y) {
  const rx = Math.min(2, Math.floor(x / REGION_W));
  const ry = Math.min(2, Math.floor(y / REGION_H));
  return ry * 3 + rx + 1;
}

export function regionOrigin(region) {
  const i = region - 1;
  return { x: (i % 3) * REGION_W, y: Math.floor(i / 3) * REGION_H };
}

const key = (x, y) => x + ',' + y;

/**
 * Build the pass for a quest. Returns tiles, doors, placements and spawns.
 * rng: the run's generator (already advanced past quest choice).
 */
export function buildWorld(rng, questId) {
  const tiles = [];
  for (let y = 0; y < MAP_H; y++) tiles.push(new Array(MAP_W).fill(T.FLOOR));
  const set = (x, y, t) => { tiles[y][x] = t; };
  const at = (x, y) => tiles[y][x];

  // Region walls: full borders, then seeded doors punched through.
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1) set(x, y, T.WALL);
      else if (x % REGION_W === 0 || y % REGION_H === 0) set(x, y, T.WALL);
    }
  }
  const doors = [];
  const punchDoor = (x, y, between) => { set(x, y, T.DOOR); doors.push({ x, y, between }); };
  // Vertical borders between columns (x = 22 and 44), one door per region row.
  for (const bx of [REGION_W, REGION_W * 2]) {
    for (let ry = 0; ry < 3; ry++) {
      const y = ry * REGION_H + rng.int(3, REGION_H - 4);
      punchDoor(bx, y, [regionOf(bx - 1, y), regionOf(bx + 1, y)]);
    }
  }
  // Horizontal borders between rows (y = 11 and 22), one door per region column.
  for (const by of [REGION_H, REGION_H * 2]) {
    for (let rx = 0; rx < 3; rx++) {
      const x = rx * REGION_W + rng.int(4, REGION_W - 5);
      punchDoor(x, by, [regionOf(x, by - 1), regionOf(x, by + 1)]);
    }
  }

  // Scatter terrain by region theme, keeping door approaches clear.
  const nearDoor = (x, y) => doors.some((d) => Math.abs(d.x - x) + Math.abs(d.y - y) <= 2);
  const scatter = (region, glyph, count) => {
    const o = regionOrigin(region);
    let placed = 0, guard = 0;
    while (placed < count && guard++ < 400) {
      const x = o.x + rng.int(2, REGION_W - 3);
      const y = o.y + rng.int(2, REGION_H - 3);
      if (at(x, y) === T.FLOOR && !nearDoor(x, y)) { set(x, y, glyph); placed++; }
    }
  };
  scatter(1, T.TREE, 6);
  scatter(2, T.TREE, 26);           // Pine Shelf: cover for the wolf fight
  scatter(3, T.SCREE, 22);          // Goat Ledge: scree to sidestep charges onto
  scatter(3, T.TREE, 5);
  scatter(4, T.TREE, 8);
  scatter(4, T.WATER, 5);
  scatter(5, T.LEDGE, 30);          // Wind Gap: ledges the rope makes safe
  scatter(5, T.SCREE, 6);
  scatter(6, T.WALL, 16);           // Dark Caves: rock pillars in the dark
  scatter(7, T.ICE, 34);            // Icefall: crampon country
  scatter(8, T.SCREE, 30);          // Scree Slope
  scatter(8, T.TREE, 4);
  scatter(9, T.SCREE, 8);
  scatter(9, T.TREE, 5);

  // Landmarks.
  const start = { x: 4, y: 5 };
  set(start.x, start.y, T.CAMP);
  const hollow = regionOrigin(4);
  const shrine = { x: hollow.x + 11, y: hollow.y + 5 };
  set(shrine.x, shrine.y, T.SHRINE);
  const summit = regionOrigin(9);
  const objective = { x: summit.x + 15, y: summit.y + 5 };
  // The objective and its guardian's post must be standable ground.
  set(objective.x, objective.y, T.FLOOR);
  set(objective.x + 2, objective.y, T.FLOOR);
  const clueCamp = { x: regionOrigin(5).x + 4, y: regionOrigin(5).y + 3 };
  set(clueCamp.x, clueCamp.y, T.CAMP);

  // A free floor tile inside a region, away from doors and landmarks.
  const freeTile = (region, taken) => {
    const o = regionOrigin(region);
    for (let tries = 0; tries < 300; tries++) {
      const x = o.x + rng.int(2, REGION_W - 3);
      const y = o.y + rng.int(2, REGION_H - 3);
      if (at(x, y) !== T.FLOOR || nearDoor(x, y)) continue;
      if (taken.has(key(x, y))) continue;
      taken.add(key(x, y));
      return { x, y };
    }
    return { x: o.x + 3, y: o.y + 3 };
  };

  const taken = new Set([key(start.x, start.y), key(shrine.x, shrine.y), key(objective.x, objective.y), key(clueCamp.x, clueCamp.y)]);

  // Gear in its home regions, plus supplies spread along the road.
  const items = [];
  for (const [gearId, region] of Object.entries(GEAR_HOME)) {
    const p = freeTile(region, taken);
    items.push({ kind: 'gear', gearId, x: p.x, y: p.y });
  }
  for (const region of [2, 4, 6, 8]) {
    const p = freeTile(region, taken);
    items.push({ kind: 'potion', x: p.x, y: p.y });
  }
  for (const region of [3, 5, 7, 9]) {
    const p = freeTile(region, taken);
    items.push({ kind: 'stones', x: p.x, y: p.y });
  }

  // Monster spawns per region: ordinary encounters first, the summit last.
  const spawns = [];
  const spawn = (type, region, n) => {
    for (let i = 0; i < n; i++) { const p = freeTile(region, taken); spawns.push({ type, x: p.x, y: p.y }); }
  };
  spawn('wolf', 2, 2);
  spawn('goat', 3, 2);
  spawn('bandit', 4, 1);
  spawn('goat', 5, 1);
  spawn('wolf', 5, 1);
  spawn('wraith', 6, 2);
  spawn('wolf', 7, 1);
  spawn('bandit', 8, 2);
  spawn('goat', 8, 1);
  if (questId === 'beast') spawns.push({ type: 'beast', x: objective.x + 2, y: objective.y });
  if (questId === 'relic') spawns.push({ type: 'guardian', x: objective.x + 2, y: objective.y, asleep: true });
  if (questId === 'curse') spawns.push({ type: 'wraith', x: objective.x + 2, y: objective.y });

  return {
    tiles, doors, start, shrine, objective, clueCamp, items, spawns,
    objectiveGlyph: questId === 'relic' ? 'Ω' : questId === 'curse' ? 'Ψ' : null,
  };
}

/** Tiles a creature may stand on. Walls, trees, water and rockslides block. */
export function passable(tiles, x, y) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return false;
  const t = tiles[y][x];
  return t !== T.WALL && t !== T.TREE && t !== T.WATER && t !== T.ROCKSLIDE && t !== T.SHRINE;
}

/**
 * The return journey: the pass changes once the objective is done.
 * A rockslide seals one door on the road home, storm ice spreads in the
 * Icefall, and wolves pick up the trail. Returns log lines describing it.
 */
export function changePassForReturn(world, rng) {
  const lines = [];
  // Seal a door between the summit side and home, but never the only way:
  // the grid always leaves the other column/row route open.
  const candidates = world.doors.filter((d) => d.between.includes(9) || d.between.includes(8) || d.between.includes(6));
  const door = rng.pick(candidates.length ? candidates : world.doors);
  world.tiles[door.y][door.x] = T.ROCKSLIDE;
  lines.push(`A rockslide seals the pass between Region ${door.between[0]} and Region ${door.between[1]}. Find another way home.`);
  let spread = 0;
  for (let y = 0; y < MAP_H && spread < 12; y++) {
    for (let x = 0; x < MAP_W && spread < 12; x++) {
      if (regionOf(x, y) === 7 && world.tiles[y][x] === T.FLOOR && rng.chance(0.3)) {
        world.tiles[y][x] = T.ICE; spread++;
      }
    }
  }
  lines.push('A storm rolls over the pass: wind shoves you west on the high ground, and fresh ice sheets the Icefall.');
  lines.push('Wolves have your scent. They will hunt you on the road home.');
  return { lines, sealedDoor: door };
}
