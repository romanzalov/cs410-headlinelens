# HeadlineLens tutorial script

What I say in the tutorial video, with the time each part starts.
It's about 985 words, roughly 8 minutes.

## 0:00 · HeadlineLens

Hi, I'm Roman Zalov, and this is my CS 410 project, HeadlineLens. It's a small web app that takes financial news headlines and labels each one as positive, negative or neutral. It also shows which words led to that label, and it flags the headlines where the different methods don't agree.

## 0:23 · General sentiment tools get finance wrong

Why I picked this: the usual sentiment tools aren't built for finance text. Here's VADER, a popular general-purpose tool, on three sentences. It calls a tax liability negative, even though that's just accounting. It gets the second one right, but only because it likes the word shares. And it calls an operating loss that got smaller negative. So I wanted to try methods made for this kind of text, and show the evidence behind each label.

## 0:58 · Three approaches, side by side

I compared three approaches. First, the Loughran-McDonald dictionary, a finance word list where I count the positive and negative words. Second, TF-IDF with logistic regression, trained on about 3,900 labeled sentences. Third, an LLM, Claude Haiku 5.5, with no training examples, just the label definitions in the prompt. VADER is there as a baseline. If the three main methods don't all agree, the headline gets flagged.

## 1:28 · Installing and running it

Now the tutorial part: how to install it and run it yourself. You need Python 3.12 or newer. Clone the repo from my GitHub, make a virtual environment, activate it, and install the requirements with pip. Then start the server with uvicorn and open localhost port 8000 in your browser. You don't need an API key. The LLM answers for the sample headlines and the whole test set are saved in a cache file that's in the repo, so everything I show here works without one. If you do want live LLM calls on new headlines, put your Claude API key in a .env file. There's an example file in the repo. And you can run the tests with pytest.

## 2:21 · Using the app

Once it's running, the flow is simple. You paste or load some headlines, click Analyze, read the evidence behind each label, and then triage by looking at the ones where the methods disagree. Let me show it in the app.

## 2:40 · Demo: The app

I've started the server with uvicorn, and this is the app at localhost port 8000. The badge in the top right says LLM cache only, because I'm running it without an API key, the same way you would right after cloning. That's fine, because the LLM answers for the samples and the test set are cached.

## 3:06 · Demo: Loading headlines

I click Load sample headlines, which fills in six example headlines. You can also paste your own, one per line. Include LLM is checked, so the LLM's answers are included. Then I click Analyze.

## 3:23 · Demo: Results

This is the result. The summary at the top shows how many headlines there are, how many the methods disagree on, and the consensus counts. Each row has the label and confidence from the lexicon, TF-IDF, the LLM and VADER. The yellow disagree tag marks rows where the three main methods didn't give the same label.

## 3:49 · Demo: Reading the evidence

This dropdown picks whose key words get highlighted, and I've switched it to the LLM. Clicking a row opens the details. For 'shares fell less than expected', the lexicon finds nothing, TF-IDF says negative because of the word fell, VADER says positive only because of shares, and the LLM gets it right and points at the whole phrase.

## 4:15 · Demo: Only the disagreements

Ticking Only show disagreements hides the rows where everyone agreed. That's the triage idea: these are the headlines worth reading yourself. Download CSV saves the whole table if you want it in a spreadsheet.

## 4:32 · Demo: Uploading a CSV

You can also upload a CSV file. This is the sample file in the docs folder of the repo. The file needs a column called headline, text or title. Once it's picked, I click Analyze again.

## 4:49 · Demo: CSV results

It works the same way on the uploaded file. Some of these are tricky. For example, on 'the contract includes design, construction and delivery of equipment', the LLM says positive, but the annotators called it neutral. That's the most common kind of mistake the LLM makes.

## 5:10 · Demo: Evaluation tab

The Evaluation tab shows the results on the 968 test sentences. For each method there's accuracy, macro-F1, F1 for each class, and macro-F1 on the sentences all the annotators agreed on. The LLM row is highlighted because it has the best macro-F1.

## 5:30 · Demo: Confusion matrices

Below that are the confusion matrices. You can see VADER calling a lot of neutral sentences positive, and the lexicon calling a lot of positive sentences neutral.

## 5:43 · Demo: Disagreement examples

And here are example sentences where the methods disagree. A crossed-out label means that method got it wrong. At the bottom is the agreement between each pair of methods.

## 5:57 · Demo: API docs

Finally, everything also works through the API. FastAPI generates these docs at slash docs, and you can try each endpoint right in the browser with Try it out.

## 6:11 · Other ways to use it

To sum up the other ways to use it: a CSV file needs a column called headline, text or title, up to 200 rows. The API has endpoints for a list of headlines, for CSV files and for the metrics. And to reproduce my results, run the three scripts on the right: prepare the data, train the TF-IDF model, and evaluate. That gives exactly the numbers in the README.

## 6:42 · The LLM came out on top

Here are the results on the 968 test sentences. Always guessing neutral gets 59% accuracy but only 0.25 macro-F1. VADER and the finance lexicon both land around 0.49, so the finance dictionary didn't actually beat the general tool, which surprised me. TF-IDF with logistic regression gets 0.74. The LLM did best at 0.82, without any training data. On the sentences where all the annotators agreed, it gets 0.95.

## 7:13 · Thanks

So that's HeadlineLens. The LLM was the most accurate, the trained model was a solid second, and the finance dictionary on its own wasn't enough. Everything is on GitHub at github dot com slash romanzalov slash cs410-headlinelens, and the link is also in my TextData submission. Thanks for watching.
