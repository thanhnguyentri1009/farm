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

## Design choices that differ from the spec
- The boar's bark comes off by luring it into a pillar and grows back after 14 s.
- A withered sprout restarts the defence instead of failing the floor.
- Floor 8 uses slopes and lashing roots; there is no falling down a tier.
- Squirrels drop the seed when killed, or after 10 s.

## Still to do
- Remaining relic effects: they belong to dungeons that cannot be entered yet. Those dungeons have data only.

## Next
Dungeon phases 6–10, after the user's play-test.
