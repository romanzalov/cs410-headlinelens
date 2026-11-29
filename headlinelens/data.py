"""Loading, de-duplicating and splitting the Financial PhraseBank."""

import pandas as pd
from sklearn.model_selection import train_test_split

from . import config


def _read_phrasebank_file(path) -> pd.DataFrame:
    rows = []
    # The files are Latin-1 encoded; each line is "sentence@label".
    with open(path, encoding="latin-1") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            sentence, _, label = line.rpartition("@")
            rows.append((sentence.strip(), label.strip()))
    return pd.DataFrame(rows, columns=["text", "label"])


def load_phrasebank() -> pd.DataFrame:
    """Return every 50Agree sentence with its label and highest agreement level."""
    base = _read_phrasebank_file(config.RAW_DIR / config.AGREEMENT_FILES[50])
    base["agreement"] = 50
    for level in (66, 75, 100):
        subset = _read_phrasebank_file(config.RAW_DIR / config.AGREEMENT_FILES[level])
        base.loc[base["text"].isin(set(subset["text"])), "agreement"] = level

    # A handful of sentences appear more than once. Dropping repeats keeps a
    # sentence from landing in both train and test.
    before = len(base)
    base = base.drop_duplicates(subset="text").reset_index(drop=True)
    base.attrs["duplicates_removed"] = before - len(base)
    return base


def split(df: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Stratified 80/20 train/test split with a fixed seed."""
    train, test = train_test_split(
        df,
        test_size=config.TEST_SIZE,
        stratify=df["label"],
        random_state=config.RANDOM_SEED,
    )
    return train.reset_index(drop=True), test.reset_index(drop=True)


def load_split() -> tuple[pd.DataFrame, pd.DataFrame]:
    """Read the saved train/test CSVs written by scripts/prepare_data.py."""
    return pd.read_csv(config.TRAIN_CSV), pd.read_csv(config.TEST_CSV)
