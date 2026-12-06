// Google Gemini provider, using the REST API directly (no SDK needed).
// Free API keys: https://aistudio.google.com/apikey
import { AnalysisError } from "../errors.js";

const API = "https://generativelanguage.googleapis.com/v1beta";

// Google's alias for its current Flash model, which has a free tier.
// Settings > "Load models" lists the exact models a key can use.
export const DEFAULT_GEMINI_MODEL = "gemini-flash-latest";

// Gemini's schema support is narrower than JSON Schema; drop keys it may reject.
function toGeminiSchema(schema) {
  if (Array.isArray(schema)) return schema.map(toGeminiSchema);
  if (schema && typeof schema === "object") {
    const out = {};
    for (const [k, v] of Object.entries(schema)) {
      if (k === "additionalProperties") continue;
      out[k] = toGeminiSchema(v);
    }
    return out;
  }
  return schema;
}

async function errorFrom(res) {
  let message = "";
  try {
    message = (await res.json())?.error?.message || "";
  } catch {}
  if (res.status === 400 && /api key/i.test(message)) return new AnalysisError("Your Gemini API key was rejected. Check it in Settings.");
  if (res.status === 403) return new AnalysisError("This Gemini API key is not allowed to use the selected model. Try another model in Settings.");
  if (res.status === 404) return new AnalysisError("That Gemini model was not found. Click \"Load models\" in Settings and pick one from the list.");
  if (res.status === 429)
    return new AnalysisError("Gemini free-tier limit reached. Wait a minute (or until tomorrow if the daily limit is used up), or pick another model in Settings.", { retryable: true });
  return new AnalysisError(`The Gemini API returned an error (${res.status})${message ? `: ${message}` : ""}.`);
}

export async function callGemini({ apiKey, model, system, user, schema }) {
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts: [{ text: user }] }],
    generationConfig: {
      responseMimeType: "application/json",
      responseJsonSchema: toGeminiSchema(schema),
      maxOutputTokens: 16000,
    },
  };

  let res;
  try {
    res = await fetch(`${API}/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(body),
    });
  } catch {
    throw new AnalysisError("Could not reach the Gemini API. Check your internet connection.");
  }
  if (!res.ok) throw await errorFrom(res);

  const data = await res.json();
  if (data.promptFeedback?.blockReason) throw new AnalysisError("Gemini declined to analyse this article.");
  const candidate = data.candidates?.[0];
  if (candidate?.finishReason === "MAX_TOKENS") throw new AnalysisError("The analysis was cut off before it finished. Try again.");
  if (candidate?.finishReason && !["STOP", "MAX_TOKENS"].includes(candidate.finishReason))
    throw new AnalysisError(`Gemini stopped early (${candidate.finishReason}). Try again or pick another model.`);
  const text = (candidate?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("");
  if (!text) throw new AnalysisError("Gemini returned no analysis. Try again.");

  return {
    text,
    model: data.modelVersion || model,
    inputTokens: data.usageMetadata?.promptTokenCount ?? 0,
    outputTokens: (data.usageMetadata?.candidatesTokenCount ?? 0) + (data.usageMetadata?.thoughtsTokenCount ?? 0),
  };
}

// Models this key can call for text generation, for the Settings dropdown.
export async function listGeminiModels(apiKey) {
  const res = await fetch(`${API}/models?pageSize=1000`, { headers: { "x-goog-api-key": apiKey } });
  if (!res.ok) throw await errorFrom(res);
  const data = await res.json();
  return (data.models || [])
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
    .filter((m) => /gemini/i.test(m.name) && !/embedding|image|tts|audio|live|vision/i.test(m.name))
    .map((m) => ({ id: m.name.replace(/^models\//, ""), name: m.displayName || m.name }));
}
