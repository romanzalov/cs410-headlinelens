"""Zero-shot LLM classifier using the Claude API.

The model sees only the label definitions, with no training examples. It returns JSON
(enforced with structured outputs) holding a label, a self-reported confidence
and the words it says drove the label. Those words and the confidence are the
model's own account, not a faithful explanation like the TF-IDF weights.

The API no longer accepts a temperature setting, so repeated calls can differ.
For reproducibility, every prediction is cached on disk (data/cache/) keyed by
model, prompt version and headline, and evaluation reads from that cache.
"""

import hashlib
import json
import os
import threading
from concurrent.futures import ThreadPoolExecutor

import anthropic

from . import config
from .prediction import KeyTerm, Prediction

MODEL = os.environ.get("HEADLINELENS_LLM_MODEL", "claude-haiku-5-5")
PROMPT_VERSION = "v1"
MAX_WORKERS = 8

# Models that accept the server-side refusal fallback parameter.
_FALLBACK_MODELS = {"claude-opus-5-5", "claude-opus-5", "claude-fable-5-1", "claude-sonnet-5-5"}

SYSTEM_PROMPT = """You label the sentiment of English financial news headlines and short news sentences.

Judge each one the way an investor would: will this news most likely move the \
mentioned company's stock price up, down, or not at all?
- positive: good news for the company or its investors (growth, profit, \
contract wins, upgrades, losses narrowing, results beating expectations).
- negative: bad news for the company or its investors (declines, losses, \
layoffs, lawsuits, downgrades, results missing expectations).
- neutral: factual or descriptive with no clear impact on the stock price.

Finance wording differs from everyday language. "Liability", "tax", "cost" or \
"share" are not negative by themselves, and phrases like "fell less than \
expected" or "loss narrowed" are good news.

Return the label, your confidence from 0 to 1, and up to 5 words or short \
phrases copied exactly from the text that most influenced the label (an empty \
list if nothing did)."""

OUTPUT_SCHEMA = {
    "type": "object",
    "properties": {
        "label": {"type": "string", "enum": config.LABELS},
        "confidence": {"type": "number"},
        "key_terms": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["label", "confidence", "key_terms"],
    "additionalProperties": False,
}


def credentials_configured() -> bool:
    """True when the environment provides Claude API credentials.

    Set HEADLINELENS_LLM=on to force-enable (e.g. when using an `ant auth
    login` profile) or HEADLINELENS_LLM=off to disable live calls.
    """
    flag = os.environ.get("HEADLINELENS_LLM", "").lower()
    if flag in {"on", "1", "true"}:
        return True
    if flag in {"off", "0", "false"}:
        return False
    return bool(os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_AUTH_TOKEN"))


class LLMClassifier:
    name = "llm"

    def __init__(self, model: str = MODEL, cache_path=config.LLM_CACHE):
        self.model = model
        self.cache_path = cache_path
        self.live = credentials_configured()
        self._client = anthropic.Anthropic() if self.live else None
        self._lock = threading.Lock()
        self._cache = self._load_cache()

    # --- cache -----------------------------------------------------------
    def _key(self, text: str) -> str:
        raw = f"{self.model}|{PROMPT_VERSION}|{text}"
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()

    def _load_cache(self) -> dict[str, dict]:
        cache = {}
        if self.cache_path.exists():
            with open(self.cache_path, encoding="utf-8") as f:
                for line in f:
                    if line.strip():
                        entry = json.loads(line)
                        cache[entry["key"]] = entry["prediction"]
        return cache

    def _store(self, text: str, prediction: Prediction) -> None:
        key = self._key(text)
        with self._lock:
            self._cache[key] = prediction.to_dict()
            self.cache_path.parent.mkdir(parents=True, exist_ok=True)
            with open(self.cache_path, "a", encoding="utf-8") as f:
                f.write(json.dumps({"key": key, "model": self.model, "text": text,
                                    "prediction": prediction.to_dict()}) + "\n")

    def cached(self, text: str) -> Prediction | None:
        entry = self._cache.get(self._key(text))
        if entry is None:
            return None
        terms = [KeyTerm(**t) for t in entry.get("key_terms", [])]
        return Prediction(entry["label"], entry["confidence"], terms, entry.get("error"))

    # --- API call --------------------------------------------------------
    def _call(self, text: str) -> Prediction:
        kwargs = {}
        if self.model in _FALLBACK_MODELS:
            # On a safety-classifier refusal the API retries on a fallback model.
            kwargs = {"betas": ["server-side-fallback-2026-07-01"], "fallbacks": "default"}
        response = self._client.beta.messages.create(
            model=self.model,
            max_tokens=2048,
            system=SYSTEM_PROMPT,
            messages=[{"role": "user", "content": text}],
            # Classification needs little reasoning; low effort keeps cost down.
            output_config={"effort": "low",
                           "format": {"type": "json_schema", "schema": OUTPUT_SCHEMA}},
            **kwargs,
        )
        if response.stop_reason == "refusal":
            return Prediction("neutral", None, error="model declined to classify")
        if response.stop_reason == "max_tokens":
            return Prediction("neutral", None, error="response truncated")

        body = json.loads(next(b.text for b in response.content if b.type == "text"))
        confidence = min(max(float(body["confidence"]), 0.0), 1.0)
        terms = [KeyTerm(t) for t in body["key_terms"][:5] if t.strip()]
        return Prediction(body["label"], round(confidence, 4), terms)

    def predict(self, text: str) -> Prediction:
        hit = self.cached(text)
        if hit is not None:
            return hit
        if not self.live:
            return Prediction("neutral", None, error="LLM disabled: no Claude API credentials")
        try:
            prediction = self._call(text)
        except anthropic.AuthenticationError:
            return Prediction("neutral", None, error="invalid Claude API credentials")
        except anthropic.RateLimitError:
            return Prediction("neutral", None, error="rate limited, try again shortly")
        except anthropic.APIStatusError as e:
            return Prediction("neutral", None, error=f"API error {e.status_code}: {e.message}")
        except anthropic.APIConnectionError:
            return Prediction("neutral", None, error="could not reach the Claude API")
        if prediction.error is None:
            self._store(text, prediction)
        return prediction

    def predict_many(self, texts: list[str]) -> list[Prediction]:
        with ThreadPoolExecutor(max_workers=MAX_WORKERS) as pool:
            return list(pool.map(self.predict, texts))
