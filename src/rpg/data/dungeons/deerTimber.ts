import { defineDungeon, goal, mat, mon } from './build'

/* Hollow of Lost Roots (Deerbrook B), Shadowpine Depths (Timberhold A), Whispering Chasm (Timberhold B) — dungeons.md 8.2–8.4 */

export const rotwoodHollow = defineDungeon({
  id: 'rotwood_hollow', city: 'deerbrook', slot: 'B', name: 'Hollow of Lost Roots', forest: 'Deerwood', open: true, look: 'roots',
  theme: { main: '#5B4127', light: '#D9C45A', blurb: 'The hollow heart of an ancient tree, walled in by roots and lit by fireflies.' },
  hazards: [
    { id: 'root_lash', name: 'Lashing roots', desc: 'The ground cracks for 0.9 s before a root strikes for 12% HP.' },
    { id: 'spores', name: 'Spore clouds', desc: 'Stamina recovers 25% slower inside. A lit torch burns the cloud away.' },
  ],
  roster: [
    mon('shroom-runner', 'Shroom Runner', 'swarm', 1, 'fire', mat('shroom-cap', 'Shroom Cap', '🍄', 10), 'Runs at you and bursts into spores below 20% HP.'),
    mon('bark-beetle', 'Bark Beetle', 'tank', 1, 'fire', mat('bark-shell', 'Bark Shell', '🪵', 10), 'Hides behind its shell. Its back is open when it bites.'),
    mon('fang-squirrel', 'Fang Squirrel', 'assassin', 2, 'slash', mat('squirrel-fang', 'Squirrel Fang', '🐿️', 12), 'Hops between roots, then drops on you.'),
    mon('hunter-vine', 'Hunter Vine', 'ranged', 4, 'fire', mat('tough-vine', 'Tough Vine', '🌿', 14), 'Rooted. Lashes 9 m and drags you 3 m closer.'),
    mon('rot-spirit', 'Rot Spirit', 'support', 6, 'light', mat('dark-sap', 'Dark Sap', '🫙', 16), 'Heals the nearest monster by 8% every 6 s. Can be interrupted.'),
  ],
  midBoss: { id: 'bark-boar', name: 'Barkhide Boar', title: 'The Battering Root', level: 5, hp: 671, atk: 23, def: 6, xp: 182 },
  finalBoss: { id: 'rotten-treant', name: 'The Rotting Treant', title: 'Heart of the Hollow', level: 8, hp: 900, atk: 30, def: 12, xp: 240, mat: mat('rot-heart', 'Rotten Heartwood', '🪵', 260) },
  relicId: 'relic-elder-seed', titleId: 'title-rotwood_hollow', title: 'Forest Healer',
  chests: {
    gold: [65, 85, 85, 105, 210, 130, 130, 155, 155, 720], xp: [59, 74, 74, 91, 182, 108, 108, 127, 127, 587],
    potions: ['s', 's', 's'], ingots: ['copper', 'copper', 'copper'], gear: ['copper', 'copper', 'copper', 'iron'], gems: ['s', 's'], ringLevel: 7,
  },
  rows: [
    [3, 'Root Gate', goal('clear', 'Clear the last chamber'), 'Roots part after every fight.'],
    [4, 'Squirrel Nest', goal('collect', 'Recover the glowing seeds', { target: 'seed', count: 3 }), 'Fang Squirrels run off with the seeds.'],
    [4, 'Sap Veins', goal('activate', 'Turn the sap valves', { target: 'valve', count: 3 }), 'Golden sap opens the doors.'],
    [5, 'Vine Forest', goal('reach', 'Reach the exit'), 'Hunter Vines guard the forks. Their whip reaches 9 m, straight ahead.', ['hunter-vine']],
    [5, 'The Bark Pen', goal('boss', 'Defeat the Barkhide Boar'), 'Three root pillars grow back after 25 s.'],
    [6, 'Spore Chamber', goal('destroy', 'Burn the spore nests', { target: 'spore-nest', count: 4 }), 'Take a torch from the wall. It burns for 30 s.'],
    [6, 'Tree Rings', goal('puzzle', 'Solve the ring puzzle', { target: 'rings' }), 'Line up the leaf on all three rings.'],
    [7, 'Inside the Trunk', goal('reach', 'Climb the four tiers'), 'Roots lash out of the ground on every tier.'],
    [7, 'The Sick Heart', goal('defend', 'Protect the glowing sprout', { seconds: 75 }), 'Monsters attack from two sides.'],
    [8, 'The Rotten Core', goal('boss', 'Defeat the Rotting Treant'), 'Healing buds sprout in three corners.'],
  ],
})

