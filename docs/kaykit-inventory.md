# KayKit Adventurers 2.0 (FREE): inventory

Source: `public/assets/models/characters/KayKit_Adventurers_2.0_FREE/` (the user's download, left untouched).
Generated with `node scripts/inspect-models.mjs <folder>`. Files used by the game are copied to
`public/assets/models/kaykit/` (3.9 MB; license in `LICENSE.txt`, CC0).

## Packaging

**Type 2: animations live in separate files.** Character files have no clips. All characters and both animation
files use the same 23-bone `Rig_Medium` skeleton with identical names, so clips bind directly:

`root, hips, spine, chest, head, upperarm.l/r, lowerarm.l/r, wrist.l/r, hand.l/r, handslot.l/r, upperleg.l/r, lowerleg.l/r, foot.l/r, toes.l/r`

Three.js strips the dots when it loads them (`handslot.r` becomes `handslotr`), so the loader looks bones up by both names.

## Characters (`characters/*.glb`, texture embedded)

| File | Meshes |
|---|---|
| Knight | ArmLeft, ArmRight, Body, Cape, Head, Helmet, HelmetVisor, LegLeft, LegRight |
| Ranger | ArmLeft, ArmRight, Body, Cape, Head, LegLeft, LegRight, Quiver |
| Mage | ArmLeft, ArmRight, Body, Cape, Hat, Head, LegLeft, LegRight |
| Rogue | ArmLeft, ArmRight, Body, Cape, Head, LegLeft, LegRight |
| Rogue_Hooded | ArmLeft, ArmRight, Body, Cape, Head, LegLeft, LegRight, Mask |
| Barbarian | ArmLeft, ArmRight, BearHat, Body, Head, LegLeft, LegRight |

The character files contain **no weapons**. Weapons are separate glTF files attached to `handslot.r` / `handslot.l`.

## Weapons used (`weapons/*.gltf` + `.bin` + texture)

| Class | Right hand | Left hand |
|---|---|---|
| warrior (Knight) | sword_1handed | shield_badge_color |
| archer (Ranger) | — | bow_withString |
| mage (Mage) | staff | — |

## Animations (`animations/*.glb`)

- `Rig_Medium_General`: Death_A 0.8s, Death_A_Pose, Death_B 2.63s, Death_B_Pose, Hit_A 0.67s, Hit_B 0.87s, Idle_A 1.07s,
  Idle_B 2.13s, Interact 1.3s, PickUp 1.3s, Spawn_Air 1.3s, Spawn_Ground 1.3s, T-Pose, Throw 1.37s, Use_Item 1.6s
- `Rig_Medium_MovementBasic`: Jump_Full_Long 2.33s, Jump_Full_Short 1.17s, Jump_Idle 1.07s, Jump_Land 0.67s,
  Jump_Start 0.6s, Running_A 0.8s, Running_B 0.8s, T-Pose, Walking_A 1.07s, Walking_B 1.07s, Walking_C 1.6s

Root motion: `root` never moves horizontally in any clip (only Spawn_Air moves it vertically). `hips` bobs vertically
in the movement clips. The loader still strips any horizontal `root` translation.

## State → clip mapping (`src/shared/character/characterAnimations.ts`)

| State | Clip | Note |
|---|---|---|
| idle | Idle_A | |
| walk | Walking_A | |
| run | Running_A | |
| roll | Jump_Start | **substitute**: no dodge/roll clip in the free pack |
| attack | Throw | **substitute**: no sword/bow/spell attack clips |
| hit | Hit_A | |
| death | Death_A | holds the last frame |
| interact | Interact | |
| mine | Use_Item | **substitute**: no mining/chopping clip (looped) |
| cheer | Jump_Full_Short | **substitute**: no cheer clip |

**Missing:** combat clips (melee slash, bow shot, spell cast, block, dodge), cheer and mining. They are in the free
**KayKit Character Animations** pack (https://kaylousberg.itch.io/kaykit-character-animations), which uses the same
Rig_Medium skeleton. Once it is downloaded, copy its Rig_Medium GLBs into `public/assets/models/kaykit/animations/`,
run the inspect script, and update the mapping table.
