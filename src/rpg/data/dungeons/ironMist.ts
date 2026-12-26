import { defineDungeon, goal, mat, mon } from './build'

/* Forgotten Mine, Sleeping Forge (Ironpeak), Sunken Cathedral, Mist Graveyard (Mistmarsh) — dungeons.md 8.5–8.8 */

export const lostMine = defineDungeon({
  id: 'lost_mine', city: 'ironpeak', slot: 'A', name: 'Forgotten Mine', forest: 'Stonepine Forest', open: false,
  theme: { main: '#4C4A4F', light: '#FFC26B', blurb: 'Timbered tunnels, old rails, oil lamps and crystals in the rock.' },
  hazards: [
    { id: 'rockfall', name: 'Falling rocks', desc: 'Dust falls for 1 s before the rocks hit for 18% HP.' },
    { id: 'minecart', name: 'Minecarts', desc: 'A bell rings 1.5 s before a cart runs through for 25% HP.' },
    { id: 'dark', name: 'Darkness', desc: 'You see only 6 m without a torch.' },
  ],
  roster: [
    mon('mine-bat', 'Cave Bat', 'swarm', 1, 'pierce', mat('bat-wing', 'Bat Wing', '🦇', 40), 'Flies in zigzags and scatters from torchlight.'),
    mon('mine-skeleton', 'Bone Miner', 'melee', 1, 'light', mat('bone-shard', 'Bone Shard', '🦴', 55), 'A slow pickaxe swing in a 3 m line.'),
    mon('kobold-bomber', 'Kobold Bomber', 'ranged', 3, 'ice', mat('fuse', 'Blasting Fuse', '🧨', 29), 'Its bombs have a 1.5 s fuse. Hit them back.'),
    mon('mine-stoneman', 'Stoneling', 'tank', 4, 'crush', mat('living-stone', 'Living Stone Shard', '🪨', 29), 'A two-fisted slam. Curls up below 30% HP.'),
    mon('bone-foreman', 'Bone Foreman', 'support', 7, 'light', mat('rusty-bell', 'Rusty Bell', '🔔', 36), 'Rings its bell to raise a fallen skeleton, twice at most.'),
  ],
  midBoss: { id: 'rock-worm', name: 'The Rockborer', title: 'Terror of the Deep Shaft', level: 13, hp: 2192, atk: 57, def: 19, xp: 520 },
  finalBoss: { id: 'golem', name: 'Ancient Stone Golem', title: 'Heart of the Mountain', level: 17, hp: 3200, atk: 72, def: 40, xp: 900 },
  relicId: 'relic-golem-core', titleId: 'title-lost_mine', title: 'Legendary Miner',
  chests: {
    gold: [240, 275, 310, 310, 690, 385, 425, 425, 470, 2050], xp: [189, 212, 235, 235, 520, 286, 313, 313, 341, 1478],
    potions: ['m', 'm', 'm'], ingots: ['iron', 'iron', 'iron'], gear: ['iron', 'iron', 'silver', 'silver'], gems: ['m', 'm'], ringLevel: 16,
  },
  rows: [
    [10, 'The Mine Door', goal('clear', 'Clear the last chamber'), 'There is a safe iron vein here.'],
    [11, 'The Rails', goal('activate', 'Switch the rail points', { target: 'switch', count: 2 }), 'A cart will clear the blocked way.'],
    [12, 'The Lift Shaft', goal('collect', 'Find the gears', { target: 'gear', count: 3 }), 'The lift is a shortcut back.'],
    [12, 'The Silver Vein', goal('collect', 'Mine the humming cores', { target: 'core', count: 3 }), 'Digging attracts monsters.'],
    [13, 'The Deep Cavern', goal('boss', 'Defeat the Rockborer'), 'Four boulders of hard ore.'],
    [14, 'The Dark Tunnel', goal('activate', 'Light the oil lamps', { target: 'lamp', count: 5 }), 'A torch lasts 45 s. Relight it along the way.'],
    [15, 'Miners’ Lodge', goal('elite', 'Defeat the foremen', { count: 2 }), 'The shift log says where they are.'],
    [15, 'The Powder Store', goal('activate', 'Blast the way open', { target: 'keg', count: 2 }), 'Push the kegs to the marks and stand 6 m back.'],
    [16, 'The Last Cart', goal('survive', 'Hold on to the cart', { seconds: 70 }), 'Monsters jump aboard. Duck under the beams.'],
    [17, 'Inside the Mountain', goal('boss', 'Defeat the Ancient Stone Golem'), 'Four crystal pillars.'],
  ],
})

