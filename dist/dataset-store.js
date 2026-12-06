var FrameLensDataset = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/dataset-store.js
  var dataset_store_exports = {};
  __export(dataset_store_exports, {
    LABELS: () => LABELS,
    LABEL_NAMES: () => LABEL_NAMES,
    clearDataset: () => clearDataset,
    findArticle: () => findArticle,
    getDataset: () => getDataset,
    importArticles: () => importArticles,
    normaliseUrl: () => normaliseUrl,
    parseJsonl: () => parseJsonl,
    removeArticle: () => removeArticle,
    saveArticle: () => saveArticle,
    setLabel: () => setLabel,
    toJsonl: () => toJsonl
  });

  // src/constants.js
  var LABELS = ["ruling_leaning", "opposition_leaning", "neutral", "unclear", "not_political"];
  var LABEL_NAMES = {
    ruling_leaning: "Ruling-side leaning",
    opposition_leaning: "Opposition leaning",
    neutral: "Neutral",
    unclear: "Unclear",
    not_political: "Not political"
  };
  var MAX_ARTICLE_CHARS = 6e4;

  // src/dataset-store.js
  var KEY = "dataset";
  function normaliseUrl(url) {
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
  async function getDataset() {
    return (await chrome.storage.local.get(KEY))[KEY] || [];
  }
  async function setDataset(items) {
    await chrome.storage.local.set({ [KEY]: items });
  }
  async function findArticle(url) {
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
      saved_at: (/* @__PURE__ */ new Date()).toISOString()
    };
  }
  async function saveArticle(article, label) {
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
  async function setLabel(id, label) {
    const items = await getDataset();
    const item = items.find((a) => a.id === id);
    if (item) {
      item.label = LABELS.includes(label) ? label : "";
      await setDataset(items);
    }
  }
  async function removeArticle(id) {
    await setDataset((await getDataset()).filter((a) => a.id !== id));
  }
  async function clearDataset() {
    await setDataset([]);
  }
  async function importArticles(records, { keepLabels = false } = {}) {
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
  function toJsonl(items, labeller = "") {
    const labelled = items.filter((a) => LABELS.includes(a.label));
    const text = labelled.map(
      (a) => JSON.stringify({ title: a.title, url: a.url, site: a.site, byline: a.byline, text: a.text, label: a.label, labeller })
    ).join("\n");
    return { text: text ? text + "\n" : "", count: labelled.length, skipped: items.length - labelled.length };
  }
  function parseJsonl(text) {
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
  return __toCommonJS(dataset_store_exports);
})();
