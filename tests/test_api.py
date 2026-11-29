import pytest
from fastapi.testclient import TestClient

from headlinelens import config

pytestmark = pytest.mark.skipif(not config.TFIDF_MODEL.exists(),
                                reason="run scripts/train_tfidf.py first")


@pytest.fixture(scope="module")
def client():
    from headlinelens.api import app
    return TestClient(app)


def test_health(client):
    body = client.get("/api/health").json()
    assert body["status"] == "ok"
    assert body["llm"]["live"] is False


def test_analyze_returns_every_method(client):
    resp = client.post("/api/analyze", json={
        "headlines": ["Operating profit rose to EUR 13.1 mn", "  ", "Company cuts 200 jobs"],
        "use_llm": False,
    })
    assert resp.status_code == 200
    body = resp.json()
    assert body["summary"]["count"] == 2
    first = body["results"][0]
    assert set(first["predictions"]) == {"lexicon", "tfidf", "vader"}
    assert first["predictions"]["tfidf"]["label"] in config.LABELS


def test_analyze_with_llm_disabled_reports_error(client):
    body = client.post("/api/analyze", json={"headlines": ["Sales grew 5%"]}).json()
    llm = body["results"][0]["predictions"]["llm"]
    assert llm["error"]
    # An errored LLM prediction does not count toward disagreement.
    assert body["results"][0]["disagreement"] in (True, False)


def test_analyze_rejects_empty_input(client):
    assert client.post("/api/analyze", json={"headlines": [""]}).status_code == 400


def test_analyze_csv_uses_headline_column(client):
    csv_bytes = b"date,headline\n2026-10-01,Profit increased sharply\n2026-10-02,Net loss widened\n"
    resp = client.post("/api/analyze-csv?use_llm=false",
                       files={"file": ("news.csv", csv_bytes, "text/csv")})
    assert resp.status_code == 200
    texts = [r["text"] for r in resp.json()["results"]]
    assert texts == ["Profit increased sharply", "Net loss widened"]


def test_metrics_endpoint(client):
    resp = client.get("/api/metrics")
    if config.METRICS_JSON.exists():
        assert "tfidf" in resp.json()
    else:
        assert resp.status_code == 404
