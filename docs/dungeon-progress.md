# Dungeon progress

Spec: `dungeons.md` (user's own file, not in the repo). Work stops after each block of phases for a play-test.

## Done: phases 1–4 (Slime Grotto, floors 1–10)
- Data for dungeons, floors, relics and titles in `src/rpg/data/dungeons/`; logic in `src/rpg/systems/dungeons/`.
- Seeded floor generator + validator, monster roles, mid and final boss, hazards (`src/rpg/entities/dungeons/`).
- Cave scene (`src/rpg/world/dungeons/`), entrance/chest/summary/codex windows (`src/rpg/ui/dungeons/`).
- Deerwood forest, camp and cave mouth (`data/dungeons/forest.ts`, `world/overworld/DungeonWoods.tsx`).
- One-time floor chests, conquest title + relic, farm mode after conquest.
- Relic effects wired so far: ward (Slime Drop), forge (Cold Hammer), DEF of Golem Heart, HP of Dragon Scale.

## Done: phase 5 (Rotwood Hollow, floors 1–10)
- Opens after Slime Grotto floor 5; living roots over the tree part by themselves (`DungeonWoods.tsx`).
- Five monsters, Barkhide Boar (floor 5), Rotting Treant (floor 10, phases at 60% and 30%), healing buds.
- New goals: thieving squirrels' seeds, sap valves, torch + spore nests, ring puzzle, sprout defence (`rootGoals.ts`, `caveHold.ts`).
- Hazards: root strikes, spore clouds, lashing roots (`entities/dungeons/rootHazards.ts`).
- Elder Tree Seed relic: 1% HP a second after 5 calm seconds.
- For every dungeon: hold 0.4 s to open a chest, names over the entrances, loading screen with tip, progress and retry.

## Done: phase 6 (Goblin Warren, floors 1–10, Timberhold)
- Old Wood west of Timberhold: camp, stake gate that opens by itself, sealed silk cleft (Silk Maze).
- Five goblins (sleepers, buglers, shield shove, hex buff, paired bodyguards), Hooknose the Butcher (floor 5), Goblin Chieftain (floor 10, phases at 70% and 40%).
- New goals: supply crates + stun bombs (B), cages and key, forges, colour hex, three waves, elite pair (`denGoals.ts`).
- Hazards: spikes, cauldron, barricades, kegs, forge fire (`entities/dungeons/denHazards.ts`).
- Chief's Fang relic: +8% damage to targets below 30% HP.
- All rigged dungeon monsters share `RigMobs.tsx`; add a species table and a geometry to add more.

## Random monsters and place names (user's decision, 2026-12-26)
- Monsters no longer belong to a dungeon. Every floor draws up to 5 kinds from one shared pool (`poolAt`, `rollLineup`), new on each visit. A dungeon's `roster` only adds its kinds to the pool once the dungeon is open.
- Mid and final bosses stay fixed per dungeon. Floors built around a kind keep it (`always` in the floor row, or spawned by the goal: squirrel thieves, hex shamans, elite guards).
- Names: Slime Grotto → Deepwood Dungeon, Rotwood Hollow → Hollow of Lost Roots, Goblin Warren → Shadowpine Depths, Silk Maze → Whispering Chasm. Ids are unchanged, so saves keep working. Older sections here use the old names.

## Design choices that differ from the spec
- Clears of the old 4-floor Timberhold dungeon are not carried over: the new warren starts at floor 1 with every chest unclaimed.
- Trees inside Old Wood are thinned (`WOOD_MAX` in `cells.ts`) to pay for the camp and the entrances.
- The boar's bark comes off by luring it into a pillar and grows back after 14 s.
- A withered sprout restarts the defence instead of failing the floor.
- Floor 8 uses slopes and lashing roots; there is no falling down a tier.
- Squirrels drop the seed when killed, or after 10 s.

## Still to do
- Remaining relic effects: they belong to dungeons that cannot be entered yet. Those dungeons have data only.

## Next
Whispering Chasm (Silk Maze) and phases 7 to 10, after the user's play-test.