export const goblinDen = defineDungeon({
  id: 'goblin_den', city: 'timberhold', slot: 'A', name: 'Shadowpine Depths', forest: 'The Old Wood', look: 'den', open: true,
  theme: { main: '#6B5236', light: '#FF9A3D', blurb: 'Caves propped up with stakes, hide tents, torches and heaps of scrap.' },
  hazards: [
    { id: 'spikes', name: 'Spike traps', desc: 'A click, then 0.7 s later the spikes hit for 15% HP.' },
    { id: 'horn', name: 'Alarm horns', desc: 'A goblin blowing a horn for 2 s calls more. Any hit interrupts it.' },
  ],
  roster: [
    mon('den-scout', 'Goblin Scout', 'assassin', 1, 'slash', mat('goblin-ear', 'Goblin Ear', '👂', 22), 'Stabs twice, backs off and tries to get behind you.'),
    mon('goblin-slinger', 'Goblin Slinger', 'ranged', 1, 'pierce', mat('hide-sling', 'Hide Sling', '🪢', 14), 'Lobs stones and retreats when you get close.'),
    mon('den-warrior', 'Goblin Warrior', 'melee', 3, 'fire', mat('war-badge', 'Goblin War Badge', '🎖️', 45), 'Two-beat slash. The second comes 0.5 s late.'),
    mon('goblin-shield', 'Ironshield Goblin', 'tank', 4, 'crush', mat('shield-scrap', 'Shield Scrap', '🛡️', 18), 'Blocks from the front and shoves you away if you stay close for 3 s.'),
    mon('goblin-shaman', 'Goblin Shaman', 'support', 6, 'light', mat('bone-charm', 'Bone Charm', '🦴', 23), 'Raises allies’ damage by 20% for 6 s. Any hit interrupts it.'),
  ],
  midBoss: { id: 'hook-butcher', name: 'Hooknose the Butcher', title: 'Cook of the Depths', level: 8, hp: 1138, atk: 35, def: 11, xp: 293 },
  finalBoss: { id: 'goblin-chief', name: 'Goblin Chieftain', title: 'Ruler of the Depths', level: 12, hp: 1700, atk: 48, def: 20, xp: 500, mat: mat('chief-totem', 'Chief’s Broken Axe', '🪓', 600) },
  relicId: 'relic-chief-fang', titleId: 'title-goblin_den', title: 'Camp Breaker',
  chests: {
    gold: [105, 130, 155, 155, 360, 210, 240, 240, 275, 1230], xp: [91, 108, 127, 127, 293, 167, 189, 189, 212, 942],
    potions: ['s', 's', 'm'], ingots: ['copper', 'copper', 'iron'], gear: ['copper', 'iron', 'iron', 'iron'], gems: ['s', 'm'], ringLevel: 11,
  },
  rows: [
    [5, 'The Guard Post', goal('clear', 'Clear the last chamber'), 'Some monsters are asleep. The first hit on a sleeper deals double damage.'],
    [6, 'Spike Moat', goal('activate', 'Disarm the main traps', { target: 'lever', count: 2 }), 'The levers sit behind the traps. Pulling one makes its chamber safe.'],
    [7, 'Stolen Stores', goal('collect', 'Find the supply crates', { target: 'crate', count: 3 }), 'Each crate holds a stun bomb for this floor. Press B to throw it.'],
    [7, 'The Prison', goal('collect', 'Free the villagers', { target: 'cage', count: 3 }), 'The last guard in a chamber drops the cage key.'],
    [8, 'Butcher’s Kitchen', goal('boss', 'Defeat Hooknose the Butcher'), 'The cauldron burns 3% HP per second. Smash the meat before the Butcher eats it.'],
    [9, 'Scrap Workshop', goal('destroy', 'Destroy the forges', { target: 'forge', count: 3 }), 'The forges spit fire every 4 s.'],
    [10, 'Hex Cavern', goal('puzzle', 'Break the hex circle', { target: 'hex' }), 'Defeat the shamans in the order painted on the board.'],
    [10, 'The Barracks', goal('survive', 'Hold out against 3 waves', { count: 3 }), 'Wooden barricades stop arrows, for a while.'],
    [11, 'Road to the Throne', goal('elite', 'Defeat the elite guards', { count: 2 }), 'Two bodyguards. They shield each other while they stand close: split them up.'],
    [12, 'Chieftain’s Hall', goal('boss', 'Defeat the Goblin Chieftain'), 'Lure the Chieftain into the powder kegs. His leap sticks the axe when it misses.'],
  ],
})

