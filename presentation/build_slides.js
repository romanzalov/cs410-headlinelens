// Builds the HeadlineLens slides and script.md from results/metrics.json.
//
//   cd presentation
//   npm install
//   node build_slides.js                 # HeadlineLens_presentation.pptx + script.md
//   node build_slides.js --video <dir>   # also a version with the demo screens, for the video
//
// The video version is shorter: it has the demo screenshots in docs/images/demo,
// leaves out the data, architecture, error, flag and limitations slides (those
// are in the full deck and the README), and uses shorter narration on a few
// slides. script.md follows the video version, with the time each part starts.
// Rerun this whenever the evaluation results change.

const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");

const ROOT = path.resolve(__dirname, "..");
const M = JSON.parse(fs.readFileSync(path.join(ROOT, "results", "metrics.json"), "utf8"));
const OUT_PPTX = path.join(__dirname, "HeadlineLens_presentation.pptx");
const OUT_SCRIPT = path.join(__dirname, "script.md");
const REPO_URL = "https://github.com/romanzalov/cs410-headlinelens";
const videoArg = process.argv.indexOf("--video");
const VIDEO_DIR = videoArg > -1 ? path.resolve(process.argv[videoArg + 1] || path.join(__dirname, "video")) : null;

// Narration pace used for the timestamps in script.md.
const WORDS_PER_SECOND = 2.3;

const USING_VIDEO_NARRATION = "Once it's running, the flow is simple. You paste or load some headlines, click Analyze, "
  + "read the evidence behind each label, and then triage by looking at the ones where the methods disagree. "
  + "Let me show it in the app.";

// Demo screens for the video: [screenshot in docs/images/demo, title, narration]
const DEMO = [
  ["01_start.jpg", "The app", "I've started the server with uvicorn, and this is the app at localhost port 8000. The badge "
    + "in the top right says LLM cache only, because I'm running it without an API key, the same way you would right "
    + "after cloning. That's fine, because the LLM answers for the samples and the test set are cached."],
  ["02_samples.jpg", "Loading headlines", "I click Load sample headlines, which fills in six example headlines. You can "
    + "also paste your own, one per line. Include LLM is checked, so the LLM's answers are included. Then I click Analyze."],
  ["03_results.jpg", "Results", "This is the result. The summary at the top shows how many headlines there are, how many "
    + "the methods disagree on, and the consensus counts. Each row has the label and confidence from the lexicon, TF-IDF, "
    + "the LLM and VADER. The yellow disagree tag marks rows where the three main methods didn't give the same label."],
  ["04_evidence.jpg", "Reading the evidence", "This dropdown picks whose key words get highlighted, and I've switched it "
    + "to the LLM. Clicking a row opens the details. For 'shares fell less than expected', the lexicon finds nothing, "
    + "TF-IDF says negative because of the word fell, VADER says positive only because of shares, and the LLM gets it "
    + "right and points at the whole phrase."],
  ["05_disagreements.jpg", "Only the disagreements", "Ticking Only show disagreements hides the rows where everyone "
    + "agreed. That's the triage idea: these are the headlines worth reading yourself. Download CSV saves the whole "
    + "table if you want it in a spreadsheet."],
  ["06_csv_chosen.jpg", "Uploading a CSV", "You can also upload a CSV file. This is the sample file in the docs folder "
    + "of the repo. The file needs a column called headline, text or title. Once it's picked, I click Analyze again."],
  ["07_csv_results.jpg", "CSV results", "It works the same way on the uploaded file. Some of these are tricky. For "
    + "example, on 'the contract includes design, construction and delivery of equipment', the LLM says positive, but "
    + "the annotators called it neutral. That's the most common kind of mistake the LLM makes."],
  ["08_eval_table.jpg", "Evaluation tab", "The Evaluation tab shows the results on the 968 test sentences. For each "
    + "method there's accuracy, macro-F1, F1 for each class, and macro-F1 on the sentences all the annotators agreed "
    + "on. The LLM row is highlighted because it has the best macro-F1."],
  ["09_eval_confusion.jpg", "Confusion matrices", "Below that are the confusion matrices. You can see VADER calling a "
    + "lot of neutral sentences positive, and the lexicon calling a lot of positive sentences neutral."],
  ["10_eval_examples.jpg", "Disagreement examples", "And here are example sentences where the methods disagree. A "
    + "crossed-out label means that method got it wrong. At the bottom is the agreement between each pair of methods."],
  ["11_api_docs.jpg", "API docs", "Finally, everything also works through the API. FastAPI generates these docs at "
    + "slash docs, and you can try each endpoint right in the browser with Try it out."],
];

// colors
const NAVY = "14213D";
const INK = "1A2230";
const GOLD = "FCA311";
const SLATE = "3D5A80";
const MIST = "F1F4F9";
const LINE = "D9DEE7";
const MUTED = "5B6577";
const ICE = "C9D6EA";
const WHITE = "FFFFFF";
const SENT = {
  positive: { fg: "2E7D4F", bg: "E3F2EA" },
  negative: { fg: "B23A2E", bg: "F8E3E0" },
  neutral: { fg: "5F6878", bg: "ECEEF2" },
};

// numbers from the evaluation
const has = (m) => M.methods.includes(m);
const f2 = (x) => x.toFixed(2);
const pct0 = (x) => `${Math.round(x * 100)}%`;
const pct1 = (x) => `${(x * 100).toFixed(1)}%`;
const LABELS = ["negative", "neutral", "positive"];
const ds = M.dataset;
const nTest = ds.test;
const testCounts = ds.test_label_counts;
const cell = (m, gold, pred) => M[m].test.confusion_matrix[LABELS.indexOf(gold)][LABELS.indexOf(pred)];
const compared = M.methods.filter((m) => m !== "majority");
const best = compared.reduce((a, b) => (M[a].test.macro_f1 >= M[b].test.macro_f1 ? a : b));
const llmOk = has("llm");
const dis = M.disagreements;
const kappas = M.pairwise_agreement.map((p) => p.kappa);
const llmModel = M.llm_status.model.replace("claude-", "Claude ").replace(/-(\d)-(\d)$/, " $1.$2").replace("haiku", "Haiku").replace("opus", "Opus").replace("sonnet", "Sonnet");

