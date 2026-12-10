// quests.js — the seed's one quest, its true clue, and the gear that gates danger.
// Every seed picks exactly one quest. The clue is carved at the Wind Gap camp
// and is always true: it states a real rule of this run's mountain.

export const QUESTS = {
  relic: {
    id: 'relic',
    name: 'Recover the Sun Relic',
    goal: 'Take the Sun Relic (Ω) from the Summit Shrine in Region 9, then return to the Trailhead camp.',
    clue: '“The relic’s guardian sleeps until gold is touched. Take the Ω and be ready to run — or brace before you lift it.”',
    clueRule: 'The Summit Guardian wakes the moment the relic is lifted; bracing first halves its first blow.',
  },
  curse: {
    id: 'curse',
    name: 'Break the Hollow Curse',
    goal: 'Carry the Cursed Idol (Ψ) from Region 9 to the shrine in Region 4 and break the curse, then return to the Trailhead camp.',
    clue: '“No bare hand breaks the curse. Bear the Ward Charm to the Hollow shrine, or the idol will drink your strength on the road.”',
    clueRule: 'Carrying the idol without the Ward Charm costs 1 HP every 4 turns; with the charm it is harmless.',
  },
  beast: {
    id: 'beast',
    name: 'Drive Out the Pass Beast',
    goal: 'Drive out the beast (B) haunting Region 9, then return to the Trailhead camp.',
    clue: '“The beast fears firelight and loose stone. A lit lantern halves its bite, and it will not charge across scree.”',
    clueRule: 'With the Lantern carried, the beast’s bite is halved; it never enters scree, so scree is safe ground.',
  },
};

// Gear found in the pass. The pack holds 3 pieces, so what you carry is a
// decision: each piece opens one kind of danger and leaves another shut.
export const GEAR = {
  rope: {
    id: 'rope', glyph: 'r', name: 'Climbing Rope',
    helps: 'Cross the Wind Gap ledges without being blown back; anchors you in the return storm.',
  },
  lantern: {
    id: 'lantern', glyph: 'l', name: 'Storm Lantern',
    helps: 'Lights the Dark Caves, drives back wraiths, halves the beast’s bite.',
  },
  crampons: {
    id: 'crampons', glyph: 'c', name: 'Crampons',
    helps: 'Walk the Icefall without slipping; without them ice throws you and bites.',
  },
  blade: {
    id: 'blade', glyph: 'b', name: 'Silvered Blade',
    helps: '+3 damage against the beast and wraiths; ordinary steel barely marks them.',
  },
  charm: {
    id: 'charm', glyph: 'w', name: 'Ward Charm',
    helps: 'Carry the Cursed Idol safely and break the curse at the Hollow shrine.',
  },
};

export const PACK_LIMIT = 3;

// Which region each piece of gear is seeded into (before jitter). Every piece
// sits on the road before the danger it gates.
export const GEAR_HOME = {
  charm: 2,
  rope: 3,
  lantern: 4,
  crampons: 5,
  blade: 6,
};
