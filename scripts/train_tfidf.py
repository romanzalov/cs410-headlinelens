"""Train the TF-IDF + logistic regression model on the training split.

Usage:  python scripts/train_tfidf.py
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from headlinelens import classical, config, data  # noqa: E402


def main() -> None:
    train, _ = data.load_split()
    search = classical.train(train["text"].tolist(), train["label"].tolist())
    model = classical.TfidfClassifier(search.best_estimator_)
    model.save()

    info = {
        "best_params": {k: list(v) if isinstance(v, tuple) else v
                        for k, v in search.best_params_.items()},
        "cv_macro_f1": round(float(search.best_score_), 4),
        "vocabulary_size": len(model.vocab),
    }
    config.MODELS_DIR.mkdir(parents=True, exist_ok=True)
    (config.MODELS_DIR / "tfidf_training.json").write_text(json.dumps(info, indent=2))
    print(json.dumps(info, indent=2))

    # The most indicative terms per class, for the report.
    for i, label in enumerate(model.model.classes_):
        top = model.relative_coef[i].argsort()[::-1][:12]
        print(f"{label:>8}: " + ", ".join(model.vocab[j] for j in top))


if __name__ == "__main__":
    main()