function largestError(m) {
  let top = null;
  LABELS.forEach((g) => LABELS.forEach((p) => {
    if (g !== p && (!top || cell(m, g, p) > top.n)) top = { gold: g, pred: p, n: cell(m, g, p) };
  }));
  return top;
}

function buildDeck(video) {
// deck setup
const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.33 x 7.5 in
pres.author = "Roman Zalov";
pres.title = "HeadlineLens: Sentiment Triage for Financial News Headlines";
pres.theme = { headFontFace: "Cambria", bodyFontFace: "Calibri" };

const W = 13.333;
const MARGIN = 0.6;

pres.defineSlideMaster({
  title: "HL_DARK",
  background: { color: NAVY },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: MARGIN, y: 2.2, w: 7.6, h: 1.4,
      fontFace: "Cambria", fontSize: 54, bold: true, color: WHITE, valign: "bottom", align: "left", margin: 0 }, text: "" } },
    { placeholder: { options: { name: "body", type: "body", x: MARGIN, y: 3.75, w: 7.6, h: 1.0,
      fontFace: "Calibri", fontSize: 24, color: ICE, valign: "top", align: "left", margin: 0 }, text: "" } },
  ],
});

pres.defineSlideMaster({
  title: "HL_CONTENT",
  background: { color: WHITE },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: MARGIN, y: 0.4, w: W - 2 * MARGIN, h: 0.85,
      fontFace: "Cambria", fontSize: 34, bold: true, color: NAVY, valign: "middle", align: "left", margin: 0 }, text: "" } },
    { text: { text: "HeadlineLens · CS 410 Fall 2026", options: { x: MARGIN, y: 6.95, w: 6, h: 0.3,
      fontFace: "Calibri", fontSize: 10, color: MUTED, margin: 0 } } },
  ],
  slideNumber: { x: W - MARGIN - 0.6, y: 6.95, w: 0.6, h: 0.3, fontFace: "Calibri", fontSize: 10, color: MUTED, align: "right" },
});

const notes = []; // [title, narration] pairs for script.md
const sections = new Set();

function addSection(name) {
  if (!sections.has(name)) {
    pres.addSection({ title: name });
    sections.add(name);
  }
}

function contentSlide(title, section, narration) {
  addSection(section);
  const slide = pres.addSlide({ masterName: "HL_CONTENT", sectionTitle: section });
  slide.addText(title, { placeholder: "title" });
  slide.addNotes(narration);
  notes.push([title, narration]);
  return slide;
}

function card(slide, x, y, w, h, opts = {}) {
  slide.addShape(pres.ShapeType.roundRect, {
    x, y, w, h, rectRadius: 0.08,
    fill: { color: opts.fill || WHITE },
    line: { color: opts.line || LINE, width: 1, dashType: opts.dash || "solid" },
    shadow: opts.shadow === false ? undefined : { type: "outer", color: "1A2230", opacity: 0.08, blur: 6, offset: 2, angle: 90 },
    objectName: opts.name,
  });
}

function numberCircle(slide, n, x, y, d = 0.5) {
  slide.addShape(pres.ShapeType.ellipse, { x, y, w: d, h: d, fill: { color: GOLD }, line: { color: GOLD } });
  slide.addText(String(n), { x, y, w: d, h: d, align: "center", valign: "middle", fontFace: "Calibri",
    fontSize: d > 0.45 ? 18 : 14, bold: true, color: NAVY, margin: 0, isTextBox: true });
}

function pill(slide, label, x, y, w = 1.15) {
  const c = SENT[label];
  slide.addShape(pres.ShapeType.roundRect, { x, y, w, h: 0.34, rectRadius: 0.17, fill: { color: c.bg }, line: { color: c.bg } });
  slide.addText(label, { x, y, w, h: 0.34, align: "center", valign: "middle", fontFace: "Calibri", fontSize: 13,
    bold: true, color: c.fg, margin: 0, isTextBox: true });
}

function text(slide, t, x, y, w, h, o = {}) {
  slide.addText(t, { x, y, w, h, fontFace: "Calibri", fontSize: 16, color: INK, valign: "top", margin: 0,
    isTextBox: true, ...o });
}

function stat(slide, value, label, x, y, w, color = NAVY) {
  text(slide, value, x, y, w, 0.95, { fontFace: "Cambria", fontSize: 54, bold: true, color, valign: "bottom" });
  text(slide, label, x, y + 1.0, w, 0.8, { fontSize: 15, color: MUTED });
}

function arrow(slide, x, y, w, h) {
  slide.addShape(pres.ShapeType.line, { x, y, w, h, line: { color: SLATE, width: 1.75, endArrowType: "triangle" } });
}

function lensMotif(slide) {
  slide.addShape(pres.ShapeType.ellipse, { x: 8.9, y: 1.45, w: 3.6, h: 3.6, fill: { color: NAVY }, line: { color: GOLD, width: 6 } });
  [["positive", 9.55], ["neutral", 10.4], ["negative", 11.25]].forEach(([l, x]) => {
    slide.addShape(pres.ShapeType.ellipse, { x, y: 2.95, w: 0.6, h: 0.6, fill: { color: SENT[l].fg }, line: { color: SENT[l].fg } });
  });
  slide.addShape(pres.ShapeType.line, { x: 11.75, y: 4.55, w: 1.0, h: 1.0, line: { color: GOLD, width: 10 } });
}

