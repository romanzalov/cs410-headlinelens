// Display metadata shared by the views.
export const METHODS = [
  { key: "lexicon", name: "Loughran-McDonald", short: "Lexicon", main: true },
  { key: "tfidf", name: "TF-IDF + LR", short: "TF-IDF", main: true },
  { key: "llm", name: "Zero-shot LLM", short: "LLM", main: true },
  { key: "vader", name: "VADER (baseline)", short: "VADER", main: false },
];

export const LABELS = ["negative", "neutral", "positive"];

export const SAMPLE_HEADLINES = [
  "Operating loss narrowed to EUR 1.2 mn from EUR 4.5 mn a year earlier.",
  "Shares fell less than expected after the earnings report.",
  "The company recognised a tax liability of EUR 3 mn related to the disposal.",
  "Nokia wins a five-year services contract with Hutchison Essar in India.",
  "Net sales decreased by 12% and the company laid off 150 employees.",
  "The annual general meeting will be held in Helsinki on 25 March.",
].join("\n");

// Which way a key term leans, for colouring highlights. Weights are relative
// to the predicted label: positive weight = pushed toward that label.
export function termPolarity(term, label, method) {
  const w = term.weight;
  if (w === null || w === undefined) {
    return label === "positive" ? "pos" : label === "negative" ? "neg" : "neu";
  }
  if (label === "positive") return w >= 0 ? "pos" : "neg";
  if (label === "negative") return w >= 0 ? "neg" : "pos";
  if (method === "lexicon" || method === "vader") return w > 0 ? "pos" : w < 0 ? "neg" : "neu";
  return "neu";
}

export const pct = (x) => (x === null || x === undefined ? "—" : `${Math.round(x * 100)}%`);
