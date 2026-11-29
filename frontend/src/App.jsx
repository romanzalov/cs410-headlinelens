import { useEffect, useRef, useState } from "react";
import { analyzeCsv, analyzeText, getHealth } from "./api.js";
import { SAMPLE_HEADLINES } from "./methods.js";
import Results from "./components/Results.jsx";
import Evaluation from "./components/Evaluation.jsx";

function Analyze({ health }) {
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [useLlm, setUseLlm] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);
  const fileInput = useRef(null);

  // Without credentials the LLM still answers from its cache (sample headlines
  // and the test set); anything uncached shows as unavailable.
  const llmLive = health?.llm?.live;

  const run = async () => {
    setLoading(true);
    setError(null);
    try {
      const headlines = text.split("\n").map((s) => s.trim()).filter(Boolean);
      if (!file && !headlines.length) throw new Error("Paste at least one headline or choose a CSV file.");
      setData(file ? await analyzeCsv(file, useLlm) : await analyzeText(headlines, useLlm));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const clearFile = () => {
    setFile(null);
    if (fileInput.current) fileInput.current.value = "";
  };

  return (
    <>
      <section className="card">
        <label htmlFor="headlines" className="field-label">Headlines, one per line</label>
        <textarea
          id="headlines"
          rows={7}
          value={text}
          disabled={!!file}
          placeholder="Paste financial news headlines here…"
          onChange={(e) => setText(e.target.value)}
        />
        <div className="controls">
          <button className="link" onClick={() => { clearFile(); setText(SAMPLE_HEADLINES); }}>
            Load sample headlines
          </button>
          <span className="sep">or</span>
          <label className="file">
            <input ref={fileInput} type="file" accept=".csv,text/csv"
                   onChange={(e) => setFile(e.target.files[0] || null)} />
            {file ? file.name : "Upload CSV"}
          </label>
          {file && <button className="link" onClick={clearFile}>remove</button>}
          <span className="spacer" />
          <label className="check" title={llmLive ? "" : "No Claude API credentials: only cached LLM predictions are available"}>
            <input type="checkbox" checked={useLlm} onChange={(e) => setUseLlm(e.target.checked)} />
            Include LLM {!llmLive && <span className="muted">(cache only)</span>}
          </label>
          <button className="primary" onClick={run} disabled={loading}>
            {loading ? "Analyzing…" : "Analyze"}
          </button>
        </div>
        <p className="muted small">
          CSV files need a column named <code>headline</code>, <code>text</code> or <code>title</code>{" "}
          (otherwise the first column is used). Up to 200 headlines per request.
        </p>
        {error && <p className="error">{error}</p>}
      </section>
      {data && <Results data={data} />}
    </>
  );
}

export default function App() {
  const [tab, setTab] = useState("analyze");
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState(false);

  useEffect(() => {
    getHealth().then(setHealth).catch(() => setHealthError(true));
  }, []);

  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>HeadlineLens</h1>
          <p className="tagline">Sentiment triage for financial news headlines</p>
        </div>
        <div className="status">
          {healthError && <span className="badge badge-off">API offline</span>}
          {health && (
            <span className={`badge ${health.llm.live ? "badge-on" : "badge-off"}`}>
              LLM {health.llm.live ? `live · ${health.llm.model}` : "cache only"}
            </span>
          )}
        </div>
      </header>
      <nav className="tabs" role="tablist">
        {[["analyze", "Analyze"], ["evaluation", "Evaluation"]].map(([key, label]) => (
          <button key={key} role="tab" aria-selected={tab === key}
                  className={tab === key ? "tab active" : "tab"} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
      </nav>
      <main>{tab === "analyze" ? <Analyze health={health} /> : <Evaluation />}</main>
      <footer className="footer muted small">
        CS 410 course project · Financial PhraseBank (Malo et al., 2014) · Loughran-McDonald
        dictionary · VADER (Hutto &amp; Gilbert, 2014)
      </footer>
    </div>
  );
}
