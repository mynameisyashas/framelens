# FrameLens

A Chrome/Edge extension that estimates the political framing of the news article you are reading (ruling-side leaning, opposition leaning, neutral or unclear) and shows the wording behind the estimate.

FrameLens judges framing from wording only. It does not judge facts, credibility or the outlet.

![Popup showing an analysis](docs/popup.png)

## How it works

```
Any news page ──► Readability.js extracts headline + body (in the page, on click)
              ──► background service worker ──► one Claude API call
                    (relevance check + framing classification + evidence, as structured JSON)
              ──► popup shows label, score split, evidence quotes, quote balance, caveats
```

- **No list of supported sites.** The extension reads any page with Mozilla Readability and runs only when you click it. It uses the `activeTab` permission, so it cannot read pages in the background.
- **One model call does it all.** The prompt in `src/analyze.js` first asks whether the article is political. It then asks for four scores that add up to 100, and up to six pieces of evidence, each quoted verbatim from the article. A JSON schema (structured outputs) guarantees the reply's shape.
- **Click a piece of evidence** to find and highlight that sentence on the page.
- **Ruling/opposition depends on time and place.** The national ruling and opposition sides are set in Settings. For state-level stories, the model works out that state's governing party and names it in the result.
- Results are cached per tab URL for the browser session.

## Setup

```bash
npm install
```

```bash
npm run build
```

1. Open `chrome://extensions` (or `edge://extensions`) and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `dist/` folder.
3. Open FrameLens **Settings**, paste a Claude API key from console.anthropic.com, and save.
4. Open a news article and click the FrameLens icon, then **Analyse this article**.

### About the API key

For a classroom demo the key is stored in `chrome.storage.local` and sent straight to `api.anthropic.com`. Anyone with access to that browser profile can read it, so set a spending limit on the key in the Console. If you share the extension with other people, put a small proxy in front of the API that holds the key and forward the same request to it. The extension code doesn't need to change apart from the client's `baseURL`.

### Choosing a model

The default is Claude Opus 5.5. Sonnet 5.5 and Haiku 5.5 can be picked in Settings. A typical article is about 1.5–3k input tokens plus about 1k output tokens per analysis. Haiku is far cheaper per article; run the evaluation below on each model before you choose.

## Evaluation (Module 5)

Label a test set yourself, then measure how well the model agrees with you:

```bash
export ANTHROPIC_API_KEY=sk-ant-...
```

```bash
npm run eval -- eval/your-labels.jsonl --model claude-opus-5-5
```

Each line of the file is `{"title": "...", "text": "...", "url": "...", "label": "..."}`. The label is one of `ruling_leaning`, `opposition_leaning`, `neutral`, `unclear` or `not_political`. `eval/sample.jsonl` shows the format with four **made-up** articles. Don't report numbers from it.

The script prints:
- accuracy;
- precision, recall and F1 for each class, plus macro-F1;
- a confusion matrix.

It also writes every prediction, with the model's evidence, to `eval/results-<model>.jsonl` for error analysis.

Suggested method for the report:
- Aim for 60–100 real articles across several outlets, including non-political ones.
- Write a one-page labelling guideline first.
- Have two people label independently and report their agreement (Cohen's kappa), so the model's score can be compared with how often humans agree.
- Run the script on two models to get a comparison table.

## Project layout

| Path | What it is |
|---|---|
| `src/analyze.js` | Prompt, output schema and the API call. Shared by the extension and the eval script |
| `src/background.js` | Service worker: reads settings, calls the API, caches results |
| `src/extract.js` | Injected into the page: Readability extraction and "find on page" |
| `static/` | Manifest, popup, settings page (copied into `dist/` at build time) |
| `eval/evaluate.mjs` | Evaluation script |
| `scripts/build.mjs` | esbuild bundling into `dist/` |

## Limitations

- The model's knowledge of who governs each state may be out of date. The result names the sides it assumed, so the reader can check.
- An LLM's judgment of "bias" carries its own biases. Results can change slightly between runs.
- Pages behind paywalls, or pages that load the article late with scripts, may not extract fully. The popup says so when there's too little text.
- The extension sends the article text to the Claude API.
