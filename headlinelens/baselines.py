"""Reference baselines: VADER (general-purpose) and majority class."""

from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer

from .prediction import KeyTerm, Prediction
from .text import tokenize

# Thresholds recommended by the VADER authors.
POS_THRESHOLD = 0.05
NEG_THRESHOLD = -0.05


class VaderClassifier:
    name = "vader"

    def __init__(self):
        self.analyzer = SentimentIntensityAnalyzer()

    def predict(self, text: str) -> Prediction:
        compound = self.analyzer.polarity_scores(text)["compound"]
        if compound >= POS_THRESHOLD:
            label = "positive"
        elif compound <= NEG_THRESHOLD:
            label = "negative"
        else:
            label = "neutral"
        sign = {"positive": 1, "negative": -1}.get(label, 0)
        terms = []
        for tok in dict.fromkeys(tokenize(text)):
            valence = self.analyzer.lexicon.get(tok)
            if valence:
                terms.append(KeyTerm(tok, round(valence * sign, 3) if sign else valence))
        return Prediction(label, round(abs(compound), 4), terms)

    def predict_many(self, texts: list[str]) -> list[Prediction]:
        return [self.predict(t) for t in texts]


class MajorityClassifier:
    name = "majority"

    def __init__(self, train_labels: list[str]):
        self.label = max(set(train_labels), key=train_labels.count)

    def predict_many(self, texts: list[str]) -> list[Prediction]:
        return [Prediction(self.label, None) for _ in texts]
