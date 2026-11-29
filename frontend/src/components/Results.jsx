import { Fragment, useState } from "react";
import Highlight from "./Highlight.jsx";
import { METHODS, pct, termPolarity } from "../methods.js";

function LabelPill({ prediction }) {
  if (!prediction) return <span className="muted">—</span>;
  if (prediction.error) {
    return (
      <span className="pill pill-error" title={prediction.error}>
        unavailable
      </span>
    );
  }
  return (
    <span className="cell-label">
      <span className={`pill pill-${prediction.label}`}>{prediction.label}</span>
      <span className="conf">{pct(prediction.confidence)}</span>
    </span>
  );
}

function TermList({ prediction, method }) {
  if (!prediction) return null;
  if (prediction.error) return <p className="muted small">{prediction.error}</p>;
  if (!prediction.key_terms.length) return <p className="muted small">No key terms.</p>;
  return (
    <ul className="terms">
      {prediction.key_terms.map((t, i) => (
        <li key={i} className={`term term-${termPolarity(t, prediction.label, method)}`}>
          {t.term}
          {t.weight !== null && <span className="weight">{t.weight > 0 ? "+" : ""}{t.weight}</span>}
        </li>
      ))}
    </ul>
  );
}

function toCsv(results, methods) {
  const quote = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const header = ["headline", "consensus", "disagreement",
    ...methods.flatMap((m) => [`${m.key}_label`, `${m.key}_confidence`])];
  const rows = results.map((r) => [
    quote(r.text), r.consensus ?? "", r.disagreement,
    ...methods.flatMap((m) => {
      const p = r.predictions[m.key];
      return p && !p.error ? [p.label, p.confidence ?? ""] : ["", ""];
    }),
  ]);
  return [header, ...rows].map((r) => r.join(",")).join("\n");
}

export default function Results({ data }) {
  const [explainBy, setExplainBy] = useState("tfidf");
  const [onlyDisagree, setOnlyDisagree] = useState(false);
  const [open, setOpen] = useState(null);

  const methods = METHODS.filter((m) => data.results.some((r) => r.predictions[m.key]));
  const rows = onlyDisagree ? data.results.filter((r) => r.disagreement) : data.results;
  const { summary } = data;

  const download = () => {
    const blob = new Blob([toCsv(data.results, methods)], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "headlinelens_results.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <section className="card">
      <div className="summary">
        <div className="stat">
          <span className="stat-value">{summary.count}</span>
          <span className="stat-label">headlines</span>
        </div>
        <div className="stat">
          <span className="stat-value">{summary.disagreements}</span>
          <span className="stat-label">methods disagree</span>
        </div>
        {["positive", "neutral", "negative"].map((l) => (
          <div className="stat" key={l}>
            <span className="stat-value">{summary.by_consensus[l]}</span>
            <span className="stat-label">
              <span className={`dot dot-${l}`} /> {l} consensus
            </span>
          </div>
        ))}
      </div>

      <div className="toolbar">
        <label>
          Highlight terms from{" "}
          <select value={explainBy} onChange={(e) => setExplainBy(e.target.value)}>
            {methods.map((m) => (
              <option key={m.key} value={m.key}>{m.name}</option>
            ))}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={onlyDisagree} onChange={(e) => setOnlyDisagree(e.target.checked)} />
          Only show disagreements
        </label>
        <button className="secondary" onClick={download}>Download CSV</button>
      </div>

      <div className="table-wrap">
        <table className="results">
          <thead>
            <tr>
              <th className="col-text">Headline</th>
              {methods.map((m) => (
                <th key={m.key} className={m.main ? "" : "baseline"}>{m.short}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const idx = data.results.indexOf(r);
              const isOpen = open === idx;
              return (
                <Fragment key={idx}>
                  <tr className={`row ${r.disagreement ? "row-disagree" : ""}`}
                      onClick={() => setOpen(isOpen ? null : idx)}>
                    <td className="col-text">
                      {r.disagreement && <span className="flag" title="The methods disagree">disagree</span>}
                      <Highlight text={r.text} prediction={r.predictions[explainBy]} method={explainBy} />
                    </td>
                    {methods.map((m) => (
                      <td key={m.key} className={m.main ? "" : "baseline"}>
                        <LabelPill prediction={r.predictions[m.key]} />
                      </td>
                    ))}
                  </tr>
                  {isOpen && (
                    <tr className="detail">
                      <td colSpan={methods.length + 1}>
                        <div className="detail-grid">
                          {methods.map((m) => (
                            <div key={m.key}>
                              <h4>{m.name}</h4>
                              <TermList prediction={r.predictions[m.key]} method={m.key} />
                            </div>
                          ))}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small">
        Click a row to see each method's key terms. Percentages are each method's confidence;
        the LLM's confidence and terms are self-reported.
      </p>
    </section>
  );
}
