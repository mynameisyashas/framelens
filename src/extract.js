// Injected on demand into the active tab (no fixed list of supported sites).
// Mozilla Readability pulls the readable article out of any page.
import { Readability, isProbablyReaderable } from "@mozilla/readability";

export function extract() {
  const readerable = isProbablyReaderable(document);
  const parsed = new Readability(document.cloneNode(true)).parse();
  const text = (parsed?.textContent || "").replace(/\s+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return {
    title: parsed?.title || document.title,
    byline: parsed?.byline || "",
    site: parsed?.siteName || location.hostname,
    url: location.href,
    text,
    readerable,
  };
}

// Scrolls to and selects an indicator's quote on the page.
export function highlight(quote) {
  window.getSelection()?.removeAllRanges();
  // Try the full quote, then shorter prefixes in case the page's text differs slightly.
  const words = quote.split(/\s+/);
  for (const n of [words.length, 10, 6]) {
    const needle = words.slice(0, n).join(" ");
    if (needle && window.find(needle, false, false, true)) return true;
  }
  return false;
}
