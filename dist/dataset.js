const D = FrameLensDataset;
const $ = (id) => document.getElementById(id);

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.includes("-")) node.setAttribute(k, v);
    else node[k] = v;
  }
  for (const c of children) if (c != null) node.append(c);
  return node;
}

function status(message, kind = "") {
  $("status").textContent = message;
  $("status").className = `hint ${kind}`;
}

function wordCount(text) {
  return (String(text).match(/\S+/g) || []).length;
}

function renderCounts(items) {
  const count = (label) => items.filter((a) => (a.label || "") === label).length;
  const chip = (text, n, warn = false) => el("span", { className: `chip${warn ? " warn" : ""}` }, `${text} `, el("b", {}, String(n)));
  const unlabelled = count("");
  const chips = [chip("Total", items.length), ...D.LABELS.map((l) => chip(D.LABEL_NAMES[l], count(l)))];
  if (unlabelled) chips.push(chip("Not labelled", unlabelled, true));
  $("counts").replaceChildren(...chips);
  $("export").disabled = items.length === unlabelled;
}

function labelSelect(item) {
  const select = el("select", { "aria-label": `Your label for ${item.title}` }, el("option", { value: "" }, "Choose a label…"));
  for (const l of D.LABELS) select.append(new Option(D.LABEL_NAMES[l], l));
  select.value = item.label || "";
  select.classList.toggle("unlabelled", !item.label);
  select.addEventListener("change", async () => {
    await D.setLabel(item.id, select.value);
    select.classList.toggle("unlabelled", !select.value);
    renderCounts(await D.getDataset());
  });
  return select;
}

function row(item, i) {
  const remove = el("button", { className: "secondary", title: "Remove from dataset", textContent: "✕" });
  remove.addEventListener("click", async () => {
    if (!confirm(`Remove "${item.title || item.url}" from your dataset?`)) return;
    await D.removeArticle(item.id);
    render();
  });
  const saved = item.saved_at ? new Date(item.saved_at).toLocaleDateString() : "";
  return el(
    "tr",
    {},
    el("td", { className: "num" }, String(i + 1)),
    el(
      "td",
      {},
      el("a", { className: "title", href: item.url, target: "_blank", rel: "noopener", textContent: item.title || item.url }),
      el("span", { className: "meta" }, [item.site, `${wordCount(item.text)} words`, saved].filter(Boolean).join(" · "))
    ),
    el("td", { className: "label" }, labelSelect(item)),
    el("td", { className: "del" }, remove)
  );
}

let renderedIds = "";

async function render() {
  const items = await D.getDataset();
  renderedIds = items.map((a) => a.id).join("\n");
  renderCounts(items);
  $("rows").replaceChildren(...items.map(row));
  $("table").hidden = items.length === 0;
  $("empty").hidden = items.length > 0;
  $("clear").disabled = items.length === 0;
}

function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

$("export").addEventListener("click", async () => {
  const labeller = $("labeller").value.trim();
  const { text, count, skipped } = D.toJsonl(await D.getDataset(), labeller);
  if (!count) return status("Label at least one article first.", "error");
  const link = el("a", {
    href: URL.createObjectURL(new Blob([text], { type: "application/x-ndjson" })),
    download: `framelens-labels-${slug(labeller) || "unnamed"}-${new Date().toISOString().slice(0, 10)}.jsonl`,
  });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  status(`Exported ${count} article${count === 1 ? "" : "s"} to your Downloads folder.` + (skipped ? ` ${skipped} not-yet-labelled article${skipped === 1 ? " was" : "s were"} left out.` : ""), "ok");
});

$("import").addEventListener("click", () => $("file").click());
$("file").addEventListener("change", async () => {
  const file = $("file").files[0];
  $("file").value = "";
  if (!file) return;
  const { records, errors } = D.parseJsonl(await file.text());
  if (!records.length) return status("No articles found in that file. Choose a .jsonl file exported from FrameLens.", "error");
  const keepLabels = $("keepLabels").checked;
  const r = await D.importArticles(records, { keepLabels });
  const parts = [`Imported ${r.added} article${r.added === 1 ? "" : "s"}`];
  if (r.existing) parts.push(`${r.existing} ${r.existing === 1 ? "was" : "were"} already here`);
  if (errors) parts.push(`${errors} line${errors === 1 ? "" : "s"} could not be read`);
  status(parts.join(", ") + (keepLabels ? "." : ". Labels from the file were hidden; choose your own below."), "ok");
  render();
});

$("clear").addEventListener("click", async () => {
  const n = (await D.getDataset()).length;
  if (!confirm(`Delete all ${n} articles? Export them first if you want to keep them.`)) return;
  await D.clearDataset();
  status("Dataset cleared.");
  render();
});

chrome.storage.local.get("labeller").then(({ labeller }) => ($("labeller").value = labeller || ""));
$("labeller").addEventListener("input", () => chrome.storage.local.set({ labeller: $("labeller").value.trim() }));

// Stay in sync when articles are saved from the popup while this page is open.
// Label changes made on this page only update the counts, so the list doesn't jump.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes.dataset) return;
  const items = changes.dataset.newValue || [];
  if (items.map((a) => a.id).join("\n") !== renderedIds) render();
  else renderCounts(items);
});

render();