// 1. Title
{
  addSection("Intro");
  const s = pres.addSlide({ masterName: "HL_DARK", sectionTitle: "Intro" });
  s.addText("HeadlineLens", { placeholder: "title" });
  s.addText("Sentiment triage for financial news headlines", { placeholder: "body" });
  text(s, "Roman Zalov (rzalov2) · CS 410 Text Information Systems · Fall 2026", MARGIN, 5.6, 7.6, 0.4,
    { fontSize: 16, color: ICE });
  lensMotif(s);
  const n = "Hi, I'm Roman Zalov, and this is my CS 410 project, HeadlineLens. It's a small web app that takes "
    + "financial news headlines and labels each one as positive, negative or neutral. It also shows which words led "
    + "to that label, and it flags the headlines where the different methods don't agree.";
  s.addNotes(n);
  notes.push(["HeadlineLens", n]);
}

// 2. Motivation
{
  const n = video
    ? "Why I picked this: the usual sentiment tools aren't built for finance text. Here's VADER, a popular "
      + "general-purpose tool, on three sentences. It calls a tax liability negative, even though that's just "
      + "accounting. It gets the second one right, but only because it likes the word shares. And it calls an "
      + "operating loss that got smaller negative. So I wanted to try methods made for this kind of text, and show "
      + "the evidence behind each label."
    : "The reason I picked this: if you follow the market you end up skimming a lot of headlines, and the "
    + "usual sentiment tools aren't really built for finance text. Here's VADER, a popular general-purpose sentiment "
    + "tool, on three sentences. The first one is about a tax liability. That's just accounting, but VADER sees the "
    + "word liability and says negative. On the second one VADER says positive, but only because it scores the word "
    + "shares as positive. The third one, an operating loss that got smaller, is good news, but VADER sees loss and "
    + "says negative. So I wanted to try methods that are actually made for this kind of text, and show the evidence "
    + "behind each label.";
  const s = contentSlide("General sentiment tools get finance wrong", "Intro", n);
  const cases = [
    { t: "“The company recognised a tax liability of EUR 3 mn related to the disposal.”", vader: "negative",
      expect: "neutral", why: "“Liability” is just accounting here, not bad news." },
    { t: "“Shares fell less than expected after the earnings report.”", vader: "positive",
      expect: "positive", why: "Right answer, wrong reason. VADER scores the word “shares” as +1.2." },
    { t: "“Operating loss narrowed to EUR 1.2 mn from EUR 4.5 mn a year earlier.”", vader: "negative",
      expect: "positive", why: "It sees “loss” and misses that the loss got smaller." },
  ];
  const cw = (W - 2 * MARGIN - 2 * 0.35) / 3;
  cases.forEach((c, i) => {
    const x = MARGIN + i * (cw + 0.35);
    const y = 1.55;
    card(s, x, y, cw, 4.0, { name: `case-${i + 1}` });
    text(s, c.t, x + 0.3, y + 0.3, cw - 0.6, 1.5, { fontSize: 17, italic: true, color: INK });
    text(s, "VADER says", x + 0.3, y + 2.0, 1.6, 0.34, { fontSize: 14, color: MUTED, valign: "middle" });
    pill(s, c.vader, x + 1.9, y + 2.0);
    text(s, "Should be", x + 0.3, y + 2.5, 1.6, 0.34, { fontSize: 14, color: MUTED, valign: "middle" });
    pill(s, c.expect, x + 1.9, y + 2.5);
    text(s, c.why, x + 0.3, y + 3.2, cw - 0.6, 0.75, { fontSize: 15, color: INK });
  });
  text(s, "Goal: show the evidence behind each label, and flag the ones that look shaky.", MARGIN, 5.9, W - 2 * MARGIN, 0.4,
    { fontSize: 17, bold: true, color: SLATE });
}

// 3. Approach
{
  const n = video
    ? "I compared three approaches. First, the Loughran-McDonald dictionary, a finance word list where I count the "
      + "positive and negative words. Second, TF-IDF with logistic regression, trained on about 3,900 labeled "
      + `sentences. Third, an LLM, ${llmModel}, with no training examples, just the label definitions in the prompt. `
      + "VADER is there as a baseline. If the three main methods don't all agree, the headline gets flagged."
    : "I compared three approaches. The first is the Loughran-McDonald dictionary, which is a finance word "
    + "list built from company filings. I just count the positive and negative words, with a small rule for negation. "
    + "The second is what we did in class: TF-IDF features with a logistic regression model, trained on about 3,900 "
    + "labeled sentences. For this one the key words come straight from the model's weights. The third is an LLM, "
    + `${llmModel}, with no training examples at all. I only describe the labels in the prompt. It returns a label, `
    + "a confidence, and the words it thinks mattered. I also show VADER as a baseline. If the three main methods "
    + "don't all agree, the headline gets flagged.";
  const s = contentSlide("Three approaches, side by side", "Approach", n);
  const cols = [
    { h: "Finance lexicon", sub: "Loughran-McDonald", lines: ["354 positive + 2,355 negative words", "Negation rule: “not … gain”", "Key terms: the matched words"] },
    { h: "Trained model", sub: "TF-IDF + logistic regression", lines: ["Words + bigrams, C picked with 5-fold CV", "Trained on 3,870 sentences", "Key terms: from the model weights"] },
    { h: "Zero-shot LLM", sub: `${llmModel}, no examples`, lines: ["Only the label definitions in the prompt", "Returns JSON (structured outputs)", "Key terms: what the model says mattered"] },
  ];
  const cw = (W - 2 * MARGIN - 2 * 0.35) / 3;
  cols.forEach((c, i) => {
    const x = MARGIN + i * (cw + 0.35);
    card(s, x, 1.55, cw, 3.3, { name: `method-${i + 1}` });
    numberCircle(s, i + 1, x + 0.3, 1.85);
    text(s, c.h, x + 0.95, 1.83, cw - 1.2, 0.4, { fontFace: "Cambria", fontSize: 21, bold: true, color: NAVY });
    text(s, c.sub, x + 0.95, 2.25, cw - 1.2, 0.35, { fontSize: 14, color: MUTED });
    s.addText(c.lines.map((t, j) => ({ text: t, options: { bullet: true, breakLine: j < c.lines.length - 1 } })),
      { x: x + 0.3, y: 2.9, w: cw - 0.6, h: 1.8, fontFace: "Calibri", fontSize: 16, color: INK, valign: "top",
        paraSpaceAfter: 8, margin: 0, isTextBox: true });
  });
  card(s, MARGIN, 5.2, W - 2 * MARGIN, 0.85, { fill: MIST, line: MIST, shadow: false, name: "flag-strip" });
  text(s, [
    { text: "Disagreement flag: ", options: { bold: true, color: NAVY } },
    { text: "goes up when the three methods don't all give the same label. VADER is shown too, as a baseline.", options: { color: INK } },
  ], MARGIN + 0.3, 5.2, W - 2 * MARGIN - 0.6, 0.85, { fontSize: 16, valign: "middle" });
}

