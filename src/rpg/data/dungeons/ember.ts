import { defineDungeon, goal, mat, mon } from './build'

/* Ash Temple, Dragonfire Abyss (Emberkeep) — dungeons.md 8.9–8.10 */

export const ashTemple = defineDungeon({
  id: 'ash_temple', city: 'emberkeep', slot: 'A', name: 'Ash Temple', forest: 'The Burnt Forest', open: false,
  theme: { main: '#6A3A30', light: '#FFB347', blurb: 'A red stone temple under ash, with fire bowls and murals of the sun.' },
  hazards: [
    { id: 'hot_ash', name: 'Hot ash', desc: 'After 2 s standing in it you lose 2% HP per second.' },
    { id: 'fire_pillar', name: 'Fire pillars', desc: 'Tiles glow for 0.9 s, then erupt for 22% HP.' },
  ],
  roster: [
    mon('ash-salamander', 'Fire Salamander', 'ranged', 1, 'ice', mat('salamander-scale', 'Salamander Scale', '🦎', 100), 'Breathes a 5 m cone of fire for 1.5 s.'),
    mon('cinder', 'Cinder', 'swarm', 1, 'ice', mat('warm-ash', 'Warm Ash', '🌫️', 51), 'Flies in and explodes. Kill it from range.'),
    mon('ash-monk', 'Ash Monk', 'melee', 2, 'ice', mat('burnt-wrap', 'Burnt Wrap', '🥋', 54), 'A four-hit chain. The last hit pushes you 3 m.'),
    mon('temple-demon', 'Horned Demon', 'brute', 4, 'light', mat('demon-horn', 'Demon Horn', '😈', 120), 'Charges 10 m, then swings its axe.'),
    mon('fire-priest', 'Fire Priest', 'support', 6, 'ice', mat('sun-charm', 'Sun Charm', '☀️', 58), 'Gives an ally a fire shield worth 15% HP.'),
  ],
  midBoss: { id: 'sun-statues', name: 'The Sun Statues', title: 'Gold and Crimson', level: 25, hp: 6130, atk: 124, def: 46, xp: 1274 },
  finalBoss: { id: 'ash-highpriest', name: 'High Priest of Ash', title: 'Voice of the Black Sun', level: 28, hp: 10500, atk: 138, def: 55, xp: 3200, mat: mat('ash-scepter', 'Ash Scepter', '🪄', 3600) },
  relicId: 'relic-holy-ash', titleId: 'title-ash_temple', title: 'Flame Queller',
  chests: {
    gold: [770, 825, 825, 885, 1890, 945, 1010, 1075, 1075, 4560], xp: [529, 564, 564, 600, 1274, 637, 675, 714, 714, 3015],
    potions: ['l', 'l', 'l'], ingots: ['starsteel', 'starsteel', 'starsteel'], gear: ['starsteel', 'starsteel', 'starsteel', 'starsteel'], gems: ['l', 'l'], ringLevel: 27,
  },
  rows: [
    [22, 'The Ash Steps', goal('clear', 'Clear the last chamber'), 'Learn to use the water flasks.'],
    [23, 'Hall of Fire', goal('reach', 'Reach the end of the hall'), 'The pillars follow three repeating beats.'],
    [23, 'The Monks’ Yard', goal('survive', 'Win 3 duels', { count: 3 }), 'Each opponent is stronger.'],
    [24, 'Sun Mirrors', goal('activate', 'Turn the mirrors', { target: 'mirror', count: 4 }), 'The beam burns monsters too.'],
    [25, 'Hall of Statues', goal('boss', 'Defeat the Sun Statues'), 'Two cool spots never move.'],
    [25, 'The Burning Garden', goal('defend', 'Save the ancient trees', { count: 3 }), 'Guard each tree for 20 s while it cools.'],
    [26, 'The Fire Archive', goal('puzzle', 'Solve the mural', { target: 'mural' }), 'Dawn, noon, dusk, night, daybreak.'],
    [27, 'The Offering Room', goal('destroy', 'Stop the rituals', { target: 'ritual', count: 3 }), 'A finished ritual calls an elite.'],
    [27, 'A Hundred Burning Steps', goal('reach', 'Climb in the safe beats'), 'Landings every 20 steps.'],
    [28, 'Hall of the Black Sun', goal('boss', 'Defeat the High Priest of Ash'), 'Four pillars, four fire bowls.'],
  ],
})

