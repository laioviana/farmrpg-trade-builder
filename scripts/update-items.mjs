// Usage: npm run items:update -- <file with one item name per line>
// Rewrites src/data/items.json (sorted, de-duplicated, lastUpdated = today) and prints what changed.
import { readFileSync, writeFileSync } from 'node:fs';

const input = process.argv[2];
if (!input) {
  console.error('Usage: npm run items:update -- items-raw.txt');
  process.exit(2);
}
const path = new URL('../src/data/items.json', import.meta.url);
const current = JSON.parse(readFileSync(path, 'utf8'));
const names = [
  ...new Set(
    readFileSync(input, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .filter(Boolean),
  ),
].sort((a, b) => a.localeCompare(b));

if (names.length < 50) {
  console.error(`Only ${names.length} names found: that looks like a failed scrape (logged out?). Nothing written.`);
  process.exit(1);
}
const before = new Set(current.items);
const after = new Set(names);
const added = names.filter((n) => !before.has(n));
const removed = current.items.filter((n) => !after.has(n));

const next = { ...current, lastUpdated: new Date().toISOString().slice(0, 10), items: names };
writeFileSync(path, JSON.stringify(next, null, 2) + '\n');
console.log(`Wrote ${names.length} items (was ${current.items.length}).`);
console.log(`Added (${added.length}): ${added.join(', ') || '-'}`);
console.log(`Removed (${removed.length}): ${removed.join(', ') || '-'}`);
