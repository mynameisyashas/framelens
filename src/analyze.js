// FrameLens core: one Claude call does relevance detection, framing
// classification and explanation. Shared by the extension (background.js)
// and the offline evaluation script (eval/evaluate.mjs).

export const DEFAULT_MODEL = "claude-opus-5-5";

export const MODELS = {
  "claude-opus-5-5": "Claude Opus 5.5 (best quality)",
  "claude-sonnet-5-5": "Claude Sonnet 5.5 (balanced)",
  "claude-haiku-5-5": "Claude Haiku 5.5 (cheapest, fastest)",
};

// Server-side refusal fallbacks are available for these models only.
const FALLBACK_MODELS = new Set(["claude-opus-5-5", "claude-sonnet-5-5"]);

export const DEFAULT_CONTEXT = {
  ruling: "BJP-led NDA (Government of India)",
  opposition: "INC-led INDIA bloc and other non-NDA parties",
};

// Articles longer than this are cut, and the UI says so.
export const MAX_ARTICLE_CHARS = 60000;

export const LABELS = [
  "ruling_leaning",
  "opposition_leaning",
  "neutral",
  "unclear",
  "not_political",
];

// Structured output: the API guarantees the reply matches this schema.
export const RESULT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "is_political",
    "relevance_reason",
    "jurisdiction",
    "ruling_side",
    "opposition_side",
    "label",
    "scores",
    "confidence",
    "summary",
    "indicators",
    "quote_balance",
    "caveats",
  ],
  properties: {
    is_political: { type: "boolean" },
    relevance_reason: { type: "string" },
    jurisdiction: { type: "string" },
    ruling_side: { type: "string" },
    opposition_side: { type: "string" },
    label: { type: "string", enum: LABELS },
    scores: {
      type: "object",
      additionalProperties: false,
      required: ["ruling_leaning", "opposition_leaning", "neutral", "unclear"],
      properties: {
        ruling_leaning: { type: "integer" },
        opposition_leaning: { type: "integer" },
        neutral: { type: "integer" },
        unclear: { type: "integer" },
      },
    },
    confidence: { type: "string", enum: ["low", "medium", "high"] },
    summary: { type: "string" },
    indicators: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["type", "quote", "explanation", "favours"],
        properties: {
          type: {
            type: "string",
            enum: [
              "loaded_language",
              "entity_sentiment",
              "headline_body_gap",
              "quote_balance",
              "selective_emphasis",
              "omission",
              "other",
            ],
          },
          quote: { type: "string" },
          explanation: { type: "string" },
          favours: { type: "string", enum: ["ruling", "opposition", "neither"] },
        },
      },
    },
    quote_balance: {
      type: "object",
      additionalProperties: false,
      required: ["ruling_quotes", "opposition_quotes", "other_quotes"],
      properties: {
        ruling_quotes: { type: "integer" },
        opposition_quotes: { type: "integer" },
        other_quotes: { type: "integer" },
      },
    },
    caveats: { type: "string" },
  },
};

export function buildSystemPrompt(ctx = DEFAULT_CONTEXT) {
  return `You are FrameLens, a media-literacy assistant that analyses the linguistic framing of English-language Indian news articles. Your output helps readers think critically; it is an estimate, never a verdict on truth, credibility or the outlet.

Political context supplied by the user (national level):
- Ruling side: ${ctx.ruling}
- Opposition side: ${ctx.opposition}
If the article is mainly about a state, "ruling" means the party or coalition governing that state and "opposition" means its opponents there. Name them in ruling_side and opposition_side, and set jurisdiction (e.g. "National", "Karnataka"). If you are unsure who governs that state now, say so in caveats and lower your confidence.

Step 1, relevance. is_political is true only if the article meaningfully concerns government, parties, politicians, elections, legislation or public policy. Weather, sports, business or entertainment stories with only incidental mentions are not political. If not political, set label "not_political", all scores 0, indicators empty, quote_balance zeros, and explain why in relevance_reason.

Step 2, framing. Judge how the article is written, not whether its subject is good or bad news for a side:
- Accurate reporting of a documented failure, scandal or achievement is NOT bias by itself. Look for how it is told: loaded or emotive words, unequal adjectives and verbs for each side ("slammed" vs "said"), who is quoted and who is not, whose framing the headline adopts, headline vs body mismatch, speculation presented as fact, and selective emphasis or omission of the other side's response.
- Attributed quotes reflect the speaker, not the outlet. Count them for quote_balance, but only treat them as framing if the selection is lopsided.
- Opinion and editorial pieces may legitimately argue a position; still classify their framing, and mention the genre in caveats.

Scores: estimate how strongly the framing points each way as four integers that sum to 100 (ruling_leaning, opposition_leaning, neutral, unclear). Choose label from the highest score, except use "unclear" when the evidence is thin, conflicting, or the text looks truncated or garbled. Confidence reflects how much evidence the text gives you.

Indicators: list up to 6 of the most important signals. "quote" must be a short excerpt copied verbatim from the article (at most 25 words, no ellipses), so the reader can find it on the page. For "omission", quote the passage where the missing perspective would be expected. Include indicators that favour "neither" when they explain a neutral verdict.

summary: 2-3 plain-language sentences for a general reader. caveats: one or two sentences on limits of this judgment (genre, missing context, possibly outdated political knowledge). Write all text in English.`;
}

