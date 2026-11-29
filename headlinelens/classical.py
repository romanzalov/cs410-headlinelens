"""TF-IDF + logistic regression classifier (vector space model from the course).

Key terms come straight from the linear model: for the predicted class k, a
term's contribution is its TF-IDF weight times the class-k coefficient minus
the average coefficient across classes. Terms with the largest positive
contribution are the ones that pushed the prediction toward k.
"""

import joblib
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GridSearchCV, StratifiedKFold
from sklearn.pipeline import Pipeline

from . import config
from .prediction import KeyTerm, Prediction
from .text import tokenize

TOP_TERMS = 5


def build_pipeline() -> Pipeline:
    return Pipeline([
        ("tfidf", TfidfVectorizer(tokenizer=tokenize, token_pattern=None, lowercase=False,
                                  ngram_range=(1, 2), min_df=2, sublinear_tf=True)),
        ("clf", LogisticRegression(max_iter=2000, class_weight="balanced")),
    ])


def train(texts: list[str], labels: list[str]) -> GridSearchCV:
    """Pick C and the n-gram range by 5-fold cross-validated macro-F1."""
    search = GridSearchCV(
        build_pipeline(),
        param_grid={
            "clf__C": [0.5, 1, 2, 5, 10, 20],
            "tfidf__ngram_range": [(1, 1), (1, 2)],
        },
        scoring="f1_macro",
        cv=StratifiedKFold(n_splits=5, shuffle=True, random_state=config.RANDOM_SEED),
        n_jobs=-1,
    )
    search.fit(texts, labels)
    return search


class TfidfClassifier:
    name = "tfidf"

    def __init__(self, pipeline: Pipeline):
        self.pipeline = pipeline
        self.vectorizer: TfidfVectorizer = pipeline.named_steps["tfidf"]
        self.model: LogisticRegression = pipeline.named_steps["clf"]
        self.vocab = self.vectorizer.get_feature_names_out()
        # Coefficients relative to the class average, so a contribution reads
        # as "evidence for class k over the other classes".
        coef = self.model.coef_
        self.relative_coef = coef - coef.mean(axis=0, keepdims=True)

    @classmethod
    def load(cls, path=config.TFIDF_MODEL) -> "TfidfClassifier":
        return cls(joblib.load(path))

    def save(self, path=config.TFIDF_MODEL) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        joblib.dump(self.pipeline, path)

    def predict_many(self, texts: list[str]) -> list[Prediction]:
        X = self.vectorizer.transform(texts)
        probs = self.model.predict_proba(X)
        classes = list(self.model.classes_)
        results = []
        for i in range(len(texts)):
            k = int(np.argmax(probs[i]))
            row = X.getrow(i)
            contrib = row.data * self.relative_coef[k, row.indices]
            order = np.argsort(-contrib)[:TOP_TERMS]
            terms = [KeyTerm(self.vocab[row.indices[j]], round(float(contrib[j]), 4))
                     for j in order if contrib[j] > 0]
            results.append(Prediction(classes[k], round(float(probs[i, k]), 4), terms))
        return results

    def predict(self, text: str) -> Prediction:
        return self.predict_many([text])[0]
