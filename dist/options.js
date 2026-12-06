// Keep in sync with src/analyze.js
const MODELS = {
  "claude-opus-5-5": "Claude Opus 5.5 (best quality)",
  "claude-sonnet-5-5": "Claude Sonnet 5.5 (balanced)",
  "claude-haiku-5-5": "Claude Haiku 5.5 (cheapest, fastest)",
};
const DEFAULTS = {
  model: "claude-opus-5-5",
  ruling: "BJP-led NDA (Government of India)",
  opposition: "INC-led INDIA bloc and other non-NDA parties",
};
const $ = (id) => document.getElementById(id);

for (const [id, name] of Object.entries(MODELS)) $("model").append(new Option(name, id));

chrome.storage.local.get(["apiKey", "model", "ruling", "opposition"]).then((s) => {
  $("apiKey").value = s.apiKey || "";
  $("model").value = s.model || DEFAULTS.model;
  $("ruling").value = s.ruling || DEFAULTS.ruling;
  $("opposition").value = s.opposition || DEFAULTS.opposition;
});

$("save").addEventListener("click", async () => {
  await chrome.storage.local.set({
    apiKey: $("apiKey").value.trim(),
    model: $("model").value,
    ruling: $("ruling").value.trim() || DEFAULTS.ruling,
    opposition: $("opposition").value.trim() || DEFAULTS.opposition,
  });
  $("saved").hidden = false;
  setTimeout(() => ($("saved").hidden = true), 1500);
});
