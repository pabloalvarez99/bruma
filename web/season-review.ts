// Run weekly by .github/workflows/season.yml, and by hand: node web/season-review.ts
// It fails from 1 March while the coming season's dates have not been read. A warning, not part
// of the gate: nothing else waits for it.
import { due, SEASON } from "./src/season.ts";

if (due(new Date())) {
  console.log(`::error::Temuco's notice dates were last read on ${SEASON.read}. Open ${SEASON.source}, correct web/src/season.ts and put today in \`read\`. From 1 April the page stops stating them.`);
  process.exit(1);
}
console.log(`dates read on ${SEASON.read}: nothing due`);
