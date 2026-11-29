import { termPolarity } from "../methods.js";

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Highlights a method's key terms inside the headline text.
export default function Highlight({ text, prediction, method }) {
  if (!prediction || prediction.error || !prediction.key_terms.length) {
    return <span>{text}</span>;
  }
  const byTerm = new Map();
  for (const t of prediction.key_terms) {
    // Lexicon negations look like "not … gain": highlight the sentiment word.
    const phrase = t.term.split(" … ").pop().toLowerCase();
    if (!byTerm.has(phrase)) byTerm.set(phrase, termPolarity(t, prediction.label, method));
  }
  const phrases = [...byTerm.keys()].sort((a, b) => b.length - a.length);
  const re = new RegExp(`\\b(${phrases.map(escape).join("|")})\\b`, "gi");

  const parts = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const polarity = byTerm.get(m[0].toLowerCase()) || "neu";
    parts.push(
      <mark key={m.index} className={`hl hl-${polarity}`}>
        {m[0]}
      </mark>
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <span>{parts}</span>;
}
