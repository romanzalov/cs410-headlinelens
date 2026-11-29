"""Runs every method on a batch of headlines and flags disagreements."""

from collections import Counter

from .baselines import VaderClassifier
from .classical import TfidfClassifier
from .lexicon import LexiconClassifier
from .llm import LLMClassifier

# The three approaches being compared. VADER is shown as a reference baseline
# but does not count toward consensus or disagreement.
MAIN_METHODS = ["lexicon", "tfidf", "llm"]


class HeadlineAnalyzer:
    def __init__(self):
        self.lexicon = LexiconClassifier()
        self.tfidf = TfidfClassifier.load()
        self.vader = VaderClassifier()
        self.llm = LLMClassifier()

    @property
    def llm_live(self) -> bool:
        return self.llm.live

    def analyze(self, texts: list[str], use_llm: bool = True) -> list[dict]:
        per_method = {
            "lexicon": self.lexicon.predict_many(texts),
            "tfidf": self.tfidf.predict_many(texts),
            "vader": self.vader.predict_many(texts),
        }
        if use_llm:
            per_method["llm"] = self.llm.predict_many(texts)

        results = []
        for i, text in enumerate(texts):
            predictions = {name: preds[i].to_dict() for name, preds in per_method.items()}
            voting = [predictions[m]["label"] for m in MAIN_METHODS
                      if m in predictions and predictions[m]["error"] is None]
            counts = Counter(voting).most_common()
            consensus = counts[0][0] if counts and (len(counts) == 1 or counts[0][1] > counts[1][1]) else None
            results.append({
                "text": text,
                "predictions": predictions,
                "consensus": consensus,
                "disagreement": len(set(voting)) > 1,
            })
        return results
