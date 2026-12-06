// Shared by the extension, the dataset page and the evaluation scripts.

export const LABELS = ["ruling_leaning", "opposition_leaning", "neutral", "unclear", "not_political"];

export const LABEL_NAMES = {
  ruling_leaning: "Ruling-side leaning",
  opposition_leaning: "Opposition leaning",
  neutral: "Neutral",
  unclear: "Unclear",
  not_political: "Not political",
};

// Articles longer than this are cut before analysis, and the UI says so.
export const MAX_ARTICLE_CHARS = 60000;
