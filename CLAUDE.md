# Sunny Farm: a 3D farming game

A third-person farming game that runs in the browser on desktop and mobile. You plant crops, raise chickens,
sheep and cows, fish in the river behind the house, buy and sell at the stalls, and level up.
Stack: Vite + React 19 + TypeScript + Three.js (@react-three/fiber, drei) + zustand.

## Commands

- `npm run dev`: runs locally at http://localhost:5173. Add `-- --host` to open it on a phone on the same LAN.
- `npx tsc -b`: type check. **It must pass before you report a task as done.**
- `npm run lint`: oxlint. Add no new warnings. The one exception is `react(immutability)` for mutations inside `useFrame`, which is the standard R3F pattern.
- `npm run build`: production build

### URL parameters for testing

- `?perf`: logs `fps / calls / tris` to the console every 2 s. Run `__breakdown()` in the console to see which branches of the scene are heaviest.
- `?pos=x,z&yaw=deg&pitch=deg&dist=m&face=deg`: places the player and the camera
- `?hideplayer`, `?carry=house|barn|shop|market`
- RPG, dev only: `?scene=outskirts` starts outside the town gate (combine with `?perf`, `?pos=`)
- RPG, dev only: `?hour=21` holds the sky at that hour to check day/night lighting (does not change the saved clock)
- In dev: `__farm.getState()` shows the game state, `__player` shows the player position

## Structure

