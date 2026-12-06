// Service worker: holds the API call so it survives the popup closing,
// and caches each tab's latest result for the session.
import { analyzeArticle, AnalysisError, DEFAULT_CONTEXT, DEFAULT_PROVIDER, PROVIDERS } from "./analyze.js";
import { listGeminiModels } from "./providers/gemini.js";

async function getSettings() {
  const s = await chrome.storage.local.get(["provider", "geminiKey", "geminiModel", "apiKey", "model", "ruling", "opposition"]);
  const provider = PROVIDERS[s.provider] ? s.provider : DEFAULT_PROVIDER;
  return {
    provider,
    // "apiKey"/"model" are the Claude settings from version 1.
    apiKey: provider === "gemini" ? s.geminiKey || "" : s.apiKey || "",
    model: (provider === "gemini" ? s.geminiModel : s.model) || PROVIDERS[provider].defaultModel,
    context: {
      ruling: s.ruling || DEFAULT_CONTEXT.ruling,
      opposition: s.opposition || DEFAULT_CONTEXT.opposition,
    },
  };
}

async function analyze(article) {
  const settings = await getSettings();
  if (!settings.apiKey) {
    return { ok: false, needsKey: true, error: `Add your ${settings.provider === "gemini" ? "Gemini" : "Claude"} API key in Settings first.` };
  }
  try {
    const result = await analyzeArticle(article, settings);
    const entry = { ok: true, result, article: { title: article.title, url: article.url, site: article.site } };
    await chrome.storage.session.set({ [`result:${article.url}`]: entry });
    return entry;
  } catch (err) {
    console.error(err);
    return { ok: false, error: err instanceof AnalysisError ? err.message : `Unexpected error: ${err?.message || err}` };
  }
}

// Toolbar icon: black F on light toolbars, white F on dark ones.
// Service workers can't read the system theme, so a hidden offscreen page reports it.
function setToolbarIcon(dark) {
  const c = dark ? "white" : "black";
  chrome.action.setIcon({ path: { 16: `icons/toolbar-${c}-16.png`, 32: `icons/toolbar-${c}-32.png` } });
}

async function watchSystemTheme() {
  if (!chrome.offscreen || (await chrome.offscreen.hasDocument())) return;
  await chrome.offscreen
    .createDocument({ url: "offscreen.html", reasons: ["MATCH_MEDIA"], justification: "Match the toolbar icon to the system light/dark theme" })
    .catch(() => {}); // another call created it first
}
chrome.runtime.onStartup.addListener(watchSystemTheme);
chrome.runtime.onInstalled.addListener(watchSystemTheme);
watchSystemTheme();

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "systemScheme") {
    setToolbarIcon(msg.dark);
    return;
  }
  if (msg?.type === "analyze") {
    analyze(msg.article).then(sendResponse);
    return true; // keep the channel open for the async reply
  }
  if (msg?.type === "listGeminiModels") {
    listGeminiModels(msg.apiKey)
      .then((models) => sendResponse({ ok: true, models }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }
});
