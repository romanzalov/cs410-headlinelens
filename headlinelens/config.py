"""Shared paths and constants."""

from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent

# Optional local settings such as ANTHROPIC_API_KEY. Variables already set in
# the environment take precedence. .env is git-ignored.
load_dotenv(ROOT / ".env")

DATA_DIR = ROOT / "data"
RAW_DIR = DATA_DIR / "raw" / "FinancialPhraseBank-v1.0"
PROCESSED_DIR = DATA_DIR / "processed"
LEXICON_DIR = DATA_DIR / "lexicon"
CACHE_DIR = DATA_DIR / "cache"
MODELS_DIR = ROOT / "models"
RESULTS_DIR = ROOT / "results"
FRONTEND_DIST = ROOT / "frontend" / "dist"

TRAIN_CSV = PROCESSED_DIR / "train.csv"
TEST_CSV = PROCESSED_DIR / "test.csv"
LM_POSITIVE = LEXICON_DIR / "lm_positive.txt"
LM_NEGATIVE = LEXICON_DIR / "lm_negative.txt"
TFIDF_MODEL = MODELS_DIR / "tfidf_logreg.joblib"
LLM_CACHE = CACHE_DIR / "llm_predictions.jsonl"
METRICS_JSON = RESULTS_DIR / "metrics.json"

LABELS = ["negative", "neutral", "positive"]

# The four PhraseBank files are nested: every sentence in AllAgree is also in
# 75Agree, and so on down to 50Agree. We train/test on 50Agree (the full set)
# and record the strongest agreement level each sentence reaches.
AGREEMENT_FILES = {
    50: "Sentences_50Agree.txt",
    66: "Sentences_66Agree.txt",
    75: "Sentences_75Agree.txt",
    100: "Sentences_AllAgree.txt",
}

RANDOM_SEED = 42
TEST_SIZE = 0.2
