"""The result type every classifier returns."""

from dataclasses import asdict, dataclass, field


@dataclass
class KeyTerm:
    term: str
    # Signed contribution toward the predicted label. Positive means the term
    # pushed toward the label. Lexicon terms use +1/-1; the LLM gives no weight.
    weight: float | None = None


@dataclass
class Prediction:
    label: str
    confidence: float | None
    key_terms: list[KeyTerm] = field(default_factory=list)
    error: str | None = None

    def to_dict(self) -> dict:
        return asdict(self)
