// Module 5: evaluate FrameLens against a hand-labelled test set.
//
// Usage:  node eval/evaluate.mjs [path/to/labelled.jsonl] [--model claude-haiku-5-5]
// Input:  one JSON object per line: {"title": "...", "text": "...", "url": "...", "label": "<one of LABELS>"}
// Output: accuracy, per-class precision/recall/F1, macro-F1, confusion matrix,
//         and eval/results-<model>.jsonl with every prediction for error analysis.
import Anthropic from "@anthropic-ai/sdk";
import { readFileSync, writeFileSync } from "node:fs";
import { analyzeArticle, LABELS, DEFAULT_MODEL } from "../src/analyze.js";

const args = process.argv.slice(2);
const modelFlag = args.indexOf("--model");
const model = modelFlag >= 0 ? args[modelFlag + 1] : DEFAULT_MODEL;
const file = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--model") || "eval/sample.jsonl";

const rows = readFileSync(file, "utf8").split("\n").filter((l) => l.trim()).map((l, i) => {
  const row = JSON.parse(l);
  if (!LABELS.includes(row.label)) throw new Error(`Line ${i + 1}: label must be one of ${LABELS.join(", ")}`);
  return row;
});

const client = new Anthropic(); // reads ANTHROPIC_API_KEY
const CONCURRENCY = 4;
const predictions = new Array(rows.length);
let next = 0, done = 0;

async function worker() {
  while (next < rows.length) {
    const i = next++;
    try {
      const r = await analyzeArticle(client, rows[i], { model });
      predictions[i] = { gold: rows[i].label, pred: r.label, result: r };
    } catch (err) {
      predictions[i] = { gold: rows[i].label, pred: "error", error: String(err.message || err) };
    }
    process.stderr.write(`\r${++done}/${rows.length} analysed`);
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
process.stderr.write("\n");

const classes = LABELS.filter((l) => rows.some((r) => r.label === l) || predictions.some((p) => p.pred === l));
const cols = [...classes, ...(predictions.some((p) => p.pred === "error") ? ["error"] : [])];
const matrix = Object.fromEntries(classes.map((g) => [g, Object.fromEntries(cols.map((p) => [p, 0]))]));
for (const p of predictions) matrix[p.gold][p.pred]++;

const correct = predictions.filter((p) => p.gold === p.pred).length;
console.log(`\nModel: ${model}   Articles: ${rows.length}   Accuracy: ${(correct / rows.length * 100).toFixed(1)}%\n`);

const pad = (s, n) => String(s).padEnd(n);
console.log(pad("class", 20) + pad("precision", 11) + pad("recall", 9) + pad("f1", 8) + "support");
const f1s = [];
for (const c of classes) {
  const tp = matrix[c][c];
  const predicted = classes.reduce((s, g) => s + matrix[g][c], 0);
  const support = cols.reduce((s, p) => s + matrix[c][p], 0);
  const precision = predicted ? tp / predicted : 0;
  const recall = support ? tp / support : 0;
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
  if (support) f1s.push(f1);
  console.log(pad(c, 20) + pad(precision.toFixed(2), 11) + pad(recall.toFixed(2), 9) + pad(f1.toFixed(2), 8) + support);
}
console.log(`\nMacro-F1: ${(f1s.reduce((a, b) => a + b, 0) / f1s.length).toFixed(2)}`);

console.log("\nConfusion matrix (rows = your label, columns = model's label)");
const short = (c) => c.replace("_leaning", "").replace("not_political", "non_pol");
console.log(pad("", 14) + cols.map((c) => pad(short(c), 11)).join(""));
for (const g of classes) console.log(pad(short(g), 14) + cols.map((p) => pad(matrix[g][p], 11)).join(""));

const out = `eval/results-${model}.jsonl`;
writeFileSync(out, predictions.map((p, i) => JSON.stringify({ title: rows[i].title, url: rows[i].url, ...p })).join("\n") + "\n");
console.log(`\nAll predictions with explanations: ${out} (use it for the error analysis)`);
