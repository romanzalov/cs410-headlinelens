# HeadlineLens: Sentiment Triage for Financial News Headlines

CS 410 Text Information Systems, Fall 2026 final project
Roman Zalov (rzalov2), individual project, so I'm also the project coordinator

HeadlineLens is a small web app where you paste in financial news headlines (or upload a CSV) and it tells you whether each one is positive, negative or neutral news for investors. It also shows which words drove each label. Instead of trusting one model, it runs three different approaches side by side and flags the headlines where they disagree, since those are usually the ones worth reading yourself.

The three approaches:

1. **Loughran-McDonald lexicon**, a finance-specific word list (with a simple negation rule)
2. **TF-IDF + logistic regression**, trained on labeled data using the vector space ideas from class
3. **Zero-shot LLM**, Claude Haiku 5.5, given only a description of the labels and no training examples

I also included VADER, a general-purpose sentiment tool, as a baseline, because part of my motivation was that general tools misread finance language.

Links:
- Tutorial video (7.5 min, Illinois Media Space): https://mediaspace.illinois.edu/media/t/1_bv3ktb41
- Presentation slides: [`presentation/HeadlineLens_presentation.pptx`](presentation/HeadlineLens_presentation.pptx). The video uses a shorter version of these plus screenshots of the app, and what I say in it is in [`presentation/script.md`](presentation/script.md).
- Full results: [`results/RESULTS.md`](results/RESULTS.md)

![Analyze view](docs/images/analyze.jpg)

## Results

I evaluated everything on a held-out test set of 968 sentences from the Financial PhraseBank (details below). The data is about 59% neutral, so a model that always says "neutral" already gets 59% accuracy. Because of that I mainly look at macro-F1, which weights the three classes equally.

| Method | Accuracy | Macro-F1 | F1 neg | F1 neu | F1 pos | Macro-F1, sentences all annotators agreed on |
|---|---|---|---|---|---|---|
| Majority class (always neutral) | 0.594 | 0.248 | 0.000 | 0.745 | 0.000 | 0.255 |
| VADER | 0.537 | 0.493 | 0.381 | 0.600 | 0.499 | 0.488 |
| Loughran-McDonald lexicon | 0.618 | 0.490 | 0.403 | 0.741 | 0.326 | 0.472 |
| TF-IDF + logistic regression | 0.773 | 0.737 | 0.703 | 0.829 | 0.679 | 0.878 |
| Zero-shot LLM (Claude Haiku 5.5) | **0.834** | **0.823** | 0.833 | 0.861 | 0.774 | **0.952** |

![Scores](results/scores.png)
![Confusion matrices](results/confusion_matrices.png)

### What I found

**The LLM did best, even with no training data.** Haiku got 0.823 macro-F1 compared to 0.737 for the trained TF-IDF model. On the sentences every annotator agreed on, it was right about 96% of the time. Of the test sentences where only one of the two got it right, the LLM was right on 145 and TF-IDF on 86.

**The finance lexicon was a letdown.** I expected Loughran-McDonald to clearly beat VADER, but it came out basically even (0.490 vs 0.493). They fail in opposite directions:
- **VADER** calls 246 of the 575 neutral sentences positive. Most of that comes from words like "share", "shares", "value" and "agreement", which VADER scores as positive and which show up constantly in finance news. It also treats "liability" as negative.
- **Loughran-McDonald** calls 184 of the 272 positive sentences neutral. Its word list is about tone ("loss", "strong", "decline"), and it doesn't have direction words like "rose", "increased" or "up from", which is how a lot of finance news is actually written.

**Phrases are the hard part.** Something like "Operating loss narrowed" fools both lexicons because of the word "loss". TF-IDF gets it right thanks to the bigram "loss narrowed". "Shares fell less than expected" fools TF-IDF (it sees "fell"). The LLM handled both. It isn't perfect, though. It called "the company recognised a tax liability of EUR 3 mn" negative even though my prompt specifically says liability isn't negative by itself.

**Where the LLM goes wrong.** Its most common mistakes are positive sentences labeled neutral (67) and neutral sentences labeled positive (52). On the sentences all annotators agreed on, it only made 20 mistakes, and most of them are plain facts like "The order was worth EUR 8mn", which the annotators called neutral but the LLM read as good news. That's partly a labeling convention issue more than a reading comprehension one.

**Ambiguous sentences are hard for everyone.** On sentences where only 50% of annotators agreed, the LLM is right 58% of the time and TF-IDF 55%. On the 100%-agreement ones it's 96% and 90%. So a good chunk of the "errors" are on sentences people don't agree on either.

