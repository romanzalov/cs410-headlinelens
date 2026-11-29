"""Evaluate every method on the held-out test split.

Usage:
    python scripts/evaluate.py          # LLM results come from the cache only
    python scripts/evaluate.py --llm    # call the Claude API for uncached test sentences

Writes to results/: metrics.json, RESULTS.md, disagreements.csv,
predictions.csv, scores.png and confusion_matrices.png.
"""

import argparse
import json
import sys
from itertools import combinations
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import matplotlib  # noqa: E402

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
from sklearn.metrics import (accuracy_score, cohen_kappa_score,  # noqa: E402
                             confusion_matrix, f1_score, precision_recall_fscore_support)

from headlinelens import config, data  # noqa: E402
from headlinelens.baselines import MajorityClassifier, VaderClassifier  # noqa: E402
from headlinelens.classical import TfidfClassifier  # noqa: E402
from headlinelens.lexicon import LexiconClassifier  # noqa: E402
from headlinelens.llm import LLMClassifier  # noqa: E402

LABELS = config.LABELS
DISPLAY = {
    "majority": "Majority class",
    "vader": "VADER",
    "lexicon": "Loughran-McDonald",
    "tfidf": "TF-IDF + LR",
    "llm": "Zero-shot LLM",
}
MAIN = ["lexicon", "tfidf", "llm"]

# Chart tokens (reference palette from the dataviz guidance).
SURFACE = "#fcfcfb"
TEXT_PRIMARY = "#0b0b0b"
TEXT_SECONDARY = "#52514e"
GRID = "#e4e3df"
SERIES = ["#2a78d6", "#eb6834"]
BLUES = ["#fcfcfb", "#cde2fb", "#9ec5f4", "#6da7ec", "#3987e5", "#256abf", "#184f95", "#0d366b"]


def score(gold: list[str], pred: list[str]) -> dict:
    p, r, f, s = precision_recall_fscore_support(gold, pred, labels=LABELS, zero_division=0)
    return {
        "n": len(gold),
        "accuracy": round(accuracy_score(gold, pred), 4),
        "macro_f1": round(f1_score(gold, pred, labels=LABELS, average="macro", zero_division=0), 4),
        "per_class": {lab: {"precision": round(p[i], 4), "recall": round(r[i], 4),
                            "f1": round(f[i], 4), "support": int(s[i])}
                      for i, lab in enumerate(LABELS)},
        "confusion_matrix": confusion_matrix(gold, pred, labels=LABELS).tolist(),
    }


def run_llm(test: pd.DataFrame, call_api: bool) -> tuple[list | None, dict]:
    llm = LLMClassifier()
    texts = test["text"].tolist()
    if call_api:
        if not llm.live:
            sys.exit("--llm needs Claude API credentials (set ANTHROPIC_API_KEY).")
        missing = [t for t in texts if llm.cached(t) is None]
        print(f"LLM: {len(texts) - len(missing)} cached, calling the API for {len(missing)}...")
        preds = llm.predict_many(texts)
    else:
        preds = [llm.cached(t) for t in texts]
        covered = sum(p is not None for p in preds)
        if covered < len(texts):
            reason = (f"only {covered}/{len(texts)} test sentences have cached LLM "
                      "predictions; run with --llm to fill the cache")
            print(f"Skipping LLM: {reason}.")
            return None, {"status": "not_run", "reason": reason, "model": llm.model}
    errors = sum(p.error is not None for p in preds)
    return preds, {"status": "ok", "model": llm.model, "errors": errors}


def plot_scores(metrics: dict, methods: list[str], path: Path) -> None:
    fig, ax = plt.subplots(figsize=(8, 4.2), facecolor=SURFACE)
    ax.set_facecolor(SURFACE)
    x = np.arange(len(methods))
    width = 0.36
    for j, (key, name) in enumerate([("accuracy", "Accuracy"), ("macro_f1", "Macro-F1")]):
        vals = [metrics[m]["test"][key] for m in methods]
        bars = ax.bar(x + (j - 0.5) * width, vals, width - 0.03, color=SERIES[j], label=name,
                      zorder=3)
        for b, v in zip(bars, vals):
            ax.text(b.get_x() + b.get_width() / 2, v + 0.012, f"{v:.2f}", ha="center",
                    va="bottom", fontsize=8.5, color=TEXT_SECONDARY)
    ax.set_xticks(x, [DISPLAY[m] for m in methods], color=TEXT_PRIMARY, fontsize=9.5)
    ax.set_ylim(0, 1.05)
    ax.set_ylabel("Score on test split", color=TEXT_SECONDARY)
    ax.tick_params(axis="y", colors=TEXT_SECONDARY, labelsize=9)
    ax.tick_params(axis="x", length=0)
    ax.grid(axis="y", color=GRID, linewidth=0.8, zorder=0)
    for side in ("top", "right", "left"):
        ax.spines[side].set_visible(False)
    ax.spines["bottom"].set_color(GRID)
    ax.legend(frameon=False, loc="upper left", fontsize=9, labelcolor=TEXT_PRIMARY)
    ax.set_title("Accuracy and macro-F1 by method", loc="left", color=TEXT_PRIMARY, fontsize=12)
    fig.tight_layout()
    fig.savefig(path, dpi=200, facecolor=SURFACE)
    plt.close(fig)


