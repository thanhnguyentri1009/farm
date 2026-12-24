# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.

## Adventurer RPG mode (default)

The app now opens in RPG mode. Add `?farm` to the URL to play the farm instead.

- `npm run dev`, then open http://localhost:5173
- `npm test` runs the logic tests (economy, quests, combat, dungeon generator over 1000 seeds, town reachability)
- Controls: WASD move, Shift run, click to lock the mouse, left click attack (outside town), right click block/aim,
  Space dodge, 1–4 skills, Q/R potions, E interact, I bag, C character, J quests, M map, Esc menu.
  On phones every action has a HUD button.
- Loop: take a quest at the guild (north end of town) → buy a pickaxe and potions at the market → leave through the
  south gate to the outskirts (mining, herbs, monsters) → enter the dungeon gate inside town → turn in at the guild,
  promote, and take the coach to the next city.
- Code: `src/rpg/` (`data/` tables, `systems/` pure game logic, `world/` scenes, `entities/` player and monsters, `ui/` HUD and windows).
  The save is `rpg-save-v1` (cloud-synced like the farm save).
- In dev, press the backquote key to open the dev panel (gold, levels, items, next day).