**The disagreement flag works, but it fires too often.** When all three methods agree, they're right 91% of the time. But because the lexicon is weak, they disagree on 49.5% of headlines, which is a lot to send to a human. Looking at the numbers afterwards, comparing just TF-IDF and the LLM would flag only 24.5% of headlines, and when those two agree they're right 90.6% of the time. I kept the original three-way vote from my proposal, but if I kept working on this I'd switch the flag to that.

**Cohen's kappa between methods is low,** about 0.17 to 0.22 for most pairs, so they really are making different mistakes. TF-IDF and the LLM agree the most (kappa 0.55).

## How it works

```
Browser (React)  -->  FastAPI backend  -->  lexicon / TF-IDF / LLM / VADER
                                          -->  majority vote + disagreement flag
                 <--  JSON with label, confidence and key terms for each method
```

### Data

I used Financial PhraseBank v1.0 (Malo et al., 2014). It has 4,846 sentences from financial news, each labeled by 5 to 8 annotators, released in four versions depending on how many annotators agreed (50%, 66%, 75%, 100%). I used the full 50% version and kept track of each sentence's agreement level so I could also report results on the 100% subset.

There were 8 duplicate sentences, which I removed before splitting so the same sentence couldn't end up in both train and test. That leaves 4,838 sentences, split 80/20 with stratification (3,870 train, 968 test, random seed 42). This is all in `scripts/prepare_data.py` and `headlinelens/data.py`.

### Loughran-McDonald lexicon (`headlinelens/lexicon.py`)

It counts positive and negative words from the LM dictionary (354 positive, 2,355 negative words, taken from the copy bundled with the `pysentiment2` package). Following Loughran and McDonald's paper, if a positive word has a negation ("not", "no", "never", ...) within the three words before it, it counts as negative. Whichever count is bigger wins, and ties or no matches are neutral. The confidence is just the share of matched words that agree with the label. If nothing matches I show no confidence, since there's no evidence either way.

### TF-IDF + logistic regression (`headlinelens/classical.py`)

This is a scikit-learn pipeline: a TF-IDF vectorizer (lowercased words, sublinear TF, min_df=2) followed by logistic regression with balanced class weights. I picked C and whether to use bigrams with 5-fold cross-validation on the training set, optimizing macro-F1. The best was C=5 with unigrams + bigrams (CV macro-F1 0.733, 12,195 features).

For the key terms, I take each word's TF-IDF value times its coefficient for the predicted class, minus the average coefficient across classes. The words with the biggest positive contribution are the ones that pushed the model toward that label. Since the model is linear, this is an exact explanation of what it did.

Top terms per class:
- **negative:** down, decreased, fell, lower, staff, dropped, down from
- **neutral:** is, approximately, includes, development, business, stake
- **positive:** increase, rose, increased, up from, up, grew, signed

### Zero-shot LLM (`headlinelens/llm.py`)

Each headline is one call to the Claude API (`claude-haiku-5-5`, low effort). The system prompt describes the three labels from an investor's point of view and warns about finance wording like "liability" or "loss narrowed", but it doesn't include any labeled examples. I use structured outputs (a JSON schema), so the response always comes back as `{label, confidence, key_terms}`.

A couple of notes:
- I originally planned to use a bigger model (Opus), but Haiku is about 40x cheaper. The whole test set ran in about two and a half minutes for well under a dollar, and it still beat everything else.
- The API doesn't let you set the temperature anymore, so results can vary a bit between runs. To keep things reproducible, every prediction is saved in `data/cache/llm_predictions.jsonl` and the evaluation reads from that file. The cache is included in the repo, so you can reproduce my numbers without an API key.
- The LLM's confidence and key terms are self-reported. Unlike the TF-IDF weights, they aren't a real explanation of how the model decided, and the app says so.

### Combining the methods (`headlinelens/service.py`)

The three main methods vote and the majority label is the "consensus" (none if all three disagree). A headline gets the "disagree" flag if the methods don't all give the same label. VADER is shown for comparison but doesn't vote.

### Evaluation (`scripts/evaluate.py`)

This computes accuracy, macro-F1, per-class precision/recall/F1 and confusion matrices on the test set and on its 100%-agreement subset. It also computes Cohen's kappa between each pair of methods and the disagreement numbers. It writes everything to `results/`, including `predictions.csv` (every test sentence with every method's label) and `disagreements.csv`.

## Running it

You need Python 3.12 or newer (I used 3.13). It won't install on 3.10 or 3.11 because the pinned numpy and scikit-learn versions need a newer Python. Node.js is only needed if you want to change the frontend, since the built version is already in `frontend/dist`.

### Setup

