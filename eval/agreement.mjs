// How often two people agree on the labels (Cohen's kappa), and the agreed test set.
//
// Usage:  node eval/agreement.mjs <first-labeller.jsonl> <second-labeller.jsonl>
// Input:  two files exported from the FrameLens Dataset page, covering the same articles.
// Output: raw agreement, Cohen's kappa, a confusion table, and two files:
//         eval/gold.jsonl          articles both labellers agree on (use it with evaluate.mjs)
//         eval/disagreements.jsonl articles you labelled differently (discuss these)
import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { LABELS, LABEL_NAMES, normaliseUrl, parseJsonl } from "../src/dataset-store.js";

const [fileA, fileB] = process.argv.slice(2);
if (!fileA || !fileB) {
  console.error("Usage: node eval/agreement.mjs <first-labeller.jsonl> <second-labeller.jsonl>");
  process.exit(1);
}

function load(file) {
  const { records, errors } = parseJsonl(readFileSync(file, "utf8"));
  const byUrl = new Map();
  for (const r of records) if (LABELS.includes(r.label)) byUrl.set(normaliseUrl(r.url), r);
  const name = records.find((r) => r.labeller)?.labeller || basename(file);
  return { byUrl, name, errors };
}

const A = load(fileA);
const B = load(fileB);
if (A.name === B.name) {
  A.name += " (1)";
  B.name += " (2)";
}
const shared = [...A.byUrl.keys()].filter((url) => B.byUrl.has(url));
const onlyA = A.byUrl.size - shared.length;
const onlyB = B.byUrl.size - shared.length;
if (!shared.length) {
  console.error("The two files have no articles in common. The second labeller should import the first file (labels hidden) and label those articles.");
  process.exit(1);
}

const n = shared.length;
const matrix = Object.fromEntries(LABELS.map((a) => [a, Object.fromEntries(LABELS.map((b) => [b, 0]))]));
const gold = [];
const disagreements = [];
for (const url of shared) {
  const a = A.byUrl.get(url);
  const b = B.byUrl.get(url);
  matrix[a.label][b.label]++;
  if (a.label === b.label) gold.push({ ...a, labeller: `${A.name} + ${B.name}` });
  else disagreements.push({ title: a.title, url: a.url, [`label_${A.name}`]: a.label, [`label_${B.name}`]: b.label });
}

// Cohen's kappa: agreement corrected for the agreement expected by chance.
const observed = gold.length / n;
const expected = LABELS.reduce((sum, l) => {
  const pa = LABELS.reduce((s, x) => s + matrix[l][x], 0) / n;
  const pb = LABELS.reduce((s, x) => s + matrix[x][l], 0) / n;
  return sum + pa * pb;
}, 0);
const kappa = expected === 1 ? 1 : (observed - expected) / (1 - expected);

// Landis & Koch (1977) bands, the usual way to describe kappa in a report.
const band =
  kappa < 0 ? "poor" : kappa <= 0.2 ? "slight" : kappa <= 0.4 ? "fair" : kappa <= 0.6 ? "moderate" : kappa <= 0.8 ? "substantial" : "almost perfect";

console.log(`\nLabellers: ${A.name} and ${B.name}`);
console.log(`Articles labelled by both: ${n}` + (onlyA || onlyB ? `   (only ${A.name}: ${onlyA}, only ${B.name}: ${onlyB}; these are left out)` : ""));
console.log(`Raw agreement: ${(observed * 100).toFixed(1)}%   (${gold.length} of ${n})`);
console.log(`Cohen's kappa: ${kappa.toFixed(2)}   (${band} agreement, Landis & Koch 1977)`);

const used = LABELS.filter((l) => LABELS.some((x) => matrix[l][x] || matrix[x][l]));
const short = (l) => l.replace("_leaning", "").replace("not_political", "non_pol");
const pad = (s, w) => String(s).padEnd(w);
console.log(`\nRows = ${A.name}, columns = ${B.name}`);
console.log(pad("", 14) + used.map((l) => pad(short(l), 11)).join(""));
for (const a of used) console.log(pad(short(a), 14) + used.map((b) => pad(matrix[a][b], 11)).join(""));

const toLines = (rows) => rows.map((r) => JSON.stringify(r)).join("\n") + (rows.length ? "\n" : "");
writeFileSync("eval/gold.jsonl", toLines(gold));
writeFileSync("eval/disagreements.jsonl", toLines(disagreements));
const articles = (k) => `${k} article${k === 1 ? "" : "s"}`;
console.log(`\neval/gold.jsonl: ${articles(gold.length)} you agree on. Evaluate the model on this file.`);
console.log(`eval/disagreements.jsonl: ${articles(disagreements.length)} to discuss.`);
if (disagreements.length) {
  console.log("\nDisagreements:");
  for (const d of disagreements) {
    const [la, lb] = [d[`label_${A.name}`], d[`label_${B.name}`]];
    console.log(`  - ${d.title || d.url}\n      ${A.name}: ${LABEL_NAMES[la]}   ${B.name}: ${LABEL_NAMES[lb]}`);
  }
}