- `src/main.tsx`: login, then opens the RPG (`src/rpg/`) or the farm with `?farm` (`src/farm/FarmApp.tsx`).
- `src/shared/`: used by both modes.
  `account/` (Supabase login, `cloudSave.ts`), `engine/` (`config.ts`, `input.ts`, `colliders.ts`, `geoKit.ts`, `usePbr.ts`,
  `StaticMerge`, `TouchControls`, `PerfProbe`), `character/` (chibi model), `guild/` (the Adventurers' Guild building).
- `src/farm/`: the farming game.
  `data/` pure tables (crops, animals, fish, bikes, seasons… no store imports), `state/` zustand stores and game logic,
  `world/` layout and geometry helpers (no JSX), `scene/` 3D components (`Scene.tsx` assembles everything), `ui/` HTML HUD.
- `src/shared/engine/config.ts`: every layout constant (building positions, land size, sun, grass…). Don't scatter magic numbers elsewhere.
- `src/farm/state/farmStore.ts`: main state (`useFarm`, persisted to localStorage). `placement.ts`: building positions (`usePlacement`, persisted).
  `fishingStore.ts`: fishing state (not persisted). `inventory.ts`: slot inventory (6 hand slots + 24–48 backpack slots, stacks of 99).
  Every item lives in `slots`. Read counts with `countOf`, change them only through `addItem` / `removeItem`, and handle "inventory full".
- `src/farm/world/town.ts`: layout of the town south of the gate (lots, shop areas, colliders, ground flattening).
  `townParts.ts` builds the whole town into ~9 merged meshes (one per material, colours in vertex colours).
  `farm/data/seasons.ts`: seasons change daily; in-season crops pay more. `bikes.ts` / `world/bikeModel.ts`: holding a bike = riding it.
- `src/farm/world/island.ts`: the world is an island (farm + river + town) in the sea (`scene/Water.tsx`). `coastDistance` shapes the
  beach in `getHeight`, and the player walks anywhere on land up to the waterline (`keepOnIsland`). The town is fenced by hedge
  colliders and entered from the farm gate. Beyond the grass radius the ground is tinted as lawn (`lawnAmount`).
- `src/rpg/`: the RPG. `data/` tables, `systems/` pure logic + `rpgStore.ts`, `world/` scenes, `entities/` player and monsters, `ui/` HUD and windows, `tests/` (vitest).
- `public/assets/`: PBR textures (Poly Haven), HDRI, GLB models

---

## ⚠️ PERFORMANCE IS THE TOP PRIORITY

The game must run smoothly on weak machines and phones. **Consider lag in every change.** The scene is already
heavy (about 2.5 million triangles, mostly grass), so don't make it heavier without a clear reason.

### Budget (measure with `?perf` from the middle of the farm: `?pos=0,8&yaw=90`)

| Metric | Current (Dec 2026) | Limit |
|---|---|---|
| Draw calls | ~540 | **≤ 600**; each new feature adds at most ~20 |
| Triangles | ~2.6 M | each feature may add at most 5% |
| Textures | ~55 | reuse existing textures before adding new ones |

**After adding or changing anything that renders, measure `?perf` before and after and put the numbers in your
report.** If a change goes over budget, optimize it before calling it done.

### Mandatory rules

**Draw calls**
- Static objects made of many meshes (buildings, bridges, gates, benches, props) **must** be wrapped in `<StaticMerge>`.
  Each loose mesh costs 2 draw calls (color + shadow). Buildings placed through `<Placed>` are already merged.
- Anything repeated many times (trees, rocks, reeds, fence pickets, paving stones, grass clumps) **must** use `InstancedMesh`. Don't `.map()` out dozens of `<mesh>` elements.
- Share materials and geometries: declare them at module level (`const M = {...}`) or in `useMemo`. Never `new` a material or geometry in JSX or during render.
- Meshes with multiple materials (a material array) can't be merged, so keep them to a minimum.
- Small, flat or ground-hugging objects (lily pads, paving stones, decals) must not `castShadow`.

**Per-frame loop (`useFrame`)**
- Don't allocate in `useFrame`: no `new THREE.Vector3()`, no new arrays or objects. Create them once with `useMemo` / `useRef` and reuse them.
- Don't call React or zustand `setState` every frame. Only `set` when the value **actually changes**: compare first, as `setAim` and `canCast` do in `farm/scene/Player.tsx`.
- Inside loops, read stores with `useX.getState()`, not through hooks.
- Positions that change continuously (a building being carried, animals walking around) live in module variables (`live`, `motions`), not in React state.
- Heavy work (building geometry, generating tree, grass or field positions) runs once, in `useMemo` / `useLayoutEffect` or at module level.

**React / HUD**
- Components select only the slice of state they need (`useFarm((s) => s.coins)`), never the whole store.
- HUD animations (such as the reel bar) run `requestAnimationFrame` only while visible and cancel it when hidden.

**Assets**
- Load PBR textures through `usePbr()`, which caches them. Draw text and patterns with `canvasTexture()` at the smallest size that works (≤ 1024 px).
- Don't add new models, textures or HDRIs if the thing can be built from primitives or from existing assets.
- Ask the user before adding any npm dependency.

**Mobile**
- Use `IS_MOBILE` (config) to reduce load: less grass, lower dpr. Any heavy new feature needs a lighter mobile path.
- Every action must work by touch (HUD buttons), not only by keyboard.

---

## Code rules

- **Strict TypeScript**, no `any`. Keep types next to their data (`type FishId = ...`, `Record<FishId, FishInfo>`).
- **Language:** player-facing text (HUD, toasts, signs) is in **English**. **Code comments are in Vietnamese** (the existing convention): short, and explaining *why*, not restating the code.
- **Separate data, logic and rendering:** data tables (crops, animals, fish, rods) live in plain `data/*.ts` files that don't import the store, which avoids import cycles. Logic lives in the store or game modules. Components only render.
- **Layout constants go in `config.ts`** or the module that owns them (`farm/world/river.ts`). Pure geometry helpers (`getHeight`, `riverCenterX`, `inWater`…) are shared by terrain, grass and collision. Don't reimplement them per file.
- **Seeded world:** generate scenery with `mulberry32(seed)` so the world is the same every time. Use `Math.random()` only for unimportant detail.
- **Collision:** register obstacles through `addColliders` / `useColliders` (`shared/engine/colliders.ts`), and remove them on unmount.
- **New movable buildings:** add them to `BUILDINGS` + `DEFAULTS` in `farm/state/placement.ts` and wrap them in `<Placed>`. Grass hides under the footprint automatically, based on `floor`.
- **Never break player saves** (`farm-save-v*` and `farm-buildings-v1` in localStorage):
  - New fields: add them to `partialize`, and merge new records in `merge` so old saves keep working.
  - Structural changes: bump `version` and write a `migrate`.
- **Small modules that do one thing:** split component files that grow past ~500 lines. Don't leave dead code, temporary test code or `console.log` behind.
- **Naming:** components are `PascalCase`, functions and variables `camelCase`, module constants `UPPER_SNAKE`.
- **Coordinates:** a building's front faces local `+z`. `rotY` matches three.js `rotation-y`. Units are meters.

## Workflow

1. Read the relevant code before changing it. Follow the existing patterns (`farm/scene/Market.tsx`, `Pens.tsx` and `River.tsx` are good references).
   **Trước khi làm, phải để ý UI/UX kĩ xem có hợp lý không đã, chứ đè lên component khác thì sao?**
   Before moving or adding any HUD/UI element, list what already sits in that area (desktop and mobile, including `TouchControls`) and make sure nothing overlaps.
   Group elements that share an edge into one flex container (like `.rpg-right` in `rpg/ui/RpgHud.tsx`) instead of stacking separate `position: absolute` boxes with guessed offsets.
2. After a change, `npx tsc -b` and `npm run lint` must be clean (no new errors or warnings).
3. For visual changes, run `npm run dev`, check it visually (or with a screenshot), and measure `?perf` before and after.
4. Report briefly: what changed, the `?perf` numbers, and anything you couldn't verify.
5. Don't commit or push until the user asks.
