# HeadlineLens tutorial script

What I say in the tutorial video, with the time each part starts.
It's about 1553 words, roughly 12 minutes.

## 0:00 · HeadlineLens

Hi, I'm Roman Zalov, and this is my CS 410 project, HeadlineLens. It's a small web app that takes financial news headlines and labels each one as positive, negative or neutral. It also shows which words led to that label, and it flags the headlines where the different methods don't agree.

## 0:23 · General sentiment tools get finance wrong

The reason I picked this: if you follow the market you end up skimming a lot of headlines, and the usual sentiment tools aren't really built for finance text. Here's VADER, a popular general-purpose sentiment tool, on three sentences. The first one is about a tax liability. That's just accounting, but VADER sees the word liability and says negative. On the second one VADER says positive, but only because it scores the word shares as positive. The third one, an operating loss that got smaller, is good news, but VADER sees loss and says negative. So I wanted to try methods that are actually made for this kind of text, and show the evidence behind each label.

## 1:16 · Three approaches, side by side

I compared three approaches. The first is the Loughran-McDonald dictionary, which is a finance word list built from company filings. I just count the positive and negative words, with a small rule for negation. The second is what we did in class: TF-IDF features with a logistic regression model, trained on about 3,900 labeled sentences. For this one the key words come straight from the model's weights. The third is an LLM, Claude Haiku 5.5, with no training examples at all. I only describe the labels in the prompt. It returns a label, a confidence, and the words it thinks mattered. I also show VADER as a baseline. If the three main methods don't all agree, the headline gets flagged.

## 2:09 · Installing and running it

Now the tutorial part: how to install it and run it yourself. You need Python 3.12 or newer. Clone the repo from my GitHub, make a virtual environment, activate it, and install the requirements with pip. Then start the server with uvicorn and open localhost port 8000 in your browser. You don't need an API key. The LLM answers for the sample headlines and the whole test set are saved in a cache file that's in the repo, so everything on these slides works without one. If you do want live LLM calls on new headlines, put your Claude API key in a .env file. There's an example file in the repo. And you can run the tests with pytest.

## 3:03 · Using the app

Once it's running, the flow is simple. You paste or load some headlines, click Analyze, read the evidence behind each label, and then triage by looking at the ones where the methods disagree. Let me show it in the app.

## 3:22 · Demo: The app

I've started the server with uvicorn, and this is the app at localhost port 8000. The badge in the top right says LLM cache only, because I'm running it without an API key, the same way you would right after cloning. That's fine, because the LLM answers for the samples and the test set are cached.

## 3:48 · Demo: Loading headlines

I click Load sample headlines, which fills in six example headlines. You can also paste your own, one per line. Include LLM is checked, so the LLM's answers are included. Then I click Analyze.

## 4:04 · Demo: Results

This is the result. The summary at the top shows how many headlines there are, how many the methods disagree on, and the consensus counts. Each row has the label and confidence from the lexicon, TF-IDF, the LLM and VADER. The yellow disagree tag marks rows where the three main methods didn't give the same label.

## 4:30 · Demo: Reading the evidence

This dropdown picks whose key words get highlighted, and I've switched it to the LLM. Clicking a row opens the details. For 'shares fell less than expected', the lexicon finds nothing, TF-IDF says negative because of the word fell, VADER says positive only because of shares, and the LLM gets it right and points at the whole phrase.

## 4:57 · Demo: Only the disagreements

Ticking Only show disagreements hides the rows where everyone agreed. That's the triage idea: these are the headlines worth reading yourself. Download CSV saves the whole table if you want it in a spreadsheet.

## 5:13 · Demo: Uploading a CSV

You can also upload a CSV file. This is the sample file in the docs folder of the repo. The file needs a column called headline, text or title. Once it's picked, I click Analyze again.

## 5:30 · Demo: CSV results

It works the same way on the uploaded file. Some of these are tricky. For example, on 'the contract includes design, construction and delivery of equipment', the LLM says positive, but the annotators called it neutral. That's the most common kind of mistake the LLM makes.

## 5:52 · Demo: Evaluation tab

