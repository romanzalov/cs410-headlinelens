import pytest

from headlinelens import config
from headlinelens.baselines import VaderClassifier
from headlinelens.classical import TfidfClassifier
from headlinelens.lexicon import LexiconClassifier
from headlinelens.llm import LLMClassifier
from headlinelens.text import tokenize


@pytest.fixture(scope="module")
def lexicon():
    return LexiconClassifier(positive={"gain", "strong"}, negative={"loss", "decline"})


def test_tokenize_drops_numbers_and_punctuation():
    assert tokenize("Profit rose 12% to EUR 3.4 mn, company's best") == \
        ["profit", "rose", "to", "eur", "mn", "company's", "best"]


def test_lexicon_counts_words(lexicon):
    pred = lexicon.predict("Strong gain despite a small loss")
    assert pred.label == "positive"
    assert pred.confidence == pytest.approx(2 / 3)
    assert [t.term for t in pred.key_terms] == ["strong", "gain", "loss"]


def test_lexicon_negates_positive_words(lexicon):
    pred = lexicon.predict("The company did not see any gain this quarter")
    assert pred.label == "negative"
    assert pred.key_terms[0].term == "not … gain"


def test_lexicon_without_matches_is_neutral(lexicon):
    pred = lexicon.predict("The board meets on Tuesday")
    assert pred.label == "neutral"
    assert pred.confidence is None
    assert pred.key_terms == []


def test_real_lm_dictionary_knows_finance_terms():
    lm = LexiconClassifier()
    assert "loss" in lm.negative
    # "liability" is negative in general-purpose dictionaries but not in LM.
    assert "liability" not in lm.negative


@pytest.mark.skipif(not config.TFIDF_MODEL.exists(), reason="run scripts/train_tfidf.py first")
def test_tfidf_predicts_and_explains():
    model = TfidfClassifier.load()
    pos = model.predict("Operating profit rose to EUR 13.1 mn from EUR 8.7 mn")
    neg = model.predict("Net sales decreased and the company laid off staff")
    assert pos.label == "positive"
    assert neg.label == "negative"
    assert 0 < pos.confidence <= 1
    assert any(t.term == "rose" for t in pos.key_terms)
    assert all(t.weight > 0 for t in pos.key_terms)


def test_vader_baseline():
    assert VaderClassifier().predict("Great results, excellent growth").label == "positive"


def test_llm_disabled_without_credentials(tmp_path):
    llm = LLMClassifier(cache_path=tmp_path / "cache.jsonl")
    pred = llm.predict("Shares fell less than expected")
    assert pred.error is not None
    assert pred.confidence is None
