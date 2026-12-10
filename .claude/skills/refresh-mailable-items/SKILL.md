---
name: refresh-mailable-items
description: Refresh src/data/items.json with the current list of mailable FarmRPG items. Use when `npm run items:age` reports the list is stale, or when the user asks to update the item list.
---

# Refresh the mailable items list

The list comes from FarmRPG's mailable items page, which needs a logged-in session.
The user's own browser session is used; no cookie or password is ever copied, stored, or committed.

## Steps

1. **Ask the user to sign in.** Open <https://farmrpg.com/index.php#!/mailitems.php> in the browser
   (Claude in Chrome if the user is signed in there, otherwise the built-in browser) and ask the user
   to log in if the page shows a login screen. Never type credentials yourself.
2. **Read the item names.** Once the page lists items, extract every item name from it. Prefer reading
   the page text or the DOM (item names are the link/label text of each entry). Scroll or expand
   sections if the list is paginated or collapsed. Keep names exactly as written (case, spaces, apostrophes).
3. **Save the raw list** to `items-raw.txt` at the repo root, one name per line (this file is gitignored).
4. **Update the catalog:** `npm run items:update -- items-raw.txt`.
   The script refuses to write if it finds fewer than 50 names (likely a logged-out or partial page).
5. **Review the diff** it prints (added / removed). If many items were removed, stop and show the user
   before going on: that usually means a partial scrape, not real removals.
6. **Verify:** `npm test && npm run build`.
7. **Ship it:** on a branch named `items/refresh-YYYY-MM-DD`, commit `src/data/items.json` with message
   `Refresh mailable items (YYYY-MM-DD)` and the added/removed summary in the body, then open a PR.
   Delete `items-raw.txt` afterwards.
