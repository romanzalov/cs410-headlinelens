"""Build the train/test split and the Loughran-McDonald word lists.

Usage:  python scripts/prepare_data.py

Expects data/raw/FinancialPhraseBank-v1.0/ (see README for the download link).
The LM word lists are extracted from the master dictionary bundled with the
pysentiment2 package and written to data/lexicon/.
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pandas as pd  # noqa: E402

from headlinelens import config, data  # noqa: E402


def build_lexicon() -> tuple[int, int]:
    import pysentiment2

    lm_csv = Path(pysentiment2.__file__).parent / "static" / "LM.csv"
    lm = pd.read_csv(lm_csv)
    # A non-zero value in these columns is the year the word was added.
    positive = sorted(lm.loc[lm["Positive"] > 0, "Word"].str.lower())
    negative = sorted(lm.loc[lm["Negative"] > 0, "Word"].str.lower())
    config.LEXICON_DIR.mkdir(parents=True, exist_ok=True)
    config.LM_POSITIVE.write_text("\n".join(positive) + "\n", encoding="utf-8")
    config.LM_NEGATIVE.write_text("\n".join(negative) + "\n", encoding="utf-8")
    return len(positive), len(negative)


def main() -> None:
    df = data.load_phrasebank()
    train, test = data.split(df)
    config.PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    train.to_csv(config.TRAIN_CSV, index=False)
    test.to_csv(config.TEST_CSV, index=False)

    n_pos, n_neg = build_lexicon()

    summary = {
        "sentences": len(df),
        "duplicates_removed": df.attrs["duplicates_removed"],
        "train": len(train),
        "test": len(test),
        "label_counts": df["label"].value_counts().to_dict(),
        "test_label_counts": test["label"].value_counts().to_dict(),
        "agreement_counts": df["agreement"].value_counts().sort_index().to_dict(),
        "lexicon_positive_words": n_pos,
        "lexicon_negative_words": n_neg,
    }
    (config.PROCESSED_DIR / "summary.json").write_text(json.dumps(summary, indent=2))
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
