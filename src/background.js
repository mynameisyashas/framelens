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

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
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
