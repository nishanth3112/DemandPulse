// Entry JavaScript budget: the entry script plus every modulepreload in dist/index.html, gzipped.
// Route chunks (charts and other lazy pages) load on top and are not counted.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const budget = Number(process.env.BUNDLE_BUDGET_BYTES ?? 250_000);
const html = readFileSync("dist/index.html", "utf8");
const files = [...new Set([...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g)].map((m) => m[1]))];
if (files.length === 0) {
  console.error("No scripts found in dist/index.html; run `npm run build` first.");
  process.exit(1);
}
let total = 0;
for (const file of files) {
  const size = gzipSync(readFileSync(`dist/${file}`), { level: 9 }).length;
  total += size;
  console.log(`${file}: ${size} bytes gzip`);
}
console.log(`Entry JavaScript: ${total} bytes gzip (budget ${budget}).`);
if (total > budget) {
  console.error(`Over budget by ${total - budget} bytes.`);
  process.exit(1);
}