export const dragonfireAbyss = defineDungeon({
  id: 'dragonfire_abyss', city: 'emberkeep', slot: 'B', name: 'Dragonfire Abyss', forest: 'The Burnt Forest', open: false,
  theme: { main: '#2A2430', light: '#FF5A2A', blurb: 'A basalt chasm of lava rivers, dragon bones and black crystal.' },
  hazards: [
    { id: 'lava', name: 'Lava', desc: '8% HP every half second, and it throws you back to solid ground.' },
    { id: 'collapse', name: 'Collapsing floor', desc: 'Cracks for 1.5 s, then falls. Returns after 12 s.' },
    { id: 'dragon_fear', name: 'Dragon’s roar', desc: 'Hide behind rock within 2 s or be slowed by 30%.' },
  ],
  roster: [
    mon('drakeling', 'Drakeling', 'swarm', 1, 'ice', mat('young-scale', 'Young Scale', '🐲', 58), 'Bites in packs and flees when alone.'),
    mon('abyss-lava-guard', 'Lava Warden', 'tank', 1, 'ice', mat('magma-heart', 'Magma Heart', '🔥', 140), 'Its mace leaves lava for 4 s.'),
    mon('dragon-archer', 'Dragonkin Archer', 'ranged', 2, 'lightning', mat('dragon-sinew', 'Dragon Sinew', '🏹', 60), 'Exploding arrows with a 2 m blast.'),
    mon('black-demon', 'Black Horned Demon', 'brute', 4, 'light', mat('black-horn', 'Black Horn', '🖤', 62), 'Charges twice and turns on the second.'),
    mon('dragon-mage', 'Dragonkin Mage', 'support', 6, 'lightning', mat('dragon-seal', 'Dragonkin Seal', '🔯', 65), 'Calls fire pillars and speeds up allies.'),
  ],
  midBoss: { id: 'twin-drakes', name: 'The Twin Drakes', title: 'Sky and Stone', level: 27, hp: 6980, atk: 137, def: 51, xp: 1428 },
  finalBoss: { id: 'abyss-dragon', name: 'Abyss Dragon', title: 'The Black End', level: 30, hp: 14000, atk: 150, def: 60, xp: 4000 },
  relicId: 'relic-dragon-scale', titleId: 'title-dragonfire_abyss', title: 'Dragonslayer',
  chests: {
    gold: [945, 1010, 1010, 1075, 2145, 1140, 1140, 1210, 1210, 5120], xp: [637, 675, 675, 714, 1428, 754, 754, 795, 795, 3348],
    potions: ['l', 'l', 'l'], ingots: ['starsteel', 'starsteel', 'starsteel'], gear: ['starsteel', 'starsteel', 'starsteel', 'starsteel'], gems: ['l', 'l'], ringLevel: 29,
  },
  rows: [
    [25, 'The Mouth of the Abyss', goal('clear', 'Clear the last chamber'), 'Get used to collapsing floors.'],
    [26, 'River of Fire', goal('reach', 'Cross on the 4 stone rafts'), 'Rafts wait 3 s at every landing.'],
    [26, 'The Dragonkin Camp', goal('destroy', 'Tear down the war banners', { target: 'banner', count: 3 }), 'Each banner gives monsters 10% DEF.'],
    [27, 'The Ancient Bones', goal('elite', 'Defeat the elites', { count: 2 }), 'A giant rib cage divides the arena.'],
    [27, 'The Twin Nest', goal('boss', 'Defeat the Twin Drakes'), 'Four stone mounds for cover.'],
    [28, 'The Starsteel Vein', goal('defend', 'Protect the drill', { seconds: 80 }), 'Then you may mine 2 starsteel veins.'],
    [28, 'The Egg Chamber', goal('reach', 'Cross without breaking more than 3 eggs'), 'Break more and an elite hatches.'],
    [29, 'The Last Bridge', goal('reach', 'Run across the bridge'), '3 checkpoints. The fire keeps a rhythm.'],
    [29, 'The Dragon’s Oath', goal('survive', 'Pass the 3 trials', { count: 3 }), 'One fight, one puzzle, one 30 s dodge.'],
    [30, 'The Black Dragon’s Pit', goal('boss', 'Defeat the Abyss Dragon'), 'A 36 m ring, 2 ballistas, 5 bone walls.'],
  ],
})