export const sleepingForge = defineDungeon({
  id: 'sleeping_forge', city: 'ironpeak', slot: 'B', name: 'Sleeping Forge', forest: 'Stonepine Forest', open: false,
  theme: { main: '#3E4A52', light: '#6FD3E8', blurb: 'A vast buried workshop of copper pipes, gears and cold blue steel.' },
  hazards: [
    { id: 'steam', name: 'Steam vents', desc: 'Hisses for 0.8 s, then burns 6% HP every half second.' },
    { id: 'belt', name: 'Conveyors', desc: 'Push you 2 m per second. Levers reverse them.' },
    { id: 'hammer', name: 'Power hammers', desc: 'Strike every 3 s for 30% HP. Watch the shadow.' },
  ],
  roster: [
    mon('clock-spider', 'Clockwork Spider', 'swarm', 1, 'lightning', mat('spring', 'Coil Spring', '🌀', 32), 'Crawls on walls and pops when it breaks.'),
    mon('clock-soldier', 'Clockwork Soldier', 'melee', 1, 'lightning', mat('cog', 'Cogwheel', '⚙️', 32), 'Three strikes in time with the hammers.'),
    mon('auto-crossbow', 'Auto Crossbow', 'ranged', 2, 'crush', mat('steel-string', 'Steel Bowstring', '🏹', 34), 'Aims for 1 s before it fires.'),
    mon('boiler-guard', 'Boiler Guard', 'tank', 4, 'ice', mat('copper-valve', 'Copper Valve', '🔧', 36), 'Vents steam in front. The valve on its back is weak.'),
    mon('repair-drone', 'Repair Drone', 'support', 6, 'pierce', mat('fine-oil', 'Fine Oil', '🛢️', 38), 'Repairs machines by 10% HP every 5 s.'),
  ],
  midBoss: { id: 'twin-hammer', name: 'The Twin Hammers', title: 'Automatic Smiths', level: 16, hp: 2990, atk: 72, def: 25, xp: 681 },
  finalBoss: { id: 'nameless-master', name: 'The Nameless Master', title: 'First Smith of the Forge', level: 19, hp: 3900, atk: 83, def: 38, xp: 1120, mat: mat('steel-anvil', 'Pure Steel Anvil', '⚒️', 1300) },
  relicId: 'relic-cold-hammer', titleId: 'title-sleeping_forge', title: 'Forge Rekindler',
  chests: {
    gold: [345, 385, 385, 425, 935, 470, 515, 560, 560, 2435], xp: [260, 286, 286, 313, 681, 341, 369, 399, 399, 1720],
    potions: ['m', 'm', 'm'], ingots: ['iron', 'silver', 'silver'], gear: ['iron', 'silver', 'silver', 'silver'], gems: ['m', 'm'], ringLevel: 18,
  },
  rows: [
    [13, 'Door of Three Locks', goal('puzzle', 'Turn the three rings', { target: 'rings' }), 'The symbols are on the nearby statues.'],
    [14, 'The Production Line', goal('activate', 'Reverse the conveyors', { target: 'belt', count: 2 }), 'Rows of steel lift you up.'],
    [14, 'The Boiler Room', goal('activate', 'Release the boilers', { target: 'boiler', count: 3 }), 'Open the valves in the order of the dials.'],
    [15, 'Crossbow Hall', goal('reach', 'Reach the switch'), 'Move between the shields.'],
    [16, 'Twin Hammer Floor', goal('boss', 'Defeat the Twin Hammers'), 'Four bunkers to hide in.'],
    [16, 'The Mould Store', goal('collect', 'Assemble the moulds', { target: 'mould', count: 3 }), 'Pour steel to make a key.'],
    [17, 'The Gear Shaft', goal('reach', 'Climb three turning tiers'), 'Standing on a gear carries you around.'],
    [18, 'The Repair Shop', goal('elite', 'Destroy the repair drones', { count: 3 }), 'Linked machines cannot be destroyed.'],
    [18, 'Hammer Beat', goal('reach', 'Get past 12 hammers'), 'You can rest after every third hammer.'],
    [19, 'The Great Anvil', goal('boss', 'Defeat the Nameless Master'), 'Two conveyors, three power hammers.'],
  ],
})