export function buildUserMessage(article) {
  const text = (article.text || "").slice(0, MAX_ARTICLE_CHARS);
  return [
    `Source: ${article.site || "unknown"}`,
    `URL: ${article.url || "unknown"}`,
    `Headline: ${article.title || "(none)"}`,
    article.byline ? `Byline: ${article.byline}` : null,
    "",
    "<article>",
    text,
    "</article>",
  ]
    .filter((line) => line !== null)
    .join("\n");
}

// Makes the four scores sum to 100 even if the model was slightly off.
function normaliseScores(scores) {
  const keys = ["ruling_leaning", "opposition_leaning", "neutral", "unclear"];
  const total = keys.reduce((sum, k) => sum + Math.max(0, scores[k] || 0), 0);
  if (total === 0) return scores;
  const out = {};
  for (const k of keys) out[k] = Math.round((Math.max(0, scores[k] || 0) * 100) / total);
  // Put any rounding remainder on the largest share so the total is exactly 100.
  const largest = keys.reduce((a, b) => (out[b] > out[a] ? b : a));
  out[largest] += 100 - keys.reduce((sum, k) => sum + out[k], 0);
  return out;
}

export class AnalysisError extends Error {}

/**
 * @param {import("@anthropic-ai/sdk").default} client
 * @param {{title, text, url, site, byline}} article
 * @param {{model?: string, context?: {ruling: string, opposition: string}}} opts
 */
export async function analyzeArticle(client, article, opts = {}) {
  const model = opts.model || DEFAULT_MODEL;
  if (!article.text || article.text.trim().length < 200) {
    throw new AnalysisError(
      "Could not find enough article text on this page. Open the article itself (not a homepage or listing) and try again."
    );
  }

  const request = {
    model,
    max_tokens: 16000,
    output_config: {
      effort: "medium",
      format: { type: "json_schema", schema: RESULT_SCHEMA },
    },
    system: buildSystemPrompt(opts.context || DEFAULT_CONTEXT),
    messages: [{ role: "user", content: buildUserMessage(article) }],
  };
  if (FALLBACK_MODELS.has(model)) {
    request.betas = ["server-side-fallback-2026-07-01"];
    request.fallbacks = "default";
  }

  const response = await client.beta.messages.create(request);

  if (response.stop_reason === "refusal") {
    throw new AnalysisError("The model declined to analyse this article.");
  }
  if (response.stop_reason === "max_tokens") {
    throw new AnalysisError("The analysis was cut off before it finished. Try again.");
  }

  const textBlock = response.content.find((b) => b.type === "text");
  if (!textBlock) throw new AnalysisError("The model returned no analysis.");

  let result;
  try {
    result = JSON.parse(textBlock.text);
  } catch {
    throw new AnalysisError("The model's reply could not be read. Try again.");
  }

  result.scores = normaliseScores(result.scores);
  result.meta = {
    model: response.model,
    truncated: article.text.length > MAX_ARTICLE_CHARS,
    input_tokens: response.usage.input_tokens,
    output_tokens: response.usage.output_tokens,
    analysed_at: new Date().toISOString(),
  };
  return result;
}
