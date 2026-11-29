import { useEffect, useState } from "react";
import { getMetrics } from "../api.js";
import { LABELS } from "../methods.js";

function Confusion({ name, matrix }) {
  const rowTotals = matrix.map((r) => r.reduce((a, b) => a + b, 0));
  return (
    <figure className="confusion">
      <figcaption>{name}</figcaption>
      <table>
        <thead>
          <tr>
            <th className="corner">gold ↓ / pred →</th>
            {LABELS.map((l) => <th key={l}>{l.slice(0, 3)}</th>)}
          </tr>
        </thead>
        <tbody>
          {matrix.map((row, i) => (
            <tr key={i}>
              <th>{LABELS[i].slice(0, 3)}</th>
              {row.map((v, j) => {
                const share = rowTotals[i] ? v / rowTotals[i] : 0;
                return (
                  <td key={j} className={share > 0.55 ? "dark" : ""}
                      style={{ "--share": share }}
                      title={`${v} of ${rowTotals[i]} ${LABELS[i]} sentences predicted ${LABELS[j]}`}>
                    {v}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

export default function Evaluation() {
  const [metrics, setMetrics] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    getMetrics().then(setMetrics).catch((e) => setError(e.message));
  }, []);

  if (error) return <section className="card"><p className="error">{error}</p></section>;
  if (!metrics) return <section className="card"><p className="muted">Loading…</p></section>;

  const { methods, dataset, disagreements: dis, llm_status: llm } = metrics;
  const names = Object.fromEntries(methods.map((m) => [m, metrics[m].name]));

  return (
    <>
      <section className="card">
        <h2>Held-out test results</h2>
        <p className="muted">
          {dataset.test} test sentences from Financial PhraseBank (50%-agreement set, stratified
          80/20 split). Macro-F1 averages F1 over the three classes, so it isn't inflated by the
          59% neutral majority.
        </p>
        <div className="table-wrap">
          <table className="metrics">
            <thead>
              <tr>
                <th>Method</th><th>Accuracy</th><th>Macro-F1</th>
                <th>F1 neg</th><th>F1 neu</th><th>F1 pos</th><th>Macro-F1, 100% agree</th>
              </tr>
            </thead>
            <tbody>
              {methods.map((m) => {
                const t = metrics[m].test;
                const best = Math.max(...methods.map((x) => metrics[x].test.macro_f1));
                return (
                  <tr key={m} className={t.macro_f1 === best ? "best" : ""}>
                    <td>{names[m]}</td>
                    <td>{t.accuracy.toFixed(3)}</td>
                    <td><strong>{t.macro_f1.toFixed(3)}</strong></td>
                    {LABELS.map((l) => <td key={l}>{t.per_class[l].f1.toFixed(3)}</td>)}
                    <td>{metrics[m].test_all_agree.macro_f1.toFixed(3)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {llm.status !== "ok" && (
          <p className="note">Zero-shot LLM not evaluated yet: {llm.reason}.</p>
        )}
      </section>

      <section className="card">
        <h2>Confusion matrices</h2>
        <div className="confusions">
          {methods.filter((m) => m !== "majority").map((m) => (
            <Confusion key={m} name={names[m]} matrix={metrics[m].test.confusion_matrix} />
          ))}
        </div>
      </section>

      <section className="card">
        <h2>Where the methods disagree</h2>
        <p>
          The compared methods disagree on <strong>{dis.count}</strong> of {dataset.test} test
          sentences ({(dis.rate * 100).toFixed(1)}%). When they agree they are right{" "}
          {(dis.accuracy_when_all_agree * 100).toFixed(1)}% of the time, so a disagreement is a
          useful signal that a headline needs a human look.
        </p>
        <div className="table-wrap">
          <table className="metrics examples">
            <thead>
              <tr>
                <th>Sentence</th><th>Gold</th>
                {dis.methods.map((m) => <th key={m}>{names[m]}</th>)}
              </tr>
            </thead>
            <tbody>
              {dis.examples.map((ex, i) => (
                <tr key={i}>
                  <td className="col-text">{ex.text}</td>
                  <td><span className={`pill pill-${ex.gold}`}>{ex.gold}</span></td>
                  {dis.methods.map((m) => (
                    <td key={m}>
                      <span className={`pill pill-${ex[m]} ${ex[m] === ex.gold ? "" : "wrong"}`}>{ex[m]}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3>Agreement between methods</h3>
        <ul className="kappa">
          {metrics.pairwise_agreement.map((p) => (
            <li key={`${p.a}-${p.b}`}>
              {names[p.a]} vs {names[p.b]}: Cohen's κ = {p.kappa.toFixed(2)} (same label{" "}
              {(p.agreement * 100).toFixed(0)}%)
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
