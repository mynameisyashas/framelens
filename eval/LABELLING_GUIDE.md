# FrameLens labelling guide

Use this guide when you label articles for the evaluation set. Everyone who labels must follow the same rules, otherwise the labels measure the labellers rather than the articles. The definitions match the instructions FrameLens gives the model, so both are judged on the same criteria.

## The one rule that matters most

**Label how the article is written, not what happened.** A report on a government failure is not opposition-leaning just because the news is bad for the government. If it is told in neutral language and the government's response is included, it is **neutral**.

## The five labels

| Label | Use it when |
|---|---|
| **Ruling-side leaning** | The wording favours the ruling side: praise or flattering words for it, dismissive or mocking words for its opponents, only its side quoted, or a headline that adopts its framing. |
| **Opposition leaning** | The same, in favour of the opposition. |
| **Neutral** | Both sides are described in similar, factual language. Claims are attributed to named sources, and the side being criticised gets to respond. |
| **Unclear** | Signals pull both ways, the text is too short or garbled, or you are still unsure after reading it twice. |
| **Not political** | The article is not really about government, parties, politicians, elections, laws or public policy (for example sport, weather, business or film with only a passing mention). |

**Who is "ruling"?** For national stories, the party or coalition governing India at the time the article was published. For a story about one state, the party governing *that state* at that time, which may be a national opposition party. Check if you're not sure.

## What to look for

To choose a leaning label you should be able to point to **at least two** of these in the article. If you find only one, choose Neutral or Unclear.

1. **Loaded words:** emotive or judgemental words chosen by the writer, such as *fiasco, slammed, visionary, desperate stunt, callous*.
2. **Unequal verbs:** one side "said" or "explained" while the other "claimed", "admitted" or "ranted".
3. **One-sided quotes:** only one side is quoted, or one side gets most of the space and the last word.
4. **Missing response:** the side being criticised is not asked for comment, or its answer is buried at the end.
5. **Headline vs body:** the headline is harsher or kinder to a side than the article itself supports.
6. **Speculation as fact:** guesses or allegations are written as if they were established.

**Quotes belong to the speaker.** "Opposition leaders called the policy anti-farmer" reports what someone said; that alone is not the outlet's bias. But choosing to quote only one side *is* a signal (point 3).

**Opinion pieces and editorials** are allowed to argue a position, but label their framing anyway.

## How to work

1. Read the whole article, not only the headline.
2. Choose your label **before** clicking "Analyse this article", so the model's answer doesn't influence you.
3. Don't discuss articles or look at your teammate's labels until you have **both finished**.
4. If you change your mind, update the label on the Dataset page.

## What a good test set looks like

- **60–100 articles** from at least four different outlets.
- A mix of labels: roughly a quarter each ruling-leaning, opposition-leaning and neutral, plus about 15% not political. A few unclear ones are normal.
- Both news reports and opinion pieces, published within the last year or two.
- Avoid choosing articles because you already "know" an outlet's leaning. Pick articles on a range of topics.

## After labelling

1. **First labeller:** on the Dataset page, click **Export for evaluation** and send the file to your teammate.
2. **Second labeller:** on your own Dataset page, click **Import a file…** with "Keep the labels in the file" **unticked**. Label every article, then export your own file.
3. Put both files in the `eval` folder and run:

   ```bash
   npm run agreement -- eval/first-file.jsonl eval/second-file.jsonl
   ```

   This prints Cohen's kappa for your report and writes `eval/gold.jsonl` (articles you agree on) and `eval/disagreements.jsonl` (articles to discuss).
4. Evaluate the model on the articles you agree on:

   ```bash
   npm run eval -- eval/gold.jsonl
   ```

In the report, give the kappa value and say how many articles were left out because you disagreed. If you discuss the disagreements and settle on a label, you can add them to `gold.jsonl`; say in the report that you did.