def plot_confusions(metrics: dict, methods: list[str], path: Path) -> None:
    cmap = matplotlib.colors.LinearSegmentedColormap.from_list("blues", BLUES)
    fig, axes = plt.subplots(1, len(methods), figsize=(3.3 * len(methods), 3.6), facecolor=SURFACE)
    for ax, m in zip(np.atleast_1d(axes), methods):
        cm = np.array(metrics[m]["test"]["confusion_matrix"])
        # Row-normalise so colour shows recall per gold class; cells show counts.
        norm = cm / cm.sum(axis=1, keepdims=True)
        ax.imshow(norm, cmap=cmap, vmin=0, vmax=1)
        for i in range(3):
            for j in range(3):
                ax.text(j, i, cm[i, j], ha="center", va="center", fontsize=10,
                        color="#ffffff" if norm[i, j] > 0.55 else TEXT_PRIMARY)
        ax.set_xticks(range(3), [lab[:3] for lab in LABELS], fontsize=8.5, color=TEXT_SECONDARY)
        ax.set_yticks(range(3), [lab[:3] for lab in LABELS], fontsize=8.5, color=TEXT_SECONDARY)
        ax.set_xlabel("Predicted", fontsize=8.5, color=TEXT_SECONDARY)
        ax.set_title(DISPLAY[m], fontsize=10.5, color=TEXT_PRIMARY)
        ax.tick_params(length=0)
        for s in ax.spines.values():
            s.set_visible(False)
    np.atleast_1d(axes)[0].set_ylabel("Gold label", fontsize=8.5, color=TEXT_SECONDARY)
    fig.tight_layout()
    fig.savefig(path, dpi=200, facecolor=SURFACE)
    plt.close(fig)


