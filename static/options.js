// Keep in sync with src/providers/*.js and src/analyze.js
const CLAUDE_MODELS = {
  "claude-opus-5-5": "Claude Opus 5.5 (best quality)",
  "claude-sonnet-5-5": "Claude Sonnet 5.5 (balanced)",
  "claude-haiku-5-5": "Claude Haiku 5.5 (cheapest, fastest)",
};
const DEFAULTS = {
  provider: "gemini",
  geminiModel: "gemini-flash-latest",
  model: "claude-opus-5-5",
  ruling: "BJP-led NDA (Government of India)",
  opposition: "INC-led INDIA bloc and other non-NDA parties",
};
const $ = (id) => document.getElementById(id);
const provider = () => document.querySelector('input[name="provider"]:checked').value;

function showProvider() {
  $("gemini-settings").hidden = provider() !== "gemini";
  $("claude-settings").hidden = provider() !== "claude";
}

function setGeminiModels(models, selected) {
  const list = [{ id: "gemini-flash-latest", name: "Flash (latest) – recommended" }, ...models.filter((m) => m.id !== "gemini-flash-latest")];
  if (selected && !list.some((m) => m.id === selected)) list.push({ id: selected, name: selected });
  $("geminiModel").replaceChildren(...list.map((m) => new Option(m.id === "gemini-flash-latest" ? m.name : `${m.name} (${m.id})`, m.id)));
  $("geminiModel").value = selected || DEFAULTS.geminiModel;
}

$("theme").value = localStorage.getItem("theme") || "system";
$("theme").addEventListener("change", () => {
  FrameLensTheme.set($("theme").value);
  chrome.storage.local.set({ theme: $("theme").value });
});

for (const [id, name] of Object.entries(CLAUDE_MODELS)) $("model").append(new Option(name, id));
for (const r of document.querySelectorAll('input[name="provider"]')) r.addEventListener("change", showProvider);

chrome.storage.local.get(["provider", "geminiKey", "geminiModel", "geminiModelList", "apiKey", "model", "ruling", "opposition"]).then((s) => {
  document.querySelector(`input[name="provider"][value="${s.provider || DEFAULTS.provider}"]`).checked = true;
  $("geminiKey").value = s.geminiKey || "";
  setGeminiModels(s.geminiModelList || [], s.geminiModel);
  $("apiKey").value = s.apiKey || "";
  $("model").value = s.model || DEFAULTS.model;
  $("ruling").value = s.ruling || DEFAULTS.ruling;
  $("opposition").value = s.opposition || DEFAULTS.opposition;
  showProvider();
});

$("loadModels").addEventListener("click", async () => {
  const status = $("models-status");
  const key = $("geminiKey").value.trim();
  status.className = "hint";
  if (!key) {
    status.textContent = "Paste your Gemini API key first.";
    status.className = "hint error";
    return;
  }
  status.textContent = "Loading models…";
  const res = await chrome.runtime.sendMessage({ type: "listGeminiModels", apiKey: key });
  if (!res?.ok) {
    status.textContent = res?.error || "Could not load models.";
    status.className = "hint error";
    return;
  }
  const current = $("geminiModel").value;
  setGeminiModels(res.models, current);
  await chrome.storage.local.set({ geminiModelList: res.models });
  status.textContent = `Found ${res.models.length} models. Flash or Flash-Lite models work on the free tier; Pro models usually need billing.`;
});

$("save").addEventListener("click", async () => {
  await chrome.storage.local.set({
    provider: provider(),
    geminiKey: $("geminiKey").value.trim(),
    geminiModel: $("geminiModel").value,
    apiKey: $("apiKey").value.trim(),
    model: $("model").value,
    ruling: $("ruling").value.trim() || DEFAULTS.ruling,
    opposition: $("opposition").value.trim() || DEFAULTS.opposition,
  });
  $("saved").hidden = false;
  setTimeout(() => ($("saved").hidden = true), 1500);
});
