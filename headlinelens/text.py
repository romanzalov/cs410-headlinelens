"""Tokenization shared by the lexicon and the TF-IDF model."""

import re

_TOKEN_RE = re.compile(r"[a-z]+(?:'[a-z]+)?")


def tokenize(text: str) -> list[str]:
    """Lowercase word tokens; numbers and punctuation are dropped."""
    return _TOKEN_RE.findall(text.lower())