```bash
git clone https://github.com/romanzalov/cs410-headlinelens.git
cd cs410-headlinelens
python -m venv .venv
# Windows:      .venv\Scripts\activate
# Mac/Linux:    source .venv/bin/activate
pip install -r requirements.txt
```

The processed data, the trained model, the LLM cache and the results are all in the repo, so you can go straight to running the app.

If `pip install` fails on Windows with an error mentioning long paths, it's because the `anthropic` package has some very long file names. Either clone the repo into a short folder (like `C:\code\headlinelens`) or turn on Windows long path support.

### Run the app

```bash
uvicorn headlinelens.api:app --port 8000
```

Then open http://localhost:8000. Click "Load sample headlines" (or paste your own, or upload a CSV with a `headline`, `text` or `title` column) and hit Analyze. There's a small CSV to try in `docs/sample_headlines.csv`. You can:
- pick which method's key terms get highlighted (green pushes toward positive, red toward negative)
- click a row to see every method's key terms and weights
- filter to only the disagreements
- download the results as CSV

The Evaluation tab shows the test set results.

Without an API key, the LLM column only works for headlines that are already in the cache, which includes the sample headlines and the whole test set. Anything else shows "unavailable" in that column, and the badge in the top right says "LLM cache only". To run the LLM on new headlines, copy `.env.example` to `.env` and put your Claude API key in it.

To work on the frontend with hot reload:

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173, forwards /api to port 8000
npm run build      # updates frontend/dist
```

### Reproduce the results

```bash
python scripts/prepare_data.py    # dedupe, split, extract the LM word lists
python scripts/train_tfidf.py     # grid search, takes ~30 seconds
python scripts/evaluate.py        # uses the cached LLM predictions
```

`python scripts/evaluate.py --llm` calls the API for any test sentence that isn't cached yet. That needs an API key, and it only matters if you change the model or the prompt.

### API

```bash
curl -X POST localhost:8000/api/analyze -H "Content-Type: application/json" \
     -d '{"headlines": ["Operating loss narrowed to EUR 1.2 mn"], "use_llm": true}'
curl -X POST "localhost:8000/api/analyze-csv?use_llm=false" -F "file=@news.csv"
curl localhost:8000/api/metrics
```

There are auto-generated API docs at http://localhost:8000/docs. Requests are limited to 200 headlines with up to 500 characters each.

### Tests

```bash
pytest
```

There are 14 tests covering the tokenizer, the lexicon (including the negation rule), the TF-IDF predictions and explanations, the LLM being disabled without a key, and all the API endpoints. They never call the real API.

### Slides

The deck is generated from `results/metrics.json`, so it stays in sync with the numbers:

```bash
cd presentation
npm install
node build_slides.js
```

## Project layout

```
headlinelens/    backend: api.py, service.py, lexicon.py, classical.py, llm.py, baselines.py, ...
scripts/         prepare_data.py, train_tfidf.py, evaluate.py
frontend/        React app (frontend/dist is the built version FastAPI serves)
data/raw/        Financial PhraseBank v1.0 (CC BY-NC-SA 3.0, see License.txt)
data/processed/  train/test split
data/lexicon/    LM word lists
data/cache/      cached LLM predictions
models/          trained TF-IDF model
results/         metrics, charts, predictions
tests/           pytest tests
presentation/    slides, narration script, slide generator
docs/            screenshots and a sample CSV for trying the upload
```

## Limitations and what I'd do next

- The PhraseBank sentences come from news articles about mostly Finnish companies from 2004 to 2009. Real headlines are shorter and written differently, so I'd like to test on an actual headline feed.
- The lexicon really needs direction words. A small list of verbs like "rose" or "fell", flipped when the subject is something like cost or loss, would probably close a lot of the gap.
- Bag-of-words can't handle comparisons like "fell less than expected". A fine-tuned model like FinBERT would be the obvious next baseline.
- The disagreement flag should probably just compare TF-IDF and the LLM (see results above).
- The LLM's explanations are self-reported, and every live call costs a little money and takes about a second.

## Contribution

This was an individual project. I did everything: data prep, the classifiers and baselines, the backend, the frontend, the evaluation, the documentation and the presentation.

## References

- P. Malo, A. Sinha, P. Korhonen, J. Wallenius, P. Takala. Good debt or bad debt: Detecting semantic orientations in economic texts. *JASIST* 65(4), 2014. The dataset is CC BY-NC-SA 3.0.
- T. Loughran, B. McDonald. When is a liability not a liability? Textual analysis, dictionaries, and 10-Ks. *Journal of Finance* 66(1), 2011.
- C. J. Hutto, E. Gilbert. VADER: A parsimonious rule-based model for sentiment analysis of social media text. ICWSM 2014.
- Anthropic Claude API docs: https://platform.claude.com/docs
