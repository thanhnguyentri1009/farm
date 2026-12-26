import { defineDungeon, goal, mat, mon } from './build'

/** Deepwood Dungeon (Hầm Ngục Rừng Sâu; Deerbrook, hầm A) — dungeons.md 8.1 */
export const slimeCave = defineDungeon({
  id: 'slime_cave', city: 'deerbrook', slot: 'A', name: 'Deepwood Dungeon', forest: 'Deerwood', open: true,
  theme: { main: '#3F6B4F', light: '#8FE3A1', blurb: 'A damp, mossy cave where glowing mushrooms light the slime pools.' },
  hazards: [
    { id: 'slime_pool', name: 'Slime pools', desc: 'Standing in slime slows you by 35%. Dodging still covers the full distance.' },
    { id: 'boom_shroom', name: 'Boom shrooms', desc: 'Shakes for 0.8 s, then explodes: 10% of your HP, 25% of a monster’s.' },
  ],
  roster: [
    mon('slime', 'Green Slime', 'melee', 1, 'slash', mat('slime-gel', 'Slime Gel', '🟢', 8), 'Squeezes down for 0.6 s, then leaps 3 m.'),
    mon('slimeling', 'Slimeling', 'swarm', 1, 'fire', mat('slime-drop', 'Slime Drop', '💧', 5), 'Short head-butts. Comes in groups of three or four.'),
    mon('moss-bat', 'Moss Bat', 'assassin', 2, 'pierce', mat('moss-wing', 'Moss Bat Wing', '🦇', 7), 'Circles, dives straight at you, then climbs out of reach.'),
    mon('acid-slime', 'Acid Slime', 'ranged', 4, 'ice', mat('acid-core', 'Acid Core', '🧪', 10), 'Spits acid that leaves a burning puddle for 4 s.'),
    mon('stone-slime', 'Stone Slime', 'tank', 6, 'crush', mat('slime-shell', 'Slimestone Shell', '🪨', 12), 'Rolls 6 m in a line. Hitting a wall stuns it for 2 s.'),
  ],
  midBoss: { id: 'twin-slime', name: 'The Twin Slimes', title: 'One heart, two bodies', level: 3, hp: 428, atk: 16, def: 4, xp: 117 },
  finalBoss: { id: 'slime-king', name: 'Slime King', title: 'Lord of the Deepwood', level: 6, hp: 600, atk: 22, def: 8, xp: 150 },
  relicId: 'relic-slime-drop', titleId: 'title-slime_cave', title: 'Slime Sweeper',
  chests: {
    gold: [35, 50, 50, 65, 130, 85, 85, 105, 105, 510], xp: [31, 44, 44, 59, 117, 74, 74, 91, 91, 433],
    potions: ['s', 's', 's'], ingots: ['copper', 'copper', 'copper'], gear: ['copper', 'copper', 'copper', 'copper'], gems: ['s', 's'], ringLevel: 5,
  },
  rows: [
    [1, 'The Damp Mouth', goal('clear', 'Clear the last chamber'), 'Learn the basics. At most 3 monsters per room.'],
    [2, 'Dripping Halls', goal('collect', 'Find the slimy key', { target: 'key', count: 1 }), 'The key lies off the main path. Search the side chambers.'],
    [2, 'Mushroom Garden', goal('destroy', 'Blow up mushroom clusters', { target: 'cluster', count: 3 }), 'Boom shrooms hurt monsters too. Lure them close.'],
    [3, 'Acid Lake', goal('activate', 'Pull the drain levers', { target: 'lever', count: 2 }), 'A narrow path runs between two acid pools.'],
    [3, 'Cavern of Twins', goal('boss', 'Defeat the Twin Slimes'), 'Four boom shrooms grow back every 20 s.'],
    [4, 'Rolling Slope', goal('reach', 'Reach the top of the slope'), 'Boulders roll down every 5 s.'],
    [4, 'Splitting Nest', goal('destroy', 'Destroy the slime cocoons', { target: 'cocoon', count: 3 }), 'Each cocoon hatches a Slimeling every 12 s.'],
    [5, 'The Glittering Dark', goal('activate', 'Light the lamp mushrooms', { target: 'lamp', count: 4 }), 'You can only see 8 m. Each lamp lights a chamber.'],
    [5, 'The Gullet', goal('survive', 'Survive the rising slime', { seconds: 60 }), 'The slime rises. Three ledges stay dry.'],
    [6, 'The Slime Throne', goal('boss', 'Defeat the Slime King'), 'Two slime channels, four stone pillars to hide behind.'],
  ],
})