// Install and run
{
  const n = "Now the tutorial part: how to install it and run it yourself. You need Python 3.12 or newer. Clone the "
    + "repo from my GitHub, make a virtual environment, activate it, and install the requirements with pip. Then start the server "
    + "with uvicorn and open localhost port 8000 in your browser. You don't need an API key. The LLM answers for the "
    + "sample headlines and the whole test set are saved in a cache file that's in the repo, so everything I show "
    + "here works without one. If you do want live LLM calls on new headlines, put your Claude API key in a .env "
    + "file. There's an example file in the repo. And you can run the tests with pytest.";
  const s = contentSlide("Installing and running it", "Using it", n);
  const steps = [
    ["Get the code", `git clone ${REPO_URL}.git\ncd cs410-headlinelens`],
    ["Make a virtual environment (Python 3.12+)", ".venv\\Scripts\\activate          (Windows)\nsource .venv/bin/activate      (Mac/Linux)"],
    ["Install the requirements", "pip install -r requirements.txt"],
    ["Start the app, then open http://localhost:8000", "uvicorn headlinelens.api:app --port 8000"],
  ];
  steps[1][1] = "python -m venv .venv\n" + steps[1][1];
  steps.forEach(([h, code], i) => {
    const y = 1.5 + i * 1.3;
    numberCircle(s, i + 1, MARGIN, y + 0.02, 0.45);
    text(s, h, MARGIN + 0.65, y, 7.4, 0.4, { fontSize: 17, bold: true, color: NAVY });
    card(s, MARGIN + 0.65, y + 0.42, 7.4, 0.72, { fill: MIST, line: MIST, shadow: false, name: `cmd-${i + 1}` });
    text(s, code, MARGIN + 0.85, y + 0.42, 7.1, 0.72, { fontFace: "Courier New", fontSize: 13, color: INK, valign: "middle" });
  });
  card(s, 9.05, 1.5, 3.68, 5.05, { name: "good-to-know" });
  text(s, "Good to know", 9.3, 1.7, 3.2, 0.4, { fontFace: "Cambria", fontSize: 20, bold: true, color: NAVY });
  const tips = [
    "No API key needed. LLM answers for the samples and the test set are cached in the repo.",
    "For live LLM calls, copy .env.example to .env and add your Claude API key.",
    "Run the tests with: pytest",
    "pip error about long paths on Windows? Clone into a short folder like C:\\code.",
  ];
  s.addText(tips.map((t, j) => ({ text: t, options: { bullet: true, breakLine: j < tips.length - 1 } })),
    { x: 9.3, y: 2.25, w: 3.2, h: 4.1, fontFace: "Calibri", fontSize: 15, color: INK, valign: "top",
      paraSpaceAfter: 10, margin: 0, isTextBox: true });
}

// Using the app
{
  const n = "Once it's running, this is the main page. You can paste headlines into the box, one per line, or click "
    + "Load sample headlines like I did here. Leave Include LLM checked and click Analyze. Every row shows each "
    + "method's label and confidence, and the yellow disagree tag means the methods didn't all agree. The dropdown "
    + "picks whose key words get highlighted. Here I'm showing the LLM's. On 'shares fell less than expected', the "
    + "lexicon finds nothing, TF-IDF says negative because of the word fell, VADER says positive because of shares, "
    + "and the LLM gets it right and points at the whole phrase. It's not perfect though. On the tax liability one, "
    + "even the LLM says negative. If you click a row you see every method's key words with their weights. "
    + "[Switch to the live demo here: load the samples, click a row, change the highlight dropdown, tick only show "
    + "disagreements, click Download CSV, then upload a CSV file, and finally open the Evaluation tab.]";
  const s = contentSlide("Using the app", "Using it", video ? USING_VIDEO_NARRATION : n);
  const imgW = 8.4;
  const imgH = imgW * (799 / 1512);
  s.addImage({ path: path.join(ROOT, "docs", "images", "analyze.jpg"), x: MARGIN, y: 1.5, w: imgW, h: imgH,
    altText: "HeadlineLens results for six sample headlines, with each method's label and the LLM's key terms highlighted" });
  s.addShape(pres.ShapeType.rect, { x: MARGIN, y: 1.5, w: imgW, h: imgH, fill: { color: WHITE, transparency: 100 }, line: { color: LINE, width: 1 } });
  const points = [
    ["Paste or load headlines", "one per line, or upload a CSV"],
    ["Click Analyze", "label + confidence from each method"],
    ["Read the evidence", "pick whose words to highlight, click a row for details"],
    ["Triage", "show only disagreements, download as CSV"],
  ];
  points.forEach(([h, d], i) => {
    const y = 1.55 + i * 1.18;
    numberCircle(s, i + 1, 9.35, y, 0.45);
    text(s, h, 9.95, y - 0.02, 2.8, 0.4, { fontSize: 17, bold: true, color: NAVY });
    text(s, d, 9.95, y + 0.38, 2.8, 0.7, { fontSize: 14, color: INK });
  });
}

