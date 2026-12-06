// The labelled evaluation dataset, kept in the browser's extension storage.
// Bundled for the popup and Dataset page as the global `FrameLensDataset`;
// the pure helpers (normaliseUrl, parseJsonl, toJsonl) are also used by the
// Node scripts in eval/.
import { LABELS, LABEL_NAMES, MAX_ARTICLE_CHARS } from "./constants.js";

export { LABELS, LABEL_NAMES };

const KEY = "dataset";

// One entry per article, even if its URL carries tracking codes or an #anchor.
export function normaliseUrl(url) {
  try {
    const u = new URL(url);
    u.hash = "";
    for (const k of [...u.searchParams.keys()]) {
      if (/^(utm_|fbclid$|gclid$)/i.test(k)) u.searchParams.delete(k);
    }
    let s = u.toString();
    if (!u.search && u.pathname.length > 1 && s.endsWith("/")) s = s.slice(0, -1);
    return s;
  } catch {
    return String(url || "").trim();
  }
}

export async function getDataset() {
  return (await chrome.storage.local.get(KEY))[KEY] || [];
}

async function setDataset(items) {
  await chrome.storage.local.set({ [KEY]: items });
}

export async function findArticle(url) {
  const id = normaliseUrl(url);
  return (await getDataset()).find((a) => a.id === id);
}

function toRecord(article, label) {
  return {
    id: normaliseUrl(article.url),
    url: article.url,
    title: article.title || "",
    site: article.site || "",
    byline: article.byline || "",
    text: String(article.text || "").slice(0, MAX_ARTICLE_CHARS),
    label: LABELS.includes(label) ? label : "",
    saved_at: new Date().toISOString(),
  };
}

/** Adds an article, or changes the label of one already saved. */
export async function saveArticle(article, label) {
  const items = await getDataset();
  const id = normaliseUrl(article.url);
  const existing = items.find((a) => a.id === id);
  if (existing) {
    const previousLabel = existing.label;
    existing.label = label;
    await setDataset(items);
    return { created: false, previousLabel, count: items.length };
  }
  items.push(toRecord(article, label));
  await setDataset(items);
  return { created: true, previousLabel: "", count: items.length };
}

export async function setLabel(id, label) {
  const items = await getDataset();
  const item = items.find((a) => a.id === id);
  if (item) {
    item.label = LABELS.includes(label) ? label : "";
    await setDataset(items);
  }
}

export async function removeArticle(id) {
  await setDataset((await getDataset()).filter((a) => a.id !== id));
}

export async function clearDataset() {
  await setDataset([]);
}

/**
 * Adds articles from an exported file. With keepLabels false (a second
 * labeller), the file's labels are dropped so they can't sway you, and
 * articles you already have keep your own labels.
 */
export async function importArticles(records, { keepLabels = false } = {}) {
  const items = await getDataset();
  const byId = new Map(items.map((a) => [a.id, a]));
  let added = 0;
  let existing = 0;
  for (const r of records) {
    const id = normaliseUrl(r.url);
    const label = keepLabels ? r.label : "";
    if (byId.has(id)) {
      existing++;
      if (keepLabels && LABELS.includes(label)) byId.get(id).label = label;
      continue;
    }
    const record = toRecord(r, label);
    items.push(record);
    byId.set(id, record);
    added++;
  }
  await setDataset(items);
  return { added, existing };
}

/** Lines of JSON in the format eval/evaluate.mjs reads. Unlabelled articles are left out. */
export function toJsonl(items, labeller = "") {
  const labelled = items.filter((a) => LABELS.includes(a.label));
  const text = labelled
    .map((a) =>
      JSON.stringify({ title: a.title, url: a.url, site: a.site, byline: a.byline, text: a.text, label: a.label, labeller })
    )
    .join("\n");
  return { text: text ? text + "\n" : "", count: labelled.length, skipped: items.length - labelled.length };
}

/** Reads a .jsonl file. Lines without a URL and article text are counted as errors. */
export function parseJsonl(text) {
  const records = [];
  let errors = 0;
  for (const line of String(text).split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      const r = JSON.parse(line);
      if (r && typeof r.url === "string" && typeof r.text === "string" && r.text.trim()) records.push(r);
      else errors++;
    } catch {
      errors++;
    }
  }
  return { records, errors };
}
