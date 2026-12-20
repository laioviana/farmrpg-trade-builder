# 🌾 FarmRPG Trade Builder

A small web tool for writing — and reading — FarmRPG trade chat messages.

**▶ Use it: <https://farmrpg-trade-builder.pages.dev/>**

- Build **WTB / WTS / WTT** lines with quantities and prices, all in one message.
- Paste a message from chat to turn it back into an editable list.
- Autocomplete for **mailable** item names, with a warning when a name doesn't match the game.
- Split long lists into several messages by a character limit.
- Presets, saved in your browser. Export/import a file to move them between devices.

Fan-made, not affiliated with FarmRPG.

## Message format

Item names are always wrapped in `(( ))`, so the game shows the icon.

```
[WTB] 10k ((Green Dye)) | 10k ((Snowball))
[WTS] 5k ((Orange Juice)) 35g | ((Apple)) nyp | [WTB] 2k ((Iron)) 10g/k
[WTT] 5 ((Snowball)) for 1 ((Green Dye))
```

| Unit | Meaning |
| --- | --- |
| `g` | flat gold |
| `g/k` | gold per 1,000 |
| `ap` | Arnold Palmer |
| `ap/k` | Arnold Palmer per 1,000 |
| `nyp` | name your price |

## Missing or wrong item?

The item list (`src/data/items.json`) holds mailable items only and is refreshed about once a month.
If a new item is missing, open an issue, or a PR adding the exact in-game name.

## Development

```bash
npm install
npm run dev      # local server
npm test         # grammar unit tests
npm run build    # type-check + production build into dist/
```

The message grammar lives in `src/grammar.ts`; `build()` and `parse()` are tested to round-trip.

## Deploying (Cloudflare)

Live at <https://farmrpg-trade-builder.pages.dev/>, a Cloudflare Pages project that only serves static files.
Cloudflare Pages' Git integration builds every push to `main`:

- Project name: `farmrpg-trade-builder` (sets the `farmrpg-trade-builder.pages.dev` address)
- Build command: `npm run build`
- Build output directory: `dist` (also set as `pages_build_output_dir` in `wrangler.jsonc`)

No server code and no environment variables are needed.

The site address is written into `index.html` for link previews (`og:url`, `og:image`, `canonical`).
If the site moves to another domain, update those three tags. The preview image `public/og-image.png`
and `public/apple-touch-icon.png` are rendered from `scripts/og-image.html` and `scripts/touch-icon.html`.

`public/_headers` sets the security headers Cloudflare Pages sends with every page, including a Content Security
Policy that only allows the site's own files. Loading anything from another site (a font, script, analytics)
will be blocked until that policy is changed. `vite dev` and `vite preview` don't apply this file;
check the live site with `curl -sI https://farmrpg-trade-builder.pages.dev/`.

## License

MIT
