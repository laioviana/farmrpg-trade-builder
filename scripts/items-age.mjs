// Prints how old the mailable items list is. Exit code 1 when a refresh is due (> 30 days or never).
import { readFileSync } from 'node:fs';

const MAX_DAYS = 30;
const { lastUpdated, items } = JSON.parse(readFileSync(new URL('../src/data/items.json', import.meta.url), 'utf8'));
if (!lastUpdated) {
  console.log('Mailable items list has never been refreshed. Run the refresh-mailable-items skill.');
  process.exit(1);
}
const days = Math.floor((Date.now() - Date.parse(lastUpdated)) / 86_400_000);
console.log(`Mailable items list: ${items.length} items, last updated ${lastUpdated} (${days} days ago).`);
if (days > MAX_DAYS) {
  console.log(`Older than ${MAX_DAYS} days: a refresh is due. Run the refresh-mailable-items skill.`);
  process.exit(1);
}