The Evaluation tab shows the results on the 968 test sentences. For each method there's accuracy, macro-F1, F1 for each class, and macro-F1 on the sentences all the annotators agreed on. The LLM row is highlighted because it has the best macro-F1.

## 6:12 · Demo: Confusion matrices

Below that are the confusion matrices. You can see VADER calling a lot of neutral sentences positive, and the lexicon calling a lot of positive sentences neutral.

## 6:25 · Demo: Disagreement examples

And here are example sentences where the methods disagree. A crossed-out label means that method got it wrong. At the bottom is the agreement between each pair of methods.

## 6:39 · Demo: API docs

Finally, everything also works through the API. FastAPI generates these docs at slash docs, and you can try each endpoint right in the browser with Try it out.

## 6:52 · Other ways to use it

There are a few other ways to use it. For a CSV upload, the file needs a column called headline, text or title. If there's no header it just uses the first column, and you can send up to 200 headlines at a time. Everything the page does also goes through a small REST API, so you can call it from a script. There's a POST endpoint for a list of headlines, one for CSV files, and one that returns the evaluation metrics. FastAPI also gives you interactive docs at slash docs. And if you want to reproduce my results, there are three scripts: prepare the data, train the TF-IDF model, and evaluate. Running them gives exactly the numbers in the README.

## 7:47 · Data: Financial PhraseBank

For data I used the Financial PhraseBank. It's around 4,800 sentences from financial news, and each one was labeled by five to eight people. I removed 8 duplicates and split it 80/20, so 3,870 sentences for training and 968 for testing. One thing to keep in mind is that 59% of the sentences are neutral, so just guessing neutral already gets you 59% accuracy. That's why I mostly look at macro-F1, which treats the three classes equally. I also report results on the sentences where every annotator agreed.

## 8:27 · How it fits together

This is how the pieces connect. The React frontend sends the headlines to a FastAPI backend. The backend runs all four methods. For the LLM it calls the Claude API and saves every answer to a cache file, so I don't pay twice and the results stay the same when you rerun them. Then it takes a majority vote, sets the disagreement flag, and sends everything back as JSON.

## 8:58 · The LLM came out on top

Here are the results on the 968 test sentences. Always guessing neutral gets 59% accuracy but only 0.25 macro-F1. VADER and the finance lexicon both land around 0.49, so the finance dictionary didn't actually beat the general tool, which surprised me. TF-IDF with logistic regression gets 0.74. The LLM did best at 0.82, without any training data. On the sentences where all the annotators agreed, it gets 0.95.

## 9:29 · Each method fails in its own way

Each method messes up in its own way. VADER calls 246 of the 575 neutral sentences positive, mostly because of words like share and value. The lexicon does the opposite: it calls 184 of the 272 positive sentences neutral, because it doesn't have words like rose or increased. TF-IDF's biggest problem is positive sentences called neutral, 84 of them. For the LLM it's 67. When I looked at the LLM's mistakes on the clear-cut sentences, most were plain facts like 'the order was worth 8 million euros', which the annotators called neutral and the LLM read as good news.

## 10:14 · Does the disagreement flag help?

Now the disagreement flag. When all three methods agree, they're right 91% of the time, so agreement is a pretty good sign. The problem is they disagree on 49.5% of headlines, mostly because the lexicon is weak, and that's a lot to hand to a person. Looking at it afterwards, if I only compare TF-IDF and the LLM, the flag goes down to 24.5% of headlines, and when those two agree they're right 91% of the time. So that's what I'd change.

## 10:51 · Limitations and next steps

A few limitations. The data is news sentences about mostly Finnish companies from 2004 to 2009, not real headlines. The lexicon really needs direction words. Bag-of-words can't handle things like less than expected. And the LLM's key words are just what it says mattered, not what it actually did internally. For next steps I'd add direction words to the lexicon, try a fine-tuned model like FinBERT, test on a real headline feed, and change the flag to just TF-IDF versus the LLM.

## 11:28 · Thanks

So that's HeadlineLens. The LLM was the most accurate, the trained model was a solid second, and the finance dictionary on its own wasn't enough. Everything is on GitHub at github dot com slash romanzalov slash cs410-headlinelens, and the link is also in my TextData submission. Thanks for watching.
