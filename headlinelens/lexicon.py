"""Loughran-McDonald finance lexicon classifier.

Counts positive and negative dictionary words in a headline. Following
Loughran & McDonald (2011), a positive word preceded within three tokens by a
negation word ("no", "not", "never", ...) counts as negative instead.
"""

from . import config
from .prediction import KeyTerm, Prediction
from .text import tokenize

NEGATIONS = {"no", "not", "none", "neither", "never", "nobody", "without", "isn't",
             "wasn't", "aren't", "weren't", "doesn't", "didn't", "don't", "cannot"}
NEGATION_WINDOW = 3


def _load_words(path) -> set[str]:
    with open(path, encoding="utf-8") as f:
        return {line.strip().lower() for line in f if line.strip()}


class LexiconClassifier:
    name = "lexicon"

    def __init__(self, positive: set[str] | None = None, negative: set[str] | None = None):
        self.positive = positive if positive is not None else _load_words(config.LM_POSITIVE)
        self.negative = negative if negative is not None else _load_words(config.LM_NEGATIVE)

    def predict(self, text: str) -> Prediction:
        tokens = tokenize(text)
        pos = neg = 0
        terms: list[tuple[str, int]] = []  # (term, +1 for positive / -1 for negative)
        for i, tok in enumerate(tokens):
            if tok in self.positive:
                window = tokens[max(0, i - NEGATION_WINDOW):i]
                negator = next((w for w in reversed(window) if w in NEGATIONS), None)
                if negator:
                    neg += 1
                    terms.append((f"{negator} … {tok}", -1))
                else:
                    pos += 1
                    terms.append((tok, 1))
            elif tok in self.negative:
                neg += 1
                terms.append((tok, -1))

        if pos > neg:
            label, confidence = "positive", pos / (pos + neg)
        elif neg > pos:
            label, confidence = "negative", neg / (pos + neg)
        else:
            # No sentiment words (or a tie): the lexicon has no evidence either way.
            label, confidence = "neutral", 0.5 if pos else None

        sign = {"positive": 1, "negative": -1}.get(label, 0)
        key_terms = [KeyTerm(t, float(s * sign) if sign else float(s)) for t, s in terms]
        return Prediction(label, confidence, key_terms)

    def predict_many(self, texts: list[str]) -> list[Prediction]:
        return [self.predict(t) for t in texts]