// Demo screens (video version only)
if (video) {
  DEMO.forEach(([file, title, n]) => {
    const s = pres.addSlide({ sectionTitle: "Using it" });
    s.background = { color: WHITE };
    s.addImage({ path: path.join(ROOT, "docs", "images", "demo", file), x: 0, y: 0, w: W, h: 7.5,
      altText: `HeadlineLens demo: ${title}` });
    s.addNotes(n);
    notes.push([`Demo: ${title}`, n]);
  });
}

// Other ways to use it
{
  const n = video
    ? "To sum up the other ways to use it: a CSV file needs a column called headline, text or title, up to 200 rows. "
      + "The API has endpoints for a list of headlines, for CSV files and for the metrics. And to reproduce my "
      + "results, run the three scripts on the right: prepare the data, train the TF-IDF model, and evaluate. That "
      + "gives exactly the numbers in the README."
    : "There are a few other ways to use it. For a CSV upload, the file needs a column called headline, text "
    + "or title. If there's no header it just uses the first column, and you can send up to 200 headlines at a time. "
    + "Everything the page does also goes through a small REST API, so you can call it from a script. There's a "
    + "POST endpoint for a list of headlines, one for CSV files, and one that returns the evaluation metrics. FastAPI "
    + "also gives you interactive docs at slash docs. And if you want to reproduce my results, there are three "
    + "scripts: prepare the data, train the TF-IDF model, and evaluate. Running them gives exactly the numbers in "
    + "the README.";
  const s = contentSlide("Other ways to use it", "Using it", n);
  const cols = [
    ["Upload a CSV", "A column named headline, text or title. No header? The first column is used. Up to 200 rows.",
      "date,headline\n2026-10-01,Profit rose 12%\n2026-10-02,Plant closes"],
    ["Call the API", "Same results as the page, as JSON. Interactive docs at /docs.",
      "POST /api/analyze\n{\"headlines\": [\"...\"],\n \"use_llm\": true}\nPOST /api/analyze-csv\nGET  /api/metrics"],
    ["Reproduce it", "Rebuilds the split, retrains and re-evaluates. Gives the same numbers as the README.",
      "python scripts/prepare_data.py\npython scripts/train_tfidf.py\npython scripts/evaluate.py"],
  ];
  const cw = (W - 2 * MARGIN - 2 * 0.35) / 3;
  cols.forEach(([h, d, code], i) => {
    const x = MARGIN + i * (cw + 0.35);
    card(s, x, 1.55, cw, 4.9, { name: `use-${i + 1}` });
    numberCircle(s, i + 1, x + 0.3, 1.85);
    text(s, h, x + 0.95, 1.88, cw - 1.2, 0.45, { fontFace: "Cambria", fontSize: 20, bold: true, color: NAVY });
    text(s, d, x + 0.3, 2.6, cw - 0.6, 1.3, { fontSize: 15, color: INK });
    card(s, x + 0.3, 4.0, cw - 0.6, 2.15, { fill: MIST, line: MIST, shadow: false, name: `use-code-${i + 1}` });
    text(s, code, x + 0.4, 4.1, cw - 0.8, 1.95, { fontFace: "Courier New", fontSize: 11, color: INK, valign: "middle" });
  });
}

// 4. Data (full deck only, like 5, 8, 9 and 10)
if (!video) {
  const neutralShare = ds.label_counts.neutral / ds.sentences;
  const n = "For data I used the Financial PhraseBank. It's around 4,800 sentences from financial news, and each one "
    + `was labeled by five to eight people. I removed ${ds.duplicates_removed} duplicates and split it 80/20, so `
    + `${ds.train.toLocaleString("en-US")} sentences for training and ${nTest} for testing. One thing to keep in mind is `
    + `that ${pct0(neutralShare)} of the sentences are neutral, so just guessing neutral already gets you ${pct0(neutralShare)} `
    + "accuracy. That's why I mostly look at macro-F1, which treats the three classes equally. I also report results "
    + "on the sentences where every annotator agreed.";
  const s = contentSlide("Data: Financial PhraseBank", "How it works", n);
  stat(s, ds.sentences.toLocaleString("en-US"), `sentences from financial news\n(${ds.duplicates_removed} duplicates removed)`, MARGIN, 1.6, 3.6);
  stat(s, pct0(neutralShare), "are neutral, so I use\nmacro-F1 as the main metric", MARGIN, 3.35, 3.8);
  stat(s, `${ds.train.toLocaleString("en-US")} / ${nTest}`, "train / test split\n(stratified, seed 42)", MARGIN, 5.1, 4.2, SLATE);
  s.addChart(pres.ChartType.bar, [{
    name: "Sentences", labels: ["Neutral", "Positive", "Negative"],
    values: [ds.label_counts.neutral, ds.label_counts.positive, ds.label_counts.negative],
  }], {
    x: 5.6, y: 1.55, w: 7.1, h: 4.3, barDir: "bar", objectName: "label-distribution",
    chartColors: [SENT.neutral.fg, SENT.positive.fg, SENT.negative.fg],
    showTitle: true, title: "Sentences per label", titleFontFace: "Calibri", titleFontSize: 16, titleColor: INK,
    showValue: true, dataLabelPosition: "outEnd", dataLabelFontSize: 14, dataLabelFontFace: "Calibri",
    dataLabelColor: INK, dataLabelFormatCode: "#,##0",
    catAxisLabelFontSize: 15, catAxisLabelFontFace: "Calibri", catAxisLabelColor: INK, catAxisOrientation: "maxMin",
    valAxisHidden: true, valGridLine: { style: "none" }, catGridLine: { style: "none" }, showLegend: false,
    barGapWidthPct: 45,
  });
  text(s, `How many annotators agreed: 100% on ${ds.agreement_counts["100"].toLocaleString("en-US")} sentences, `
    + `≥75% on ${ds.agreement_counts["75"].toLocaleString("en-US")}, ≥66% on ${ds.agreement_counts["66"]}, `
    + `≥50% on ${ds.agreement_counts["50"]}.`, 5.6, 6.0, 7.1, 0.6, { fontSize: 14, color: MUTED });
}