export const sunkenCathedral = defineDungeon({
  id: 'sunken_cathedral', city: 'mistmarsh', slot: 'A', name: 'Sunken Cathedral', forest: 'The Drowned Wood', open: false,
  theme: { main: '#2F4F55', light: '#79C9B7', blurb: 'A half-drowned stone church of broken stained glass and floating candles.' },
  hazards: [
    { id: 'deep_water', name: 'Deep water', desc: '30% slower, and you cannot dodge.' },
    { id: 'toxic_water', name: 'Toxic water', desc: 'Drains 2% HP per second.' },
    { id: 'tide', name: 'Water level', desc: 'A bell rings 2 s before the water rises or falls.' },
  ],
  roster: [
    mon('drowned-frog', 'Venom Frog', 'ranged', 1, 'lightning', mat('frog-venom', 'Frog Venom', '🐸', 65), 'Spits poison and pulls you 4 m with its tongue.'),
    mon('fangfish', 'Fangfish', 'swarm', 1, 'lightning', mat('fang-scale', 'Fangfish Scale', '🐟', 38), 'Only fast in water.'),
    mon('drowned-cultist', 'Drowned Cultist', 'melee', 2, 'light', mat('vestment', 'Torn Vestment', '🧣', 40), 'Swings a censer in a 2.5 m circle.'),
    mon('weeping-statue', 'Weeping Statue', 'tank', 4, 'crush', mat('stone-tear', 'Stone Tear', '💧', 43), 'Moves only when you are not looking.'),
    mon('mud-nun', 'Mud Sister', 'support', 6, 'fire', mat('mud-rosary', 'Mud Rosary', '📿', 45), 'Makes a 3 m healing pool for monsters.'),
  ],
  midBoss: { id: 'bell-ringer', name: 'The Bell Ringer', title: 'Voice of the Tower', level: 19, hp: 3913, atk: 88, def: 31, xp: 860 },
  finalBoss: { id: 'swamp-witch', name: 'Swamp Witch', title: 'Keeper of the Cauldron', level: 22, hp: 5000, atk: 100, def: 35, xp: 1500 },
  relicId: 'relic-black-tide', titleId: 'title-sunken_cathedral', title: 'Bell Diver',
  chests: {
    gold: [470, 515, 515, 560, 1220, 610, 660, 715, 715, 3070], xp: [341, 369, 369, 399, 860, 430, 462, 495, 495, 2115],
    potions: ['m', 'l', 'l'], ingots: ['silver', 'silver', 'silver'], gear: ['silver', 'silver', 'silver', 'starsteel'], gems: ['m', 'l'], ringLevel: 21,
  },
  rows: [
    [16, 'The Flooded Porch', goal('clear', 'Clear the last chamber'), 'Get used to deep water.'],
    [17, 'Floating Pews', goal('reach', 'Cross the great nave'), 'The pews sink after 4 s.'],
    [17, 'The Prayer Room', goal('activate', 'Light the candles', { target: 'candle', count: 4 }), 'Follow the order in the stained glass.'],
    [18, 'Hall of Statues', goal('reach', 'Reach the last door'), 'Mirrors show what is behind you.'],
    [19, 'The Fallen Belfry', goal('boss', 'Defeat the Bell Ringer'), 'Three bell ropes.'],
    [19, 'The Cistern', goal('activate', 'Use the water switches', { target: 'switch', count: 3 }), 'Each level opens another way.'],
    [20, 'The Wet Library', goal('collect', 'Find the scripture pages', { target: 'page', count: 3 }), 'The shelves move when you take a book.'],
    [21, 'The Water Graves', goal('elite', 'Defeat the elites', { count: 2 }), 'Fog hides everything beyond 12 m.'],
    [21, 'The Drowned Choir', goal('destroy', 'Break the singing steles', { target: 'stele', count: 4 }), 'The steles send out waves in turn.'],
    [22, 'The Marsh Altar', goal('boss', 'Defeat the Swamp Witch'), 'Four platforms around a cauldron.'],
  ],
})

