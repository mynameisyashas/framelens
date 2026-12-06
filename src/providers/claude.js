// Anthropic Claude provider (paid API).
import Anthropic from "@anthropic-ai/sdk";
import { AnalysisError } from "../errors.js";

export const DEFAULT_CLAUDE_MODEL = "claude-opus-5-5";
export const CLAUDE_MODELS = {
  "claude-opus-5-5": "Claude Opus 5.5 (best quality)",
  "claude-sonnet-5-5": "Claude Sonnet 5.5 (balanced)",
  "claude-haiku-5-5": "Claude Haiku 5.5 (cheapest, fastest)",
};
// Server-side refusal fallbacks are available for these models only.
const FALLBACK_MODELS = new Set(["claude-opus-5-5", "claude-sonnet-5-5"]);

export async function callClaude({ apiKey, model, system, user, schema }) {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const request = {
    model,
    max_tokens: 16000,
    output_config: { effort: "medium", format: { type: "json_schema", schema } },
    system,
    messages: [{ role: "user", content: user }],
  };
  if (FALLBACK_MODELS.has(model)) {
    request.betas = ["server-side-fallback-2026-07-01"];
    request.fallbacks = "default";
  }

  let response;
  try {
    response = await client.beta.messages.create(request);
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new AnalysisError("Your Claude API key was rejected. Check it in Settings.");
    if (err instanceof Anthropic.PermissionDeniedError) throw new AnalysisError("This Claude API key is not allowed to use the selected model.");
    if (err instanceof Anthropic.RateLimitError) throw new AnalysisError("Rate limit reached. Wait a minute and try again.", { retryable: true });
    if (err instanceof Anthropic.APIStatusError) throw new AnalysisError(`The Claude API returned an error (${err.status}). Try again shortly.`);
    if (err instanceof Anthropic.APIConnectionError) throw new AnalysisError("Could not reach the Claude API. Check your internet connection.");
    throw err;
  }

  if (response.stop_reason === "refusal") throw new AnalysisError("The model declined to analyse this article.");
  if (response.stop_reason === "max_tokens") throw new AnalysisError("The analysis was cut off before it finished. Try again.");
  const textBlock = response.content.find((b) => b.type === "text");
  if (!textBlock) throw new AnalysisError("The model returned no analysis.");
  return {
    text: textBlock.text,
    model: response.model,
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
  };
}