def write_markdown(metrics: dict, methods: list[str], path: Path) -> None:
    lines = ["# Evaluation results", "",
             f"Test split: {metrics['dataset']['test']} sentences from Financial PhraseBank "
             "(50%-agreement set, stratified 80/20 split, seed 42).", "",
             "| Method | Accuracy | Macro-F1 | F1 neg | F1 neu | F1 pos | Macro-F1 (100% agree) |",
             "|---|---|---|---|---|---|---|"]
    for m in methods:
        t, a = metrics[m]["test"], metrics[m]["test_all_agree"]
        pc = t["per_class"]
        lines.append(f"| {DISPLAY[m]} | {t['accuracy']:.3f} | {t['macro_f1']:.3f} | "
                     f"{pc['negative']['f1']:.3f} | {pc['neutral']['f1']:.3f} | "
                     f"{pc['positive']['f1']:.3f} | {a['macro_f1']:.3f} |")
    llm = metrics["llm_status"]
    if llm["status"] != "ok":
        lines += ["", f"Zero-shot LLM: not evaluated yet ({llm['reason']})."]
    lines += ["", "## Agreement between methods (Cohen's kappa)", "",
              "| Pair | Kappa | Same label |", "|---|---|---|"]
    for pair in metrics["pairwise_agreement"]:
        lines.append(f"| {DISPLAY[pair['a']]} vs {DISPLAY[pair['b']]} | {pair['kappa']:.3f} | "
                     f"{pair['agreement']:.1%} |")
    d = metrics["disagreements"]
    lines += ["", "## Disagreements", "",
              f"The main methods disagree on {d['count']} of {metrics['dataset']['test']} test "
              f"sentences ({d['rate']:.1%}). When they all agree, they are right "
              f"{d['accuracy_when_all_agree']:.1%} of the time; when they disagree, the "
              f"best single method is right {d['best_method_accuracy_on_disagreements']:.1%} "
              "of the time.", "",
              *([f"Comparing only TF-IDF + LR and the zero-shot LLM would flag "
                 f"{metrics['tfidf_llm_flag']['rate']:.1%} of sentences; when those two agree they are "
                 f"right {metrics['tfidf_llm_flag']['accuracy_when_agree']:.1%} of the time.", ""]
                if "tfidf_llm_flag" in metrics else []),
              "| Sentence | Gold | " + " | ".join(DISPLAY[m] for m in d["methods"]) + " |",
              "|---|---|" + "---|" * len(d["methods"])]
    for ex in d["examples"]:
        lines.append(f"| {ex['text']} | {ex['gold']} | "
                     + " | ".join(ex[m] for m in d["methods"]) + " |")
    lines += ["", "![Scores](scores.png)", "", "![Confusion matrices](confusion_matrices.png)", ""]
    path.write_text("\n".join(lines), encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--llm", action="store_true", help="call the Claude API for uncached sentences")
    args = parser.parse_args()
    config.RESULTS_DIR.mkdir(parents=True, exist_ok=True)

    train, test = data.load_split()
    texts, gold = test["text"].tolist(), test["label"].tolist()

    preds = {
        "majority": MajorityClassifier(train["label"].tolist()).predict_many(texts),
        "vader": VaderClassifier().predict_many(texts),
        "lexicon": LexiconClassifier().predict_many(texts),
        "tfidf": TfidfClassifier.load().predict_many(texts),
    }
    llm_preds, llm_status = run_llm(test, args.llm)
    if llm_preds is not None:
        preds["llm"] = llm_preds
    methods = list(preds)
    labels = {m: [p.label for p in preds[m]] for m in methods}

    all_agree = (test["agreement"] == 100).to_numpy()
    summary = json.loads((config.PROCESSED_DIR / "summary.json").read_text())
    metrics = {"dataset": summary, "llm_status": llm_status, "methods": methods}
    for m in methods:
        metrics[m] = {
            "name": DISPLAY[m],
            "test": score(gold, labels[m]),
            "test_all_agree": score(list(np.array(gold)[all_agree]),
                                    list(np.array(labels[m])[all_agree])),
        }

    compared = [m for m in methods if m != "majority"]
    metrics["pairwise_agreement"] = [
        {"a": a, "b": b, "kappa": round(cohen_kappa_score(labels[a], labels[b]), 4),
         "agreement": round(float(np.mean(np.array(labels[a]) == np.array(labels[b]))), 4)}
        for a, b in combinations(compared, 2)]

    main_methods = [m for m in MAIN if m in methods]
    table = pd.DataFrame({"text": texts, "gold": gold, "agreement": test["agreement"],
                          **{m: labels[m] for m in compared}})
    table["disagree"] = table[main_methods].nunique(axis=1) > 1
    table.to_csv(config.RESULTS_DIR / "predictions.csv", index=False)
    disagreements = table[table["disagree"]].drop(columns="disagree")
    disagreements.to_csv(config.RESULTS_DIR / "disagreements.csv", index=False)

    agreed = table[~table["disagree"]]
    examples = (disagreements[disagreements["agreement"] == 100]
                .sample(n=min(8, len(disagreements)), random_state=config.RANDOM_SEED))
    metrics["disagreements"] = {
        "methods": main_methods,
        "count": int(len(disagreements)),
        "rate": round(len(disagreements) / len(table), 4),
        "accuracy_when_all_agree": round(float((agreed[main_methods[0]] == agreed["gold"]).mean()), 4),
        "best_method_accuracy_on_disagreements": round(max(
            float((disagreements[m] == disagreements["gold"]).mean()) for m in main_methods), 4),
        "examples": examples.drop(columns="agreement").to_dict(orient="records"),
    }

    if "llm" in methods:
        # A narrower flag: only compare the two strongest methods.
        same = table["tfidf"] == table["llm"]
        metrics["tfidf_llm_flag"] = {
            "rate": round(float((~same).mean()), 4),
            "accuracy_when_agree": round(float((table[same]["llm"] == table[same]["gold"]).mean()), 4),
        }

    config.METRICS_JSON.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    plot_scores(metrics, methods, config.RESULTS_DIR / "scores.png")
    plot_confusions(metrics, [m for m in methods if m != "majority"],
                    config.RESULTS_DIR / "confusion_matrices.png")
    write_markdown(metrics, methods, config.RESULTS_DIR / "RESULTS.md")

    for m in methods:
        t = metrics[m]["test"]
        print(f"{DISPLAY[m]:>18}: accuracy {t['accuracy']:.3f}  macro-F1 {t['macro_f1']:.3f}")
    print(f"Disagreements: {len(disagreements)} / {len(table)}")


if __name__ == "__main__":
    main()