// 5. Architecture
if (!video) {
  const n = "This is how the pieces connect. The React frontend sends the headlines to a FastAPI backend. The backend "
    + "runs all four methods. For the LLM it calls the Claude API and saves every answer to a cache file, so I don't "
    + "pay twice and the results stay the same when you rerun them. Then it takes a majority vote, sets the "
    + "disagreement flag, and sends everything back as JSON.";
  const s = contentSlide("How it fits together", "How it works", n);
  const box = (x, y, w, h, title, sub, o = {}) => {
    card(s, x, y, w, h, { fill: o.fill || WHITE, line: o.line || LINE, dash: o.dash, shadow: o.shadow, name: o.name });
    text(s, title, x + 0.2, y + 0.12, w - 0.4, 0.4, { fontSize: 17, bold: true, color: o.color || NAVY });
    if (sub) text(s, sub, x + 0.2, y + 0.52, w - 0.4, h - 0.6, { fontSize: 14, color: o.subColor || MUTED });
  };
  box(MARGIN, 2.55, 2.55, 1.9, "React frontend", "Paste or upload CSV\nHighlights, CSV export\nEvaluation page", { name: "frontend" });
  arrow(s, MARGIN + 2.55, 3.5, 0.55, 0);
  box(3.7, 1.5, 2.45, 3.95, "FastAPI backend", "/api/analyze\n/api/analyze-csv\n/api/metrics\n\nAlso serves the\nReact app", { fill: NAVY, line: NAVY, color: WHITE, subColor: ICE, name: "backend" });
  const methods = [
    ["Loughran-McDonald lexicon", "lexicon.py"], ["TF-IDF + logistic regression", "classical.py (scikit-learn)"],
    ["Zero-shot LLM", "llm.py"], ["VADER baseline", "baselines.py"],
  ];
  methods.forEach(([t, sub], i) => {
    const y = 1.5 + i * 1.0;
    arrow(s, 6.15, y + 0.4, 0.6, 0);
    box(6.75, y, 3.45, 0.8, t, null, { dash: i === 3 ? "dash" : "solid", shadow: false, name: `m-${i}` });
    text(s, sub, 6.95, y + 0.45, 3.1, 0.3, { fontSize: 12, color: MUTED });
  });
  arrow(s, 10.2, 3.9, 0.45, 0);
  box(10.65, 3.25, 2.08, 1.3, "Claude API", "+ cache file for\nevery prediction", { fill: MIST, line: MIST, shadow: false, name: "claude" });
  arrow(s, 8.47, 5.45, 0, 0.45);
  box(3.7, 5.9, 6.5, 0.85, "Majority vote + disagreement flag → JSON", null, { fill: "FFF4DE", line: GOLD, shadow: false, name: "consensus" });
  text(s, "label, confidence and key terms for every method", 3.9, 6.37, 6.1, 0.3, { fontSize: 14, color: MUTED });
}

// 7. Results
{
  const order = M.methods;
  const tf = M.tfidf.test;
  let title = `${M[best].name} came out on top`;
  if (best === "llm") title = "The LLM came out on top";
  if (best === "tfidf") title = "The trained model came out on top";
  let n = `Here are the results on the ${nTest} test sentences. Always guessing neutral gets ${pct0(M.majority.test.accuracy)} `
    + `accuracy but only ${f2(M.majority.test.macro_f1)} macro-F1. VADER and the finance lexicon both land around `
    + `${f2((M.vader.test.macro_f1 + M.lexicon.test.macro_f1) / 2)}, so the finance dictionary didn't actually beat the `
    + `general tool, which surprised me. TF-IDF with logistic regression gets ${f2(tf.macro_f1)}.`;
  if (llmOk) {
    const l = M.llm.test;
    n += ` The LLM ${best === "llm" ? "did best" : "got"} at ${f2(l.macro_f1)}, without any training data. On the sentences `
      + `where all the annotators agreed, it gets ${f2(M.llm.test_all_agree.macro_f1)}.`;
  }
  const s = contentSlide(title, "Results", n);
  s.addChart(pres.ChartType.bar, [
    { name: "Accuracy", labels: order.map((m) => M[m].name), values: order.map((m) => M[m].test.accuracy) },
    { name: "Macro-F1", labels: order.map((m) => M[m].name), values: order.map((m) => M[m].test.macro_f1) },
  ], {
    x: MARGIN, y: 1.45, w: 8.9, h: 5.2, barDir: "col", barGrouping: "clustered",
    objectName: "scores-chart", chartColors: ["9AAAC4", GOLD],
    showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: "0.00", dataLabelFontSize: 12,
    dataLabelFontFace: "Calibri", dataLabelColor: INK,
    catAxisLabelFontSize: 13, catAxisLabelFontFace: "Calibri", catAxisLabelColor: INK,
    valAxisMinVal: 0, valAxisMaxVal: 1, valAxisMajorUnit: 0.2, valAxisLabelFontSize: 12, valAxisLabelFontFace: "Calibri",
    valAxisLabelColor: MUTED, valAxisLabelFormatCode: "0.0", valGridLine: { color: "E6E9EF", size: 0.75 },
    catGridLine: { style: "none" }, showLegend: true, legendPos: "t", legendFontSize: 14, legendFontFace: "Calibri",
    legendColor: INK, barGapWidthPct: 60,
  });
  card(s, 9.85, 1.6, 2.88, 4.9, { fill: MIST, line: MIST, shadow: false, name: "takeaways" });
  const side = [
    ["Best macro-F1", `${M[best].name}: ${f2(M[best].test.macro_f1)}`],
    ["Sentences everyone agreed on", `${M[best].name}: ${f2(M[best].test_all_agree.macro_f1)}`],
    ["Finance lexicon vs VADER", `${f2(M.lexicon.test.macro_f1)} vs ${f2(M.vader.test.macro_f1)}, basically even`],
  ];
  side.forEach(([h, d], i) => {
    const y = 1.85 + i * 1.5;
    text(s, h, 10.1, y, 2.45, 0.35, { fontSize: 14, color: MUTED });
    text(s, d, 10.1, y + 0.38, 2.45, 0.9, { fontSize: 17, bold: true, color: NAVY });
  });
}