export const mistGraveyard = defineDungeon({
  id: 'mist_graveyard', city: 'mistmarsh', slot: 'B', name: 'Mist Graveyard', forest: 'The Drowned Wood', open: false,
  theme: { main: '#39424F', light: '#8FB8FF', blurb: 'Crypts beneath a dead forest: blue mist, soul lamps and old armour.' },
  hazards: [
    { id: 'soul_mist', name: 'Soul mist', desc: 'Away from the lamps you lose 1.5% HP per second after 4 s.' },
    { id: 'grave_hands', name: 'Grave hands', desc: 'The ground cracks for 0.8 s, then hands hold you for 1.2 s.' },
  ],
  roster: [
    mon('grave-ghost', 'Ghost', 'assassin', 1, 'light', mat('ectoplasm', 'Ectoplasm', '👻', 80), 'Fades out and appears beside you. Its eyes glow first.'),
    mon('lost-bones', 'Wandering Bones', 'swarm', 1, 'crush', mat('skull-shard', 'Skull Shard', '💀', 45), 'Walks in line and breaks into bones you can throw.'),
    mon('empty-knight', 'Hollow Knight', 'tank', 2, 'light', mat('hollow-plate', 'Hollow Plate', '🛡️', 95), 'Blocks and counters. Open after its third strike.'),
    mon('faceless-archer', 'Faceless Archer', 'ranged', 4, 'slash', mat('broken-mask', 'Broken Mask', '🎭', 49), 'Piercing arrows along a line shown for 0.9 s.'),
    mon('soul-caller', 'Soul Caller', 'support', 7, 'light', mat('soul-bell', 'Soul Bell', '🔔', 51), 'Calls 2 Wandering Bones. Interrupt it within 2 s.'),
  ],
  midBoss: { id: 'coffin-keeper', name: 'The Coffin Keeper', title: 'Five Lids, One Body', level: 21, hp: 4597, atk: 100, def: 36, xp: 990 },
  finalBoss: { id: 'headless-knight', name: 'The Headless Knight', title: 'Rider of the Mist', level: 24, hp: 6300, atk: 112, def: 45, xp: 1900, mat: mat('soul-saddle', 'Soul Saddle', '🐎', 2200) },
  relicId: 'relic-soul-lantern', titleId: 'title-mist_graveyard', title: 'Lampkeeper',
  chests: {
    gold: [610, 660, 660, 715, 1425, 770, 770, 825, 825, 3535], xp: [430, 462, 462, 495, 990, 529, 529, 564, 564, 2399],
    potions: ['l', 'l', 'l'], ingots: ['silver', 'silver', 'starsteel'], gear: ['silver', 'silver', 'starsteel', 'starsteel'], gems: ['l', 'l'], ringLevel: 23,
  },
  rows: [
    [19, 'Gate of the Dead', goal('activate', 'Light the soul lamps', { target: 'lamp', count: 2 }), 'Get used to the soul mist.'],
    [20, 'Rows of Graves', goal('collect', 'Find the names', { target: 'name', count: 3 }), 'Short clues are carved on the stones.'],
    [20, 'Hall of Armour', goal('clear', 'Clear the last chamber'), '2 of the 6 suits of armour are monsters.'],
    [21, 'Hall of Arrows', goal('activate', 'Reach the lever', { target: 'lever', count: 1 }), 'Stone shields cover part of the way.'],
    [21, 'Five Coffins', goal('boss', 'Defeat the Coffin Keeper'), 'The lamp in the middle never goes out.'],
    [22, 'The Bone Cellar', goal('destroy', 'Destroy the summoning tables', { target: 'table', count: 3 }), 'The waves stop when the tables break.'],
    [22, 'The Funeral Lamp', goal('escort', 'Escort the soul lamp'), 'It moves only while you are close.'],
    [23, 'The Black Chapel', goal('elite', 'Defeat the elites', { count: 2 }), 'Putting out candles removes their shields.'],
    [23, 'Moonless Night', goal('survive', 'Survive the night', { seconds: 90 }), 'Keep at least 1 of the 4 lamps burning.'],
    [24, 'The Soul Arena', goal('boss', 'Defeat the Headless Knight'), 'A 40 m field with 5 lamps.'],
  ],
})