export const silkMaze = defineDungeon({
  id: 'silk_maze', city: 'timberhold', slot: 'B', name: 'Whispering Chasm', forest: 'The Old Wood', open: false,
  theme: { main: '#48405A', light: '#C9C2F0', blurb: 'An underground wood draped in white silk, with moonlight through the cracks.' },
  hazards: [
    { id: 'sticky_silk', name: 'Sticky silk', desc: 'Holds you for 1.5 s. Dodge to break free. Fire burns it.' },
    { id: 'silk_floor', name: 'Silk floors', desc: 'Tears if you stand on it for more than 3 s.' },
  ],
  roster: [
    mon('spiderling', 'Spiderling', 'swarm', 1, 'fire', mat('spider-leg', 'Spider Leg', '🕷️', 21), 'Rushes in from every side in groups of four or five.'),
    mon('wood-spider', 'Wood Spider', 'melee', 1, 'fire', mat('spider-thread', 'Spider Thread', '🧵', 21), 'Its bite poisons for 3% HP over 4 s.'),
    mon('web-spitter', 'Web Spitter', 'ranged', 3, 'fire', mat('silk-sac', 'Silk Sac', '🫧', 23), 'Binds you in silk, then calls the others in.'),
    mon('lull-moth', 'Lull Moth', 'support', 4, 'pierce', mat('moth-dust', 'Moth Dust', '✨', 25), 'Its dust slows you by 40% if you stay in it for 2 s.'),
    mon('ambush-spider', 'Ambush Spider', 'assassin', 6, 'ice', mat('venom-fang', 'Venom Fang', '🦷', 27), 'Drops from the ceiling 0.8 s after its shadow appears.'),
  ],
  midBoss: { id: 'white-moth', name: 'The White Moth Mother', title: 'Weaver of Sleep', level: 11, hp: 1729, atk: 48, def: 16, xp: 423 },
  finalBoss: { id: 'spider-queen', name: 'The Spider Queen', title: 'Mistress of the Chasm', level: 14, hp: 2300, atk: 57, def: 27, xp: 680, mat: mat('golden-silk', 'Golden Silk', '🪡', 750) },
  relicId: 'relic-queen-silk', titleId: 'title-silk_maze', title: 'Silkcutter',
  chests: {
    gold: [180, 210, 210, 240, 545, 275, 310, 345, 345, 1535], xp: [147, 167, 167, 189, 423, 212, 235, 260, 260, 1144],
    potions: ['m', 'm', 'm'], ingots: ['iron', 'iron', 'iron'], gear: ['iron', 'iron', 'iron', 'iron'], gems: ['m', 'm'], ringLevel: 13,
  },
  rows: [
    [8, 'The Silk Curtain', goal('reach', 'Burn a way through'), 'Learn how silk burns.'],
    [9, 'Cocoon Garden', goal('collect', 'Open the cocoons', { target: 'cocoon', count: 4 }), 'Listen before you open one.'],
    [9, 'Silk Bridges', goal('reach', 'Cross the 3 bridges'), 'The bridges tremble before they tear.'],
    [10, 'The White Fork', goal('reach', 'Find the way out'), 'A bright thread sways toward the right path.'],
    [11, 'Moth Nest', goal('boss', 'Defeat the White Moth Mother'), 'Three wind columns can be switched on.'],
    [11, 'The Egg Clutch', goal('destroy', 'Destroy the egg clutches', { target: 'eggs', count: 5 }), 'After 90 s more monsters hatch.'],
    [12, 'Shadow Wood', goal('collect', 'Find the moonstones', { target: 'moonstone', count: 3 }), 'Moonlight reveals hidden spiders.'],
    [13, 'The Strings', goal('puzzle', 'Play the four silk strings', { target: 'strings' }), 'Follow the melody, or the symbols.'],
    [13, 'The Queen’s Hall', goal('reach', 'Run for the door'), 'A giant shadow hunts you. 3 checkpoints.'],
    [14, 'The Silk Palace', goal('boss', 'Defeat the Spider Queen'), 'The stone floor is safe. Look up.'],
  ],
})
