"""FastAPI backend.

Run with:  uvicorn headlinelens.api:app --reload
If frontend/dist exists (after `npm run build`), the React app is served at /.
"""

import csv
import io
import json

from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import __version__, config
from .llm import MODEL as LLM_MODEL
from .service import HeadlineAnalyzer

MAX_HEADLINES = 200
MAX_HEADLINE_CHARS = 500
CSV_TEXT_COLUMNS = ("headline", "text", "title", "sentence")

app = FastAPI(title="HeadlineLens", version=__version__)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

_analyzer: HeadlineAnalyzer | None = None


def get_analyzer() -> HeadlineAnalyzer:
    global _analyzer
    if _analyzer is None:
        _analyzer = HeadlineAnalyzer()
    return _analyzer


class AnalyzeRequest(BaseModel):
    headlines: list[str] = Field(..., min_length=1)
    use_llm: bool = True


def _clean(headlines: list[str]) -> list[str]:
    cleaned = [h.strip() for h in headlines if h and h.strip()]
    if not cleaned:
        raise HTTPException(400, "No non-empty headlines provided.")
    if len(cleaned) > MAX_HEADLINES:
        raise HTTPException(400, f"At most {MAX_HEADLINES} headlines per request.")
    too_long = [h for h in cleaned if len(h) > MAX_HEADLINE_CHARS]
    if too_long:
        raise HTTPException(400, f"Headlines must be at most {MAX_HEADLINE_CHARS} characters.")
    return cleaned


def _run(headlines: list[str], use_llm: bool) -> dict:
    analyzer = get_analyzer()
    results = analyzer.analyze(_clean(headlines), use_llm=use_llm)
    return {
        "results": results,
        "summary": {
            "count": len(results),
            "disagreements": sum(r["disagreement"] for r in results),
            "by_consensus": {label: sum(r["consensus"] == label for r in results)
                             for label in config.LABELS},
        },
    }


@app.get("/api/health")
def health() -> dict:
    analyzer = get_analyzer()
    return {
        "status": "ok",
        "version": __version__,
        "methods": ["lexicon", "tfidf", "llm", "vader"],
        "llm": {"live": analyzer.llm_live, "model": LLM_MODEL},
    }


@app.post("/api/analyze")
def analyze(req: AnalyzeRequest) -> dict:
    return _run(req.headlines, req.use_llm)


@app.post("/api/analyze-csv")
async def analyze_csv(file: UploadFile, use_llm: bool = True) -> dict:
    raw = await file.read()
    try:
        content = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        content = raw.decode("latin-1")
    rows = list(csv.reader(io.StringIO(content)))
    if not rows:
        raise HTTPException(400, "The CSV file is empty.")
    header = [h.strip().lower() for h in rows[0]]
    col = next((header.index(c) for c in CSV_TEXT_COLUMNS if c in header), None)
    if col is None:
        # No recognised header: treat every row (including the first) as data
        # and use the first column.
        col, data = 0, rows
    else:
        data = rows[1:]
    headlines = [r[col] for r in data if len(r) > col]
    return _run(headlines, use_llm)


@app.get("/api/metrics")
def metrics() -> dict:
    if not config.METRICS_JSON.exists():
        raise HTTPException(404, "No evaluation results yet. Run scripts/evaluate.py.")
    return json.loads(config.METRICS_JSON.read_text(encoding="utf-8"))


if config.FRONTEND_DIST.exists():
    app.mount("/", StaticFiles(directory=config.FRONTEND_DIST, html=True), name="frontend")