// 8. Errors
if (!video) {
  const vadErr = cell("vader", "neutral", "positive");
  const lexErr = cell("lexicon", "positive", "neutral");
  const tfErr = largestError("tfidf");
  const cards = [
    { m: "vader", big: `${vadErr} / ${testCounts.neutral}`, cap: "neutral called positive",
      why: "Words like “share”, “value” and “agreement” count as positive for it." },
    { m: "lexicon", big: `${lexErr} / ${testCounts.positive}`, cap: "positive called neutral",
      why: "Has tone words like “loss”, but nothing like “rose” or “increased”." },
    { m: "tfidf", big: `${tfErr.n} / ${testCounts[tfErr.gold]}`, cap: `${tfErr.gold} called ${tfErr.pred}`,
      why: "Bigrams help (“loss narrowed”), but “fell less than expected” still trips it up." },
  ];
  let n = `Each method messes up in its own way. VADER calls ${vadErr} of the ${testCounts.neutral} neutral sentences `
    + `positive, mostly because of words like share and value. The lexicon does the opposite: it calls ${lexErr} of the `
    + `${testCounts.positive} positive sentences neutral, because it doesn't have words like rose or increased. TF-IDF's `
    + `biggest problem is ${tfErr.gold} sentences called ${tfErr.pred}, ${tfErr.n} of them.`;
  if (llmOk) {
    const e = largestError("llm");
    cards.push({ m: "llm", big: `${e.n} / ${testCounts[e.gold]}`, cap: `${e.gold} called ${e.pred}`,
      why: "Its misses on clear-cut sentences are mostly plain facts read as good news, like “The order was worth EUR 8mn.”" });
    n += ` For the LLM it's ${e.n}. When I looked at the LLM's mistakes on the clear-cut sentences, most were plain `
      + "facts like 'the order was worth 8 million euros', which the annotators called neutral and the LLM read as good news.";
  }
  const s = contentSlide("Each method fails in its own way", "Results", n);
  const k = cards.length;
  const gap = 0.3;
  const cw = (W - 2 * MARGIN - (k - 1) * gap) / k;
  cards.forEach((c, i) => {
    const x = MARGIN + i * (cw + gap);
    card(s, x, 1.55, cw, 4.3, { name: `error-${c.m}` });
    text(s, M[c.m].name, x + 0.3, 1.8, cw - 0.6, 0.4, { fontSize: 18, bold: true, color: SLATE });
    text(s, c.big, x + 0.3, 2.3, cw - 0.6, 1.0, { fontFace: "Cambria", fontSize: k > 3 ? 31 : 44, bold: true, color: NAVY, valign: "middle" });
    text(s, c.cap, x + 0.3, 3.35, cw - 0.6, 0.45, { fontSize: 16, bold: true, color: INK });
    text(s, c.why, x + 0.3, 3.9, cw - 0.6, 1.8, { fontSize: 15, color: MUTED });
  });
}

// 9. Disagreement
if (!video) {
  const pair = M.tfidf_llm_flag;
  let n = `Now the disagreement flag. When all three methods agree, they're right ${pct0(dis.accuracy_when_all_agree)} of `
    + `the time, so agreement is a pretty good sign. The problem is they disagree on ${pct1(dis.rate)} of headlines, `
    + "mostly because the lexicon is weak, and that's a lot to hand to a person.";
  if (pair) {
    n += ` Looking at it afterwards, if I only compare TF-IDF and the LLM, the flag goes down to ${pct1(pair.rate)} of `
      + `headlines, and when those two agree they're right ${pct0(pair.accuracy_when_agree)} of the time. So that's what I'd change.`;
  }
  const s = contentSlide("Does the disagreement flag help?", "Results", n);
  const cols = [
    [pct1(dis.accuracy_when_all_agree), "accurate when all three\nmethods agree", SENT.positive.fg],
    [pct1(dis.rate), "of headlines get flagged\n(that's a lot)", SENT.negative.fg],
    [pct1(dis.best_method_accuracy_on_disagreements), "best single method\non the flagged ones", SLATE],
  ];
  const cw = (W - 2 * MARGIN - 2 * 0.35) / 3;
  cols.forEach(([v, l, c], i) => {
    const x = MARGIN + i * (cw + 0.35);
    card(s, x, 1.6, cw, 2.45, { name: `stat-${i}` });
    stat(s, v, l, x + 0.35, 1.85, cw - 0.7, c);
  });
  card(s, MARGIN, 4.4, W - 2 * MARGIN, 1.6, { fill: MIST, line: MIST, shadow: false, name: "better-flag" });
  const runs = pair
    ? [
      { text: "A better flag: only compare TF-IDF and the LLM", options: { bold: true, color: NAVY, breakLine: true } },
      { text: `It flags ${pct1(pair.rate)} of headlines instead of ${pct1(dis.rate)}, and when the two agree they're right `
        + `${pct1(pair.accuracy_when_agree)} of the time. Cohen's κ between methods is low (${f2(Math.min(...kappas))} to `
        + `${f2(Math.max(...kappas))}), so they really do make different mistakes.`, options: { color: INK } },
    ]
    : [{ text: `Cohen's κ between methods: ${f2(Math.min(...kappas))} to ${f2(Math.max(...kappas))}`, options: { bold: true, color: NAVY } }];
  text(s, runs, MARGIN + 0.35, 4.4, W - 2 * MARGIN - 0.7, 1.6, { fontSize: 17, valign: "middle" });
}

