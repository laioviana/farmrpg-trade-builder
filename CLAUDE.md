# FarmRPG Trade Builder

Static web tool (Vite + TypeScript, no framework) that builds and reads FarmRPG trade chat messages
(`WTB` / `WTS` / `WTT`, item names wrapped in `((Item))`). Deployed to Cloudflare Pages from `main`
as <https://farmrpg-trade-builder.pages.dev/> (`wrangler.jsonc` sets `pages_build_output_dir: ./dist`, no Functions).

## At the start of every session

Run `npm run items:age`. If it exits non-zero (list older than 30 days or never filled), tell the user
right away that the mailable items list needs a refresh and offer to run the `refresh-mailable-items` skill.
Do not refresh it unasked: it needs the user's logged-in FarmRPG session.

## Layout

- `src/grammar.ts` – the message grammar. `build()` turns rows into chat text, `parse()` turns chat text into rows.
  Both directions must stay in sync: every format change needs a round-trip test in `src/grammar.test.ts`.
- `src/main.ts` – the UI (plain DOM). `src/store.ts` – localStorage state, export/import validation.
- `src/data/items.json` – mailable items only (`lastUpdated`, `items`). Edit through `npm run items:update`, never by hand-sorting.
- `scripts/` – `items-age.mjs`, `update-items.mjs`.

## Rules

- `npm test` and `npm run build` must pass before committing.
- No backend, no tracking, no external requests at runtime. User data stays in the browser.
  `public/_headers` enforces this with a strict CSP; inline `<script>`/`<style>` and outside URLs are blocked in production.
- Never store FarmRPG cookies, passwords, or session tokens in the repo, CI, or `.env` files.
- Item icons are not shown (no hotlinking or rehosting of game images).
