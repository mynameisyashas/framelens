const LABEL_TEXT = {
  ruling_leaning: "Ruling-side leaning",
  opposition_leaning: "Opposition leaning",
  neutral: "Relatively neutral",
  unclear: "Unclear",
  not_political: "Not a political article",
};
const SCORE_PARTS = [
  ["ruling_leaning", "Ruling-leaning", "var(--ruling)"],
  ["opposition_leaning", "Opposition-leaning", "var(--opposition)"],
  ["neutral", "Neutral", "var(--neutral)"],
  ["unclear", "Unclear", "var(--unclear)"],
];
const INDICATOR_TEXT = {
  loaded_language: "Loaded language",
  entity_sentiment: "Unequal tone",
  headline_body_gap: "Headline vs body",
  quote_balance: "Quote selection",
  selective_emphasis: "Selective emphasis",
  omission: "Missing perspective",
  other: "Other",
};
const FAVOURS_TEXT = { ruling: "favours ruling side", opposition: "favours opposition", neither: "no clear direction" };

const $ = (id) => document.getElementById(id);
let tab;

function show(section) {
  for (const id of ["start", "loading", "error", "result"]) $(id).hidden = id !== section;
}

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  Object.assign(node, attrs);
  for (const c of children) node.append(c);
  return node;
}

function render(entry) {
  const r = entry.result;
  $("r-title").textContent = entry.article.title || entry.article.url;
  $("r-badge").className = `badge ${r.label}`;
  $("r-badge").textContent = `${LABEL_TEXT[r.label]}${r.is_political ? ` · ${r.confidence} confidence` : ""}`;

  const political = r.is_political && r.label !== "not_political";
  $("r-political").hidden = !political;
  for (const id of ["h-indicators", "hint-indicators", "r-indicators", "h-quotes", "r-quotes"]) $(id).hidden = !political;

  if (political) {
    $("r-context").textContent = `${r.jurisdiction}: ruling side = ${r.ruling_side}; opposition = ${r.opposition_side}`;
    $("r-bar").replaceChildren(
      ...SCORE_PARTS.filter(([k]) => r.scores[k] > 0).map(([k, name, c]) =>
        el("span", { title: `${name}: ${r.scores[k]}%`, style: `width:${r.scores[k]}%;background:${c}` })
      )
    );
    $("r-legend").replaceChildren(
      ...SCORE_PARTS.map(([k, name, c]) => {
        const li = el("li", {}, `${name} `, el("b", {}, `${r.scores[k]}%`));
        li.style.setProperty("--c", c);
        return li;
      })
    );
    $("r-indicators").replaceChildren(
      ...r.indicators.map((ind) => {
        const li = el(
          "li",
          { title: "Find on page" },
          el("span", { className: `tag ${ind.favours}` }, `${INDICATOR_TEXT[ind.type]} · ${FAVOURS_TEXT[ind.favours]}`),
          el("blockquote", {}, `“${ind.quote}”`),
          ind.explanation
        );
        li.addEventListener("click", () => findOnPage(ind.quote, li));
        return li;
      })
    );
    const q = r.quote_balance;
    $("r-quotes").textContent = `Ruling side: ${q.ruling_quotes} · Opposition: ${q.opposition_quotes} · Others: ${q.other_quotes}`;
    $("r-summary").textContent = r.summary;
  } else {
    $("r-context").textContent = "";
    $("r-summary").textContent = r.relevance_reason;
  }

  $("r-caveats").textContent = r.caveats;
  const m = r.meta;
  $("r-meta").textContent =
    `Model: ${m.model} · ${m.input_tokens + m.output_tokens} tokens · ${new Date(m.analysed_at).toLocaleTimeString()}` +
    (m.truncated ? " · Article was very long; only the first part was analysed." : "");
  show("result");
}

async function findOnPage(quote, li) {
  const [{ result: found }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: (q) => FrameLensPage.highlight(q),
    args: [quote],
  });
  li.querySelector(".notfound")?.remove();
  if (!found) li.append(el("div", { className: "notfound" }, "Couldn't find this exact wording on the page."));
}

async function extractArticle() {
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["extract.js"] });
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => FrameLensPage.extract(),
  });
  return result;
}

async function run() {
  show("loading");
  $("loading-text").textContent = "Reading the article…";
  let article;
  try {
    article = await extractArticle();
  } catch (e) {
    return showError("FrameLens can't read this page (browser pages and the Chrome Web Store are blocked).");
  }
  $("loading-text").textContent = "Analysing framing… this can take 10–40 seconds.";
  const entry = await chrome.runtime.sendMessage({ type: "analyze", article });
  if (!entry?.ok) return showError(entry?.error || "Something went wrong.", entry?.needsKey);
  render(entry);
}

function showError(message, needsKey = false) {
  $("error-text").textContent = message;
  $("retry").textContent = needsKey ? "Open Settings" : "Try again";
  $("retry").onclick = needsKey ? () => chrome.runtime.openOptionsPage() : run;
  show("error");
}

// ---- Labelling for the evaluation dataset ----
const D = FrameLensDataset;

function labelStatus(message, kind = "") {
  $("label-status").textContent = message;
  $("label-status").className = `small ${kind}`;
}

async function initLabelling() {
  const select = $("my-label");
  for (const id of D.LABELS) select.append(new Option(D.LABEL_NAMES[id], id));
  select.addEventListener("change", () => ($("save-label").disabled = !select.value));
  $("save-label").addEventListener("click", saveLabel);
  const saved = tab?.url ? await D.findArticle(tab.url) : null;
  if (saved?.label) {
    select.value = saved.label;
    $("save-label").disabled = false;
    labelStatus(`Already in your dataset as "${D.LABEL_NAMES[saved.label]}".`);
  } else if (saved) {
    labelStatus("In your dataset, but not labelled yet.");
  }
}

async function saveLabel() {
  const label = $("my-label").value;
  if (!label) return;
  $("save-label").disabled = true;
  try {
    let article = await D.findArticle(tab.url); // already saved: only the label changes
    if (!article) {
      labelStatus("Reading the article…");
      try {
        article = await extractArticle();
      } catch {
        return labelStatus("FrameLens can't read this page.", "error");
      }
      if (!article?.text || article.text.trim().length < 200) {
        return labelStatus("Not enough article text on this page to save it. Open the article itself.", "error");
      }
    }
    const r = await D.saveArticle(article, label);
    if (!r.created && r.previousLabel && r.previousLabel !== label) {
      labelStatus(`Label changed from "${D.LABEL_NAMES[r.previousLabel]}" to "${D.LABEL_NAMES[label]}".`, "ok");
    } else {
      labelStatus(`Saved as "${D.LABEL_NAMES[label]}". Your dataset has ${r.count} article${r.count === 1 ? "" : "s"}.`, "ok");
    }
  } finally {
    $("save-label").disabled = !$("my-label").value;
  }
}

async function init() {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  $("settings").addEventListener("click", (e) => { e.preventDefault(); chrome.runtime.openOptionsPage(); });
  $("dataset").addEventListener("click", (e) => { e.preventDefault(); chrome.tabs.create({ url: chrome.runtime.getURL("dataset.html") }); });
  initLabelling();
  $("analyse").addEventListener("click", run);
  $("reanalyse").addEventListener("click", run);
  const key = `result:${tab.url}`;
  const cached = (await chrome.storage.session.get(key))[key];
  if (cached) {
    // The page's isolated world may have been reset; re-inject so "find on page" works.
    chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["extract.js"] }).catch(() => {});
    render(cached);
  } else show("start");
}

init();