// 10. Limitations
if (!video) {
  const n = "A few limitations. The data is news sentences about mostly Finnish companies from 2004 to 2009, not "
    + "real headlines. The lexicon really needs direction words. Bag-of-words can't handle things like less than "
    + "expected. And the LLM's key words are just what it says mattered, not what it actually did internally. For next "
    + "steps I'd add direction words to the lexicon, try a fine-tuned model like FinBERT, test on a real headline feed, "
    + "and change the flag to just TF-IDF versus the LLM.";
  const s = contentSlide("Limitations and next steps", "Wrap-up", n);
  const cols = [
    ["Limitations", [
      "News sentences, not live headlines (mostly Finnish companies, 2004–2009)",
      "The lexicon has no direction words like “rose” or “fell”",
      "Bag-of-words can't read “fell less than expected”",
      "LLM key terms are self-reported, not a real explanation",
    ]],
    ["Next steps", [
      "Add direction words to the lexicon",
      "Try a fine-tuned FinBERT model",
      "Test on a real headline feed",
      "Base the flag on TF-IDF vs the LLM only",
    ]],
  ];
  const cw = (W - 2 * MARGIN - 0.4) / 2;
  cols.forEach(([h, items], i) => {
    const x = MARGIN + i * (cw + 0.4);
    card(s, x, 1.55, cw, 4.2, { name: `wrap-${i}` });
    numberCircle(s, i + 1, x + 0.35, 1.85);
    text(s, h, x + 1.0, 1.88, cw - 1.3, 0.45, { fontFace: "Cambria", fontSize: 22, bold: true, color: NAVY });
    s.addText(items.map((t, j) => ({ text: t, options: { bullet: true, breakLine: j < items.length - 1 } })),
      { x: x + 0.35, y: 2.75, w: cw - 0.7, h: 2.8, fontFace: "Calibri", fontSize: 17, color: INK, valign: "top",
        paraSpaceAfter: 12, margin: 0, isTextBox: true });
  });
}

// 11. Close
{
  addSection("Close");
  const s = pres.addSlide({ masterName: "HL_DARK", sectionTitle: "Close" });
  s.addText("Thanks!", { placeholder: "title" });
  const summary = llmOk
    ? `LLM best (${f2(M.llm.test.macro_f1)}), TF-IDF second (${f2(M.tfidf.test.macro_f1)}), and a finance word list alone isn't enough.`
    : `Best macro-F1: ${M[best].name} (${f2(M[best].test.macro_f1)}).`;
  s.addText(summary, { placeholder: "body" });
  text(s, `Code, data and docs: ${REPO_URL.replace("https://", "")}\n`
    + "To run it: pip install -r requirements.txt, then uvicorn headlinelens.api:app", MARGIN, 5.3, 7.8, 0.9,
    { fontSize: 15, color: ICE });
  lensMotif(s);
  const n = "So that's HeadlineLens. "
    + (llmOk ? "The LLM was the most accurate, the trained model was a solid second, and the finance dictionary on its own wasn't enough. "
      : "")
    + "Everything is on GitHub at github dot com slash romanzalov slash cs410-headlinelens, and the link is also in "
    + "my TextData submission. Thanks for watching.";
  s.addNotes(n);
  notes.push(["Thanks", n]);
}

return { pres, notes };
}

const seconds = (t) => Math.max(4, Math.round((t.split(/\s+/).length / WORDS_PER_SECOND + 1.5) * 2) / 2);
const stamp = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

async function main() {
  await buildDeck(false).pres.writeFile({ fileName: OUT_PPTX });

  // The script follows the video version, so its timestamps match the video.
  const { pres: videoDeck, notes } = buildDeck(true);
  let t = 0;
  const timeline = notes.map(([title, body]) => {
    const part = { title, body, start: t, seconds: seconds(body) };
    t += part.seconds;
    return part;
  });
  const words = notes.reduce((a, [, body]) => a + body.split(/\s+/).length, 0);
  const md = [
    "# HeadlineLens tutorial script",
    "",
    "What I say in the tutorial video, with the time each part starts.",
    `It's about ${words} words, roughly ${Math.round(t / 60)} minutes.`,
    "",
    ...timeline.flatMap((p) => [`## ${stamp(p.start)} · ${p.title}`, "", p.body, ""]),
  ].join("\n");
  fs.writeFileSync(OUT_SCRIPT, md, "utf8");
  console.log(`Wrote ${OUT_PPTX}\nWrote ${OUT_SCRIPT}`);

  if (VIDEO_DIR) {
    fs.mkdirSync(VIDEO_DIR, { recursive: true });
    const videoPptx = path.join(VIDEO_DIR, "HeadlineLens_video.pptx");
    await videoDeck.writeFile({ fileName: videoPptx });
    const timings = timeline.map(({ title, start, seconds: secs }) => ({ title, start, seconds: secs }));
    fs.writeFileSync(path.join(VIDEO_DIR, "timings.json"), JSON.stringify(timings, null, 2), "utf8");
    console.log(`Wrote ${videoPptx}\nWrote ${path.join(VIDEO_DIR, "timings.json")}`);
  }
}

main();
