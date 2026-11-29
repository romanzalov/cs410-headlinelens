# Evaluation results

Test split: 968 sentences from Financial PhraseBank (50%-agreement set, stratified 80/20 split, seed 42).

| Method | Accuracy | Macro-F1 | F1 neg | F1 neu | F1 pos | Macro-F1 (100% agree) |
|---|---|---|---|---|---|---|
| Majority class | 0.594 | 0.248 | 0.000 | 0.745 | 0.000 | 0.255 |
| VADER | 0.537 | 0.493 | 0.381 | 0.600 | 0.499 | 0.488 |
| Loughran-McDonald | 0.618 | 0.490 | 0.403 | 0.741 | 0.326 | 0.472 |
| TF-IDF + LR | 0.773 | 0.737 | 0.703 | 0.829 | 0.679 | 0.878 |
| Zero-shot LLM | 0.834 | 0.823 | 0.833 | 0.861 | 0.774 | 0.952 |

## Agreement between methods (Cohen's kappa)

| Pair | Kappa | Same label |
|---|---|---|
| VADER vs Loughran-McDonald | 0.202 | 50.9% |
| VADER vs TF-IDF + LR | 0.168 | 49.9% |
| VADER vs Zero-shot LLM | 0.212 | 52.2% |
| Loughran-McDonald vs TF-IDF + LR | 0.216 | 62.2% |
| Loughran-McDonald vs Zero-shot LLM | 0.215 | 61.2% |
| TF-IDF + LR vs Zero-shot LLM | 0.550 | 75.5% |

## Disagreements

The main methods disagree on 479 of 968 test sentences (49.5%). When they all agree, they are right 91.0% of the time; when they disagree, the best single method is right 75.6% of the time.

Comparing only TF-IDF + LR and the zero-shot LLM would flag 24.5% of sentences; when those two agree they are right 90.6% of the time.

| Sentence | Gold | Loughran-McDonald | TF-IDF + LR | Zero-shot LLM |
|---|---|---|---|---|
| In the first quarter of 2010 , the mark-to-market result was a pretax profit of EUR 133 million versus a loss of EUR 32 million in the same period last year . | positive | negative | negative | positive |
| Revenue from July to September grew 21 percent to EURO 2.3 billion , the Finnish company said Thursday . | positive | neutral | positive | positive |
| Vacon 's cash flow from operations grew to EUR 37.1 mn from EUR 21.9 mn a year ago . | positive | neutral | positive | positive |
| Clothing retail chain Sepp+ñl+ñ 's sales increased by 8 % to EUR 155.2 mn , and operating profit rose to EUR 31.1 mn from EUR 17.1 mn in 2004 . | positive | neutral | positive | positive |
| The sales of the Tiimari segment fell by 4.0 % year-on-year to EUR3 .3 m in June 2010 . | negative | neutral | negative | negative |
| Passenger-related revenue rose by 5.1 % to EUR 460.8 mn from EUR 438.5 mn in 2009 . | positive | neutral | positive | positive |
| The agreement must be approved by the Russian competition authorities before it enters into force . | neutral | negative | neutral | neutral |
| Profit before taxes amounted to EUR 56.5 mn , down from EUR 232.9 mn a year ago . | negative | neutral | negative | negative |

![Scores](scores.png)

![Confusion matrices](confusion_matrices.png)
