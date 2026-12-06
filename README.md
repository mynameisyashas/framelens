# FrameLens

A Chrome/Edge extension that estimates the political framing of the news article you are reading (ruling-side leaning, opposition leaning, neutral or unclear) and shows the wording behind the estimate.

FrameLens judges framing from wording only. It does not judge facts, credibility or the outlet.

![Popup showing an analysis](docs/popup.png)

## How it works

```
Any news page ──► Readability.js extracts headline + body (in the page, on click)
              ──► background service worker ──► one AI call (Google Gemini, free; or Anthropic Claude)
                    (relevance check + framing classification + evidence, as structured JSON)
              ──► popup shows label, score split, evidence quotes, quote balance, caveats
```

- **No list of supported sites.** The extension reads any page with Mozilla Readability and runs only when you click it. It uses the `activeTab` permission, so it cannot read pages in the background.
- **Two providers.** Google Gemini is the default because it has a free API tier. Anthropic Claude is the paid option. Both use the same prompt and output schema (`src/providers/`).
- **One model call does it all.** The prompt in `src/analyze.js` first asks whether the article is political. It then asks for four scores that add up to 100, and up to six pieces of evidence, each quoted verbatim from the article. A JSON schema (structured outputs) guarantees the reply's shape.
- **Click a piece of evidence** to find and highlight that sentence on the page.
- **Ruling/opposition depends on time and place.** The national ruling and opposition sides are set in Settings. For state-level stories, the model works out that state's governing party and names it in the result.
- Results are cached per tab URL for the browser session.

## Install (no coding needed)

1. On this GitHub page click **Code → Download ZIP**, then extract the ZIP.
2. Open `chrome://extensions` (or `edge://extensions`) and turn on **Developer mode**.
3. Click **Load unpacked** and choose the extracted **`dist`** folder.
4. Get a free Gemini key at **https://aistudio.google.com/apikey** (sign in with Google → **Create API key**, no card needed).
5. Click the FrameLens icon → **Settings**. Choose **Google Gemini (free)**, paste the key, and click **Save**.
6. Open a news article, click the FrameLens icon, then **Analyse this article**.

### Free-tier limits

The Gemini free tier allows a limited number of requests per minute and per day. Google changes the exact numbers often; check the rate-limit page in AI Studio. If you hit the limit, FrameLens says so. You can wait, or pick a different model (Flash-Lite models usually have a higher daily allowance): in Settings, click **Load models** to list every model your key can use. Google may use free-tier inputs to improve its products, so don't analyse private pages.

### Using Claude instead

Choose **Anthropic Claude (paid)** in Settings and paste a key from console.anthropic.com. The default model is Claude Opus 5.5; Sonnet 5.5 and Haiku 5.5 are cheaper.

### About API keys

Keys are stored in `chrome.storage.local` and sent only to the chosen provider. Anyone with access to that browser profile can read them. If you share the extension with other people, put a small proxy in front of the API that holds the key.

### Building from source

Only needed if you change the code (requires Node.js 18+):

```bash
npm install
```

```bash
npm run build
```

Then click the reload icon on the FrameLens card in `chrome://extensions`.

## Evaluation (Module 5)

Label a test set yourself, then measure how well the model agrees with you:

```bash
export GEMINI_API_KEY=your-gemini-key
```

```bash
npm run eval -- eval/your-labels.jsonl --provider gemini
```

For Claude, set `ANTHROPIC_API_KEY` and use `--provider claude`. Add `--model <id>` to choose a model. With Gemini the script sends one article at a time and waits a minute when it hits the free-tier limit, so 100 articles can take a while and may need more than one day's free allowance.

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
- Run the script on two models (for example a Gemini Flash and a Flash-Lite model) to get a comparison table.

## Project layout

| Path | What it is |
|---|---|
| `src/analyze.js` | Prompt, output schema and result checks. Shared by the extension and the eval script |
| `src/providers/gemini.js` | Google Gemini API call (REST) and model list |
| `src/providers/claude.js` | Anthropic Claude API call |
| `src/background.js` | Service worker: reads settings, calls the API, caches results |
| `src/extract.js` | Injected into the page: Readability extraction and "find on page" |
| `static/` | Manifest, popup, settings page (copied into `dist/` at build time) |
| `eval/evaluate.mjs` | Evaluation script |
| `scripts/build.mjs` | esbuild bundling into `dist/` |
| `scripts/make-icons.py` | Makes every icon size from `design/icon-source.png` (needs Pillow) |
| `static/logo.svg` | Wordmark shown in the popup and Settings page (turned white in dark mode) |
| `static/theme.css`, `static/theme.js` | Light/dark colours; follows the system unless changed in Settings |

## Limitations

- The model's knowledge of who governs each state may be out of date. The result names the sides it assumed, so the reader can check.
- An LLM's judgment of "bias" carries its own biases. Results can change slightly between runs.
- Pages behind paywalls, or pages that load the article late with scripts, may not extract fully. The popup says so when there's too little text.
- The extension sends the article text to the provider you choose (Google or Anthropic).
