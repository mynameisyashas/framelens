// Service worker: holds the API call so it survives the popup closing,
// and caches each tab's latest result for the session.
import Anthropic from "@anthropic-ai/sdk";
import { analyzeArticle, AnalysisError, DEFAULT_CONTEXT, DEFAULT_MODEL } from "./analyze.js";

async function getSettings() {
  const s = await chrome.storage.local.get(["apiKey", "model", "ruling", "opposition"]);
  return {
    apiKey: s.apiKey || "",
    model: s.model || DEFAULT_MODEL,
    context: {
      ruling: s.ruling || DEFAULT_CONTEXT.ruling,
      opposition: s.opposition || DEFAULT_CONTEXT.opposition,
    },
  };
}

function errorMessage(err) {
  if (err instanceof AnalysisError) return err.message;
  if (err instanceof Anthropic.AuthenticationError) return "Your API key was rejected. Check it in Settings.";
  if (err instanceof Anthropic.PermissionDeniedError) return "This API key is not allowed to use the selected model.";
  if (err instanceof Anthropic.RateLimitError) return "Rate limit reached. Wait a minute and try again.";
  if (err instanceof Anthropic.APIStatusError) return `The API returned an error (${err.status}). Try again shortly.`;
  if (err instanceof Anthropic.APIConnectionError) return "Could not reach the Claude API. Check your internet connection.";
  return `Unexpected error: ${err?.message || err}`;
}

async function analyze(article) {
  const settings = await getSettings();
  if (!settings.apiKey) return { ok: false, needsKey: true, error: "Add your Claude API key in Settings first." };
  const client = new Anthropic({ apiKey: settings.apiKey, dangerouslyAllowBrowser: true });
  try {
    const result = await analyzeArticle(client, article, settings);
    const entry = { ok: true, result, article: { title: article.title, url: article.url, site: article.site } };
    await chrome.storage.session.set({ [`result:${article.url}`]: entry });
    return entry;
  } catch (err) {
    console.error(err);
    return { ok: false, error: errorMessage(err) };
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "analyze") {
    analyze(msg.article).then(sendResponse);
    return true; // keep the channel open for the async reply
  }
});
