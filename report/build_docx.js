/**
 * 生成 ICML 风格报告（docx）：双栏、10pt Times、US Letter。
 * 运行：node report/build_docx.js
 * 输出：report/CWRU_bearing_report.docx
 */
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun,
  AlignmentType, BorderStyle, WidthType, Footer, PageNumber, SectionType,
  VerticalAlign,
} = require(require("child_process").execSync("npm root -g").toString().trim() + "/docx");

const ROOT = path.resolve(__dirname, "..");
const FIG = path.join(ROOT, "figures");
const OUT = path.join(ROOT, "report", "CWRU_bearing_report.docx");

// ---------- 版面常量 ----------
const COL_W = 4860;              // 双栏每栏 3.375in（DXA）
const BODY = 20;                 // 10pt
const SMALL = 17;                // 8.5pt 图注/表题
const TINY = 16;                 // 8pt 表内文字
const FONT = "Times New Roman";

const IMG_DIMS = {
  "fig1_wave_spectrum_envelope.png": [1480, 1440],
  "fig2_severity_trend.png": [1480, 600],
  "confusion_B2.png": [840, 760],
  "confusion_C_2-3HP_to_0-1HP.png": [840, 760],
  "regress_all.png": [800, 720],
  "tsne.png": [1520, 720],
};

// ---------- 文本助手 ----------
const run = (text, opts = {}) => new TextRun({ text, font: FONT, size: BODY, ...opts });

/** 行内 **粗体** 解析 */
function rich(text, opts = {}) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g).filter((s) => s.length > 0);
  const children = parts.map((seg) =>
    seg.startsWith("**")
      ? run(seg.slice(2, -2), { bold: true, ...(opts.run || {}) })
      : run(seg, opts.run || {})
  );
  return new Paragraph({
    alignment: opts.align || AlignmentType.JUSTIFIED,
    spacing: { line: 236, before: 0, after: 40 },
    indent: opts.noindent ? {} : { firstLine: 240 },
    children,
  });
}

const h1 = (text) =>
  new Paragraph({
    spacing: { before: 220, after: 60 },
    keepNext: true,
    children: [run(text, { bold: true })],
  });

const h2 = (text) =>
  new Paragraph({
    spacing: { before: 140, after: 40 },
    keepNext: true,
    children: [run(text, { bold: true, italics: true })],
  });

const figCaption = (text) =>
  new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { before: 30, after: 160 },
    children: [run(text, { size: SMALL })],
  });

function image(file, widthPx, captionText) {
  const [w, h] = IMG_DIMS[file] || [840, 760];
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 140, after: 0 },
      keepNext: true,
      children: [
        new ImageRun({
          type: "png",
          data: fs.readFileSync(path.join(FIG, file)),
          transformation: { width: widthPx, height: Math.round((widthPx * h) / w) },
          altText: { title: file, description: captionText, name: file },
        }),
      ],
    }),
    figCaption(captionText),
  ];
}

// ---------- 表格（booktabs：仅横线） ----------
const NONE = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const RULE = { style: BorderStyle.SINGLE, size: 6, color: "000000" };
const THIN = { style: BorderStyle.SINGLE, size: 4, color: "000000" };

function cell(text, width, opts = {}) {
  return new TableCell({
    width: { size: width, type: WidthType.DXA },
    borders: opts.borders || { top: NONE, bottom: NONE, left: NONE, right: NONE },
    margins: { top: 26, bottom: 26, left: 50, right: 50 },
    verticalAlign: VerticalAlign.CENTER,
    children: [
      new Paragraph({
        alignment: opts.align || AlignmentType.CENTER,
        spacing: { line: 190, before: 0, after: 0 },
        children: [run(text, { size: TINY, bold: !!opts.bold })],
      }),
    ],
  });
}

function table(captionText, header, rows, widths, aligns) {
  const align = (i) => (aligns && aligns[i]) || (i === 0 ? AlignmentType.LEFT : AlignmentType.CENTER);
  const trs = [
    new TableRow({
      tableHeader: true,
      children: header.map((h, i) =>
        cell(h, widths[i], {
          bold: true,
          align: align(i),
          borders: { top: RULE, bottom: THIN, left: NONE, right: NONE },
        })
      ),
    }),
  ];
  rows.forEach((r, ri) => {
    const last = ri === rows.length - 1;
    trs.push(
      new TableRow({
        children: r.map((c, i) =>
          cell(String(c), widths[i], {
            align: align(i),
            borders: { top: NONE, bottom: last ? RULE : NONE, left: NONE, right: NONE },
          })
        ),
      })
    );
  });
  return [
    new Paragraph({
      spacing: { before: 160, after: 60 },
      keepNext: true,
      children: [run(captionText, { size: SMALL })],
    }),
    new Table({
      width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA },
      columnWidths: widths,
      rows: trs,
    }),
    new Paragraph({ spacing: { before: 0, after: 140 }, children: [run("", { size: 2 })] }),
  ];
}

// ---------- 题名与摘要 ----------
const front = [
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 0, after: 140 },
    children: [
      run("Is 99% Real? Evaluation Protocols for Bearing Fault Diagnosis", {
        size: 30,
        bold: true,
      }),
    ],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 0, after: 40 },
    children: [run("Anonymous Author(s)", { size: 22 })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 0, after: 30 },
    children: [run("Machine Learning Course Project  \u00b7  Student ID [xxxxxx]  \u00b7  [name@university.edu]", { size: 19 })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 0, after: 220 },
    children: [run("Code and data: https://github.com/[your-account]/cwru-bearing", { size: 17 })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 0, after: 60 },
    children: [run("Abstract", { bold: true })],
  }),
  rich(
    "Vibration-based bearing diagnosis is a standard machine-learning exercise, and accuracies reported on the Case Western Reserve University (CWRU) dataset routinely exceed 99%. We ask what such numbers actually measure. On 48 drive-end records (12 health states \u00d7 4 loads, 3,423 non-overlapping windows) and a 52-dimensional feature set whose envelope components are anchored to the theoretical ball-pass frequencies, we compare four protocols that differ only in what is held out: random windows (A), the last 30% of every record (B1), whole records (B2), and an entire load range (C). In-distribution performance saturates \u2014 A and B1 both reach 99.9\u2013100% \u2014 so the optimistic bias usually attributed to random windowing is absent on this feature set. Performance collapses only when a complete record is left out (B2: 75.7\u201377.7%), and the loss is almost entirely an outer-race/ball confusion (outer recall 0.38). Cross-load transfer is asymmetric: 0\u20131 hp \u2192 2\u20133 hp stays at 92.8\u201399.7%, whereas the reverse direction drops a radial-basis SVM to 37.6% even though a random forest still reaches 99.9%. A feature ablation isolates the cause: the 11 scale-free features restore the SVM to 96.7% in the failing direction, while the 41 absolute-amplitude features reproduce the collapse (36.1%). The bottleneck is feature invariance, not model capacity. Envelope peaks fall within 1% of the predicted ball-pass frequencies, so the classifier is using physically meaningful quantities rather than arbitrary directions in feature space."
  ),
  new Paragraph({ spacing: { before: 120, after: 0 }, children: [run("", { size: 2 })] }),
];

// ---------- 正文 ----------
const body = [
  h1("1  Introduction"),
  rich(
    "Rolling-element bearings are among the most failure-prone components of rotating machinery, and vibration monitoring of them is one of the most widely deployed forms of condition monitoring. A single unplanned bearing failure can stop a production line, and the economic case for early detection is old and uncontested. The diagnostic signal is a train of impacts: each time a rolling element passes a defect on a raceway the structure is struck, and the resulting bursts excite high-frequency structural resonances. Because the impact rate is fixed by the bearing geometry and the shaft speed, a defect leaves a signature at a computable frequency \u2014 the ball-pass frequency of the outer race (BPFO), of the inner race (BPFI), of a rolling element (BSF), or the cage frequency (FTF). Envelope analysis, also called resonance demodulation, exploits exactly this: band-pass the resonance region, take the envelope, and look for peaks at the predicted frequencies. The technique is well understood, and the tutorial of Randall and Antoni [1] remains the standard reference."
  ),
  rich(
    "Machine learning promised to remove the expert from that loop, and the CWRU dataset [3] became its default benchmark. Test accuracies of 99% and above are common, including from deep networks trained on raw vibration [4, 7]. The awkward fact is that these numbers are rarely accompanied by a description of what was held out. When windows are drawn at random from a set of recordings, near-identical neighbours end up on both sides of the split, and a model can score highly without learning anything that transfers. Smith and Randall [2] made this point for CWRU specifically, and the leakage literature [8, 9] has formalised the general problem, yet papers reporting a single random split continue to appear."
  ),
  rich(
    "This paper is an attempt to be boring about that. Rather than proposing a new architecture we fix a small, physically interpretable feature set and vary only the evaluation protocol, so that any difference in performance is attributable to the split rather than to the model. Four protocols are compared that hold out progressively more: random windows (A), the tail of each record (B1), entire records (B2), and an entire load range (C). The design makes the usual claim falsifiable: if random windowing is what inflates accuracy, then removing the overlap should cost something. On this feature set it does not, and that negative result is, in our view, the more useful finding. Our contributions are: **(i)** a reproducible baseline of 52 hand-crafted features, of which the envelope block is derived from the bearing geometry, reaching 99.9\u2013100% in-distribution without any deep network; **(ii)** a four-protocol comparison that separates within-record from between-record generalisation and shows where the drop actually occurs; **(iii)** a cross-load study plus a feature ablation that isolates scale invariance as the mechanism behind the asymmetric failure of a kernel SVM; and **(iv)** auxiliary regression and clustering analyses describing how defect size and health state are organised in the same feature space. The 141 MB of raw records are vendored in the public repository, so every number below can be reproduced without a download step."
  ),

  h1("2  Related Work"),
  rich(
    "Envelope analysis is the classical answer to bearing diagnosis and remains the reference against which learned detectors are judged [1]. Randall and Antoni give both the kinematics \u2014 the four characteristic frequencies as functions of pitch diameter, ball diameter, contact angle and shaft speed \u2014 and the practical recipe: select a demodulation band around a structural resonance, compute the envelope, interpret its harmonics. The method needs no training data; its weakness is that band selection and peak interpretation require expertise and degrade at low signal-to-noise ratios."
  ),
  rich(
    "The CWRU dataset [3] is the most used public benchmark in the field: drive-end and fan-end accelerometer records for artificially seeded inner-race, outer-race and ball faults at several defect diameters and four load levels. Smith and Randall [2] audited it and showed that naive benchmarks overstate achievable accuracy, that some records are harder than their labels suggest, and that evaluation details matter as much as the classifier. Later benchmark studies of deep models reached similar conclusions: performance is sensitive to the split, and many published gains do not survive a change of operating condition [7]."
  ),
  rich(
    "Deep learning entered the area with convolutional networks applied to raw or lightly processed vibration [4, 5], and later with transfer-learning and domain-adaptation variants aimed explicitly at cross-condition generalisation; recent reviews survey the field [6]. That literature is largely motivated by the same observation we make here \u2014 that a model trained at one load does not automatically work at another \u2014 and its standard remedy is a representation invariant to the nuisance variable. Our ablation can be read as a non-parametric version of the same idea: we ask whether simply removing scale-dependent features from a fixed 52-dimensional vector recovers much of what a domain-adaptation layer is designed to provide."
  ),
  rich(
    "Finally, our protocol design follows the data-mining literature on leakage and on non-independent cross-validation [8, 9]. When observations are grouped \u2014 here windows nested in records nested in loads \u2014 random k-fold splits estimate the wrong quantity: they measure interpolation within seen groups, whereas deployment requires extrapolation to unseen ones. Grouped splitting is the standard fix, and the four protocols below are an ordered family of increasingly aggressive group definitions rather than four unrelated experiments."
  ),

  h1("3  Data and Preprocessing"),
  h2("3.1  Dataset and record selection"),
  rich(
    "We use the 12 kHz drive-end recordings of the CWRU Bearing Data Center. The rig is a 2 hp motor driving a shaft through a torque transducer and a dynamometer; the drive-end bearing is a 6205-2RS JEM SKF deep-groove ball bearing with nine balls, a pitch diameter of 1.537 in and a ball diameter of 0.3126 in. Single-point faults were introduced by electro-discharge machining at diameters of 0.007, 0.014, 0.021 and 0.028 in, separately on the inner race, the outer race and a rolling element; a healthy baseline is also provided. Each condition was recorded at four load levels (0\u20133 hp), with nominal shaft speeds of 1797, 1772, 1750 and 1730 rpm."
  ),
  rich(
    "Three selection decisions follow from the design of the dataset. First, only the 12 kHz drive-end channel is kept: the 48 kHz files sample a wider band but cover fewer conditions, and mixing sampling rates would confound the demodulation band. Second, for outer-race faults only the 6 o'clock (centred) defect position is used. The dataset also provides 3 and 12 o'clock positions for some diameters; including them would add an undocumented second source of variance to a single label, and the file numbering does not always make the position explicit. Third, the 0.028 in outer-race condition is not available in the 12 kHz set \u2014 the official table marks it as data not provided, and files 3009\u20133012 return HTTP 404 \u2014 so the design is unbalanced by construction: 12 health states \u00d7 4 loads = 48 records, not the 52 that a naive enumeration of the fault matrix suggests. Table 1 lists the composition; the 48 records total 141.2 MB."
  ),
  ...table(
    "Table 1: Composition of the 48 records. Each cell lists the CWRU file identifiers; window counts are for 2048-sample non-overlapping windows.",
    ["Condition", "Severity (in)", "Files", "Windows"],
    [
      ["Normal", "\u2014", "97/98/99/100", "828"],
      ["Inner race", "0.007", "105/106/107/108", "237"],
      ["Inner race", "0.014", "169/170/171/172", "236"],
      ["Inner race", "0.021", "209/210/211/212", "236"],
      ["Inner race", "0.028", "3001/3002/3003/3004", "235"],
      ["Outer race", "0.007", "130/131/132/133", "236"],
      ["Outer race", "0.014", "197/198/199/200", "236"],
      ["Outer race", "0.021", "234/235/236/237", "236"],
      ["Ball", "0.007", "118/119/120/121", "236"],
      ["Ball", "0.014", "185/186/187/188", "236"],
      ["Ball", "0.021", "222/223/224/225", "236"],
      ["Ball", "0.028", "3005/3006/3007/3008", "235"],
      ["Total", "\u2014", "48 records", "3,423"],
    ],
    [1330, 900, 1690, 940]
  ),
  h2("3.2  Windowing and label statistics"),
  rich(
    "Each record is cut into 2048-sample windows (170.7 ms at 12 kHz) with a hop equal to the window length. The non-overlapping hop is deliberate. Overlapping windows of a stationary signal are near-duplicates, and a random split of near-duplicates is an interpolation test: the model sees its test window's own neighbourhood during training. Since our central question concerns what a split actually measures, we remove the temptation at the source instead of relying on grouping to absorb it. Records differ in length \u2014 from 120,801 samples for the fault records to 485,643 for normal record 99 \u2014 which yields the 3,423 windows of Table 1; because the normal baseline contributes 828 windows against roughly 236 per fault state, the class distribution is imbalanced and we report macro-averaged F1 alongside accuracy throughout. On this data the two agree to within 0.006, so imbalance is not the source of any conclusion, but reporting both keeps the comparison honest."
  ),
  rich(
    "The second property of the labels is more consequential: vibration amplitude does not track defect severity. Mean RMS over windows is 0.603 g for the 0.007 in outer-race condition but 0.096 g for the 0.014 in one, and 0.120 g for the 0.021 in ball condition against 2.095 g for 0.028 in. Each condition was acquired on a different day, with its own sensor mounting and its own level of background noise, and that acquisition-level variation dominates label-level variation. This is a property of the dataset rather than a defect of our pipeline, and it is the reason why the regression of Section 5.5 is harder than the classification and why clustering (Section 5.6) recovers amplitude structure before it recovers fault type."
  ),
  ...image(
    "fig1_wave_spectrum_envelope.png",
    310,
    "Figure 1: Representative 0 hp records. Left: time waveform; middle: amplitude spectrum with the 2\u20135.5 kHz demodulation band shaded; right: envelope spectrum. The inner-race record peaks at 162 Hz (BPFI = 162.19 Hz) and 324 Hz, the outer-race record at 107 Hz (BPFO = 107.36 Hz) and 215 Hz, the ball record at 70 Hz and 141 Hz (BSF = 70.58 Hz, 2BSF = 141.17 Hz); the normal record shows only the ~30 Hz shaft frequency. Dashed lines mark the first three predicted harmonics."
  ),

  h1("4  Method"),
  h2("4.1  Characteristic fault frequencies"),
  rich("For a bearing with N balls, pitch diameter D, ball diameter d and contact angle \u03b1, running at shaft frequency f, the four characteristic frequencies are"),
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 60, after: 0 },
    children: [run("BPFO = (N/2) f (1 \u2212 (d/D) cos \u03b1)", { italics: true, size: 19 })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 0, after: 0 },
    children: [run("BPFI = (N/2) f (1 + (d/D) cos \u03b1)", { italics: true, size: 19 })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 0, after: 0 },
    children: [run("FTF = (f/2) (1 \u2212 (d/D) cos \u03b1)", { italics: true, size: 19 })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 0, after: 60 },
    children: [run("BSF = (D/2d) f (1 \u2212 (d/D)\u00b2 cos\u00b2 \u03b1)", { italics: true, size: 19 })],
  }),
  rich(
    "With N = 9, d = 0.3126 in, D = 1.537 in and \u03b1 = 0\u00b0 this gives BPFO = 3.585 f, BPFI = 5.415 f, FTF = 0.398 f and BSF = 2.357 f. A defect on a rolling element strikes both races once per revolution of the element, so its observable signature is at twice BSF; we therefore score BSF and 2BSF as separate features. Table 2 evaluates the expressions at the four measured shaft speeds."
  ),
  ...table(
    "Table 2: Characteristic frequencies (Hz) at the four load levels, for the geometry of the 6205-2RS JEM SKF bearing. Shaft speeds are 1797, 1772, 1750 and 1730 rpm for 0\u20133 hp respectively.",
    ["Load (hp)", "f (Hz)", "BPFO", "BPFI", "FTF", "BSF", "2BSF"],
    [
      ["0", "29.95", "107.36", "162.19", "11.93", "70.58", "141.17"],
      ["1", "29.53", "105.87", "159.93", "11.76", "69.60", "139.20"],
      ["2", "29.17", "104.56", "157.94", "11.62", "68.74", "137.48"],
      ["3", "28.83", "103.36", "156.14", "11.48", "67.95", "135.90"],
    ],
    [900, 600, 700, 700, 620, 660, 680]
  ),
  h2("4.2  Feature construction"),
  rich(
    "The feature vector has 52 dimensions in three blocks. The ten time-domain features are mean, standard deviation, RMS, peak, skewness, kurtosis, crest factor, shape factor, impulse factor and clearance factor. The ten spectral features are spectral centroid, spectral spread, the energy in six fixed bands (0\u20130.5, 0.5\u20131, 1\u20132, 2\u20133, 3\u20134 and 4\u20136 kHz), spectral entropy and the dominant frequency."
  ),
  rich(
    "The remaining 32 are envelope-domain features built around the fault frequencies. Each window is band-pass filtered in 2\u20135.5 kHz with a fourth-order Butterworth filter applied forward and backward, the analytic signal is formed by the Hilbert transform, and the magnitude of its spectrum is taken as the envelope. For each of the five frequencies {BPFO, BPFI, BSF, 2BSF, FTF} and each of the first three harmonics we record the peak envelope amplitude within \u00b12% of the predicted frequency, and the ratio of that peak to the median envelope amplitude in a \u00b1400 Hz neighbourhood. That is 5 \u00d7 3 \u00d7 2 = 30 features, to which we add the BPFO/BPFI amplitude ratio and the spectral kurtosis of the demodulation band, for a total of 32. The neighbourhood-relative amplitude matters: it makes each harmonic feature a signal-to-noise ratio rather than a raw level, which suppresses part of the record-level gain variation described in Section 3.2."
  ),
  h2("4.3  Evaluation protocols"),
  rich("Four protocols are compared. They share features, models and hyper-parameters, and differ only in which windows are held out."),
  rich(
    "**A (random windows).** Windows are split 70/30 at random, ignoring which record they came from. This is the most common protocol in the literature and the one that produces the highest numbers."
  ),
  rich(
    "**B1 (within-record time block).** Within each record the first 70% of windows, in acquisition order, are used for training and the last 30% for testing. Test windows are unseen instants but belong to the same operating condition and mounting. B1 is the control that makes the leakage story falsifiable: if random windowing inflates accuracy, A should beat B1."
  ),
  rich(
    "**B2 (held-out records).** Records are split 70/30 with GroupShuffleSplit keyed on the file identifier, so no test window shares a record with a training window. Because every (health state, load) pair corresponds to exactly one record, holding out a record is equivalent to holding out an operating condition; B2 therefore measures generalisation to an unseen acquisition, the quantity a maintenance engineer would care about."
  ),
  rich(
    "**C (cross-load).** Records at 0 and 1 hp train the model and 2\u20133 hp test it, then the reverse. This is the strictest setting: the test load is never seen and the shaft speed differs slightly (1797/1772 rpm against 1750/1730 rpm), which shifts every fault frequency and changes the overall amplitude."
  ),
  h2("4.4  Models and hyper-parameters"),
  rich(
    "Classification uses three standard models chosen to span the bias\u2013variance range: an L2-regularised SVM with an RBF kernel (C = 10, \u03b3 = 1/(n\u00b7var)), a random forest with 300 trees and a minimum leaf size of 2, and gradient boosting with 200 rounds at learning rate 0.1 and depth 3. All features are standardised with statistics estimated on the training set only. Defect-size regression uses ridge regression, an RBF SVR (\u03b5 = 0.002, C = 1), a random forest and a gradient-boosted regressor with the settings above. Clustering standardises the features, reduces them by PCA to the number of components explaining 95% of the variance (18 here) and fits k-means and a Gaussian mixture with k = 4; we also sweep k from 2 to 8 to check whether four is the natural number of clusters. Everything is implemented with scikit-learn [10] on NumPy [11], SciPy [12] and pandas [13], and the full pipeline runs in a few minutes on a laptop CPU."
  ),

  h1("5  Results"),
  h2("5.1  What is actually held out"),
  rich("Table 3 gives accuracy and macro F1 for the three models under the four protocols. Accuracy spans 100% to 37.6% within a single feature set, and every difference is attributable to the split."),
  ...table(
    "Table 3: Accuracy / macro F1 by protocol and model. Protocol C is reported in both transfer directions.",
    ["Protocol", "SVM-RBF", "Random forest", "Gradient boosting"],
    [
      ["A  random windows", "0.999 / 0.999", "1.000 / 1.000", "0.999 / 0.999"],
      ["B1  within-record block", "1.000 / 1.000", "1.000 / 1.000", "0.999 / 0.999"],
      ["B2  held-out records", "0.757 / 0.756", "0.777 / 0.774", "0.775 / 0.772"],
      ["C  0\u20131 \u2192 2\u20133 hp", "0.993 / 0.992", "0.997 / 0.996", "0.928 / 0.914"],
      ["C  2\u20133 \u2192 0\u20131 hp", "0.376 / 0.284", "0.999 / 0.999", "0.964 / 0.966"],
    ],
    [1860, 1000, 1000, 1000]
  ),
  rich(
    "The first result is a negative one and we state it plainly: **A and B1 are indistinguishable.** If random windowing produced the usual optimistic bias, the random split would have to beat the within-record time block, which holds out unseen instants of the same record. It does not. On this feature set a model trained on some windows of a record predicts other windows of the same record almost perfectly, whether or not those windows were adjacent. The 99% figures that dominate the literature are therefore not, in this case, an artefact of window overlap; they are an accurate measurement of a quantity nobody wants \u2014 accuracy within a recording."
  ),
  rich(
    "The second result is where the drop happens. Holding out whole records costs 22 points for the SVM and 22 for the forest, and the two are indistinguishable (0.757 against 0.777). Since each (state, load) pair has exactly one record, B2 is not a weak version of C: it is the same kind of extrapolation, defined at the granularity of one record rather than a whole load range. This identity is a property of CWRU and worth emphasising, because it means many published single-split results measure cross-condition transfer without saying so."
  ),
  h2("5.2  Error structure when a record is missing"),
  rich(
    "Figure 2 shows the confusion matrix of the SVM under B2. Normal, inner-race and ball windows are recovered with recall 1.00, 0.99 and 1.00; the outer-race class is the exception, with recall 0.38, of which 0.62 is predicted as ball. This single confusion accounts for 76% of all misclassified windows."
  ),
  ...image(
    "confusion_B2.png",
    250,
    "Figure 2: Confusion matrix of the SVM under protocol B2 (held-out records), row-normalised. Only the outer-race class degrades, and it degrades into the ball class."
  ),
  rich(
    "The confusion is not arbitrary. Both outer-race and ball defects produce a train of impacts that excites the same structural resonance, and their envelope spectra differ mainly in the relative heights of the harmonics rather than in the position of a dominant peak; a ball defect also strikes both races and therefore appears at 2BSF, which sits close to a sub-harmonic of the outer-race pattern at some speeds. Without a window from the same record, the subtler evidence \u2014 the harmonic ratio, which the record's overall amplitude also modulates \u2014 is exactly what is lost. The result is consistent with the benchmark audit of Smith and Randall [2], who report that outer-race records are the least homogeneous part of the dataset."
  ),
  h2("5.3  Cross-load transfer and the scale-invariance hypothesis"),
  rich(
    "Protocol C is asymmetric in a way Table 3 makes visible. Training on 0\u20131 hp and testing on 2\u20133 hp is easy: all three models stay above 92.8% and the forest reaches 99.7%. The reverse direction is not: the SVM drops to 37.6% accuracy (macro F1 0.284) while the forest remains at 99.9%. Figure 3 shows what the SVM is doing \u2014 it predicts the ball class for 98% of inner-race windows, 94% of outer-race windows, 100% of ball windows and 67% of normal windows. It has not learned a degraded decision boundary; it has collapsed onto a single class."
  ),
  ...image(
    "confusion_C_2-3HP_to_0-1HP.png",
    250,
    "Figure 3: Confusion matrix of the SVM under protocol C, 2\u20133 hp \u2192 0\u20131 hp. The model collapses onto the ball class, which has the widest amplitude range in the training set."
  ),
  rich(
    "Two hypotheses could explain a collapse of that kind: the model lacks capacity for a shifted distribution, or the features are not invariant to the shift. Table 4 separates them. We partition the 52 features into the 11 that are scale-free (skewness, kurtosis, crest, shape, impulse and clearance factors, spectral centroid and spread, spectral entropy, the BPFO/BPFI ratio and the band kurtosis) and the 41 that carry absolute amplitude (mean, standard deviation, RMS, peak, the six band energies, the dominant frequency, and the 30 envelope amplitude and SNR features)."
  ),
  ...table(
    "Table 4: Feature ablation. Accuracy of the two classifiers under B2 and under both directions of protocol C, for the full set (52 features), the scale-free subset (11) and the absolute-amplitude subset (41).",
    ["Feature set", "#", "SVM B2", "SVM C\u2192", "SVM C\u2190", "RF B2", "RF C\u2192", "RF C\u2190"],
    [
      ["All", "52", "0.757", "0.993", "0.376", "0.777", "0.997", "0.999"],
      ["Scale-free only", "11", "0.708", "0.911", "0.967", "0.695", "0.903", "0.959"],
      ["Absolute amplitude only", "41", "0.745", "0.980", "0.361", "0.777", "0.996", "0.997"],
    ],
    [1260, 260, 560, 560, 560, 560, 560, 540]
  ),
  rich(
    "The ablation is decisive. Dropping the absolute-amplitude features and keeping only the 11 scale-free ones restores the SVM from 37.6% to 96.7% in the failing direction, at a cost of about eight points in the easy direction and five points under B2. Keeping only the absolute features reproduces the collapse (36.1%). The forest, which is invariant to any monotone rescaling of a single feature because it compares order statistics, never collapses in either direction, with or without the ablation. The bottleneck is therefore not model capacity but the interaction between absolute amplitude and standardisation: scaling parameters are estimated on the training load, so when the test load is higher every absolute feature is shifted by a common factor, and a kernel whose bandwidth was tuned on training distances places each test point far from its own class while the widest training cluster absorbs it."
  ),
  rich(
    "There is a real trade here and we do not want to oversell the scale-free set. It is better in the hard direction (96.7% against 37.6%) and worse in both easy settings (91.1% against 99.3% under C forward, 70.8% against 75.7% under B2). The tree ensembles do not need the trade because they sidestep the issue. The practical reading is that a kernel model deployed across loads must use scale-free features or per-record normalisation, whereas a tree model can be left alone; the theoretical reading is that the usual cross-condition deficit is partly a preprocessing artefact rather than a representational limit."
  ),
  h2("5.4  Physical validation in the envelope spectrum"),
  rich(
    "If the classifier is to be trusted, its inputs should be recognisably physical. The right-hand column of Figure 1 shows the envelope spectra of four representative records at 0 hp. The inner-race record has its largest envelope peak at 162 Hz and a second at 324 Hz against a predicted BPFI of 162.19 Hz; the outer-race record peaks at 107 Hz and 215 Hz against a predicted BPFO of 107.36 Hz; the ball record peaks at 70 Hz and 141 Hz against BSF = 70.58 Hz and 2BSF = 141.17 Hz; the normal record shows only the shaft frequency near 30 Hz and no harmonic structure. Table 5 collects the comparison. Every observed peak falls within 1% of its prediction, well inside the \u00b12% tolerance used by the feature extractor and far tighter than the resolution of a 2048-point window (5.9 Hz)."
  ),
  ...table(
    "Table 5: Observed envelope peaks against the frequencies predicted from the bearing geometry at 0 hp.",
    ["Condition", "Predicted (Hz)", "Observed (Hz)", "Error"],
    [
      ["Inner race, 0.007 in", "BPFI 162.19 / 324.38", "162 / 324", "0.1% / 0.1%"],
      ["Outer race, 0.007 in", "BPFO 107.36 / 214.72", "107 / 215", "0.3% / 0.1%"],
      ["Ball, 0.007 in", "BSF 70.58 / 141.17", "70 / 141", "0.8% / 0.1%"],
      ["Normal", "shaft 29.95", "~30", "\u2014"],
    ],
    [1500, 1460, 900, 1000]
  ),
  rich(
    "This is the strongest evidence that the high in-distribution accuracies are not spurious: the discriminating quantity is a set of frequency-domain ratios whose positions are fixed by geometry, not an arbitrary direction in a 52-dimensional space. It also explains the failure mode of Section 5.3 more concretely \u2014 what shifts across loads is not the position of these peaks but the absolute amplitude of the resonance band carrying them, and the amplitude-to-noise ratio of each harmonic."
  ),
  h2("5.5  Regression of defect size"),
  rich("Classifying the fault type discards the fact that the labels are ordered. Table 6 regresses the defect diameter (0, 0.007, 0.014, 0.021, 0.028 in) on the same features, with splits grouped by record."),
  ...table(
    "Table 6: Defect-size regression, grouped by record. MAE and RMSE in inches; R\u00b2 on held-out records.",
    ["Subset", "Model", "MAE (in)", "RMSE (in)", "R\u00b2"],
    [
      ["All records", "Ridge", "0.00507", "0.00691", "0.407"],
      ["All records", "SVR-RBF", "0.00385", "0.00474", "0.721"],
      ["All records", "Random forest", "0.00266", "0.00418", "0.783"],
      ["All records", "Gradient boosting", "0.00268", "0.00367", "0.832"],
      ["Faults only", "Ridge", "0.00390", "0.00518", "0.561"],
      ["Faults only", "SVR-RBF", "0.00288", "0.00352", "0.797"],
      ["Faults only", "Random forest", "0.00257", "0.00546", "0.512"],
      ["Faults only", "Gradient boosting", "0.00249", "0.00398", "0.742"],
    ],
    [1500, 1360, 700, 700, 600]
  ),
  rich(
    "The best model reaches R\u00b2 = 0.832 and a mean absolute error of 0.0027 in on held-out records, roughly 0.4 of the 0.007 in spacing between consecutive defect sizes. That is useful but not diagnostic quality: the model can rank severity, but a 0.0027 in error means neighbouring sizes overlap substantially, and the confusion is visible in Figure 4, where the 0.007 and 0.014 in points form one cloud and the 0.028 in points another. The non-monotonic amplitude behaviour of Section 3.2 is the direct cause: a 0.014 in outer-race record is quieter than a 0.007 in one, so no amplitude-derived feature can be monotone in size across the whole dataset. Restricting training to fault records improves the SVR slightly but matters little for the trees, which suggests that the trees were partly using the healthy class as an anchor."
  ),
  ...image(
    "regress_all.png",
    235,
    "Figure 4: Predicted against true defect diameter for the best regressor on held-out records. The 0.007 and 0.014 in classes overlap; 0.028 in is separated by its much larger amplitude."
  ),
  h2("5.6  Unsupervised structure"),
  rich(
    "Clustering asks a different question: without labels, how many kinds of thing are in the data? After standardisation and PCA to 18 components (95.4% of variance), k-means with k = 4 gives a silhouette of 0.328, an adjusted Rand index of 0.412 and a normalised mutual information of 0.546 against the four health states; a Gaussian mixture is essentially identical (Table 7). Sweeping k from 2 to 8 shows that four is not the silhouette optimum \u2014 the score rises monotonically from 0.379 at k = 2 to 0.459 at k = 8 \u2014 so the natural number of clusters in this feature space is larger than the number of health states."
  ),
  ...table(
    "Table 7: Clustering quality with k = 4 against the ground-truth health states.",
    ["Model", "Silhouette", "ARI", "NMI"],
    [
      ["K-means (k = 4)", "0.328", "0.412", "0.546"],
      ["Gaussian mixture (k = 4)", "0.322", "0.404", "0.535"],
    ],
    [1980, 960, 960, 960]
  ),
  rich(
    "Figure 5 shows why. In the t-SNE embedding the points form tight islands that correspond to records rather than fault types: the 828 normal windows occupy a single compact cluster that no other point approaches, while the three fault types are interleaved across many islands, each of which is a (type, size, load) combination. The strongest direction of variation in the feature space is therefore acquisition-level amplitude and load, and fault type is a second-order structure that appears only after that direction is removed. This is the same phenomenon that produced the cross-load collapse, seen from the unsupervised side, and it is a useful sanity check on the claim that amplitude dominates."
  ),
  ...image(
    "tsne.png",
    310,
    "Figure 5: t-SNE embedding coloured by true health state (left) and by k-means cluster with k = 4 (right). Points organise into per-record islands; only the normal class forms a single well-separated cluster."
  ),

  h2("5.7  Reconciling the four protocols"),
  rich(
    "Read together, the four protocols give a coherent picture rather than four unrelated numbers. A establishes that the classes are separable when the training data contain the record being tested; B1 confirms that this separability is a property of the record, not of the particular windows, since postponing the test windows in time changes nothing; B2 shows that removing the record removes the separability, and locates the loss in one class pair; C shows that the same loss becomes catastrophic when the held-out records also come from an unseen load, and the ablation explains why. The ordering matters: if we had run C alone we would have concluded that the features are inadequate, and if we had run A alone we would have concluded that the problem is solved. Only the pair distinguishes a representational limitation from a preprocessing one."
  ),
  rich(
    "It is worth stating what none of the four protocols tests. None of them measures generalisation to a second acquisition of the same condition, which is the case a deployed monitor actually faces; the dataset does not contain such a pair. None separates the effect of load from the effect of the accompanying change in shaft speed, since the two vary together in every record. And none of them examines whether a model trained on this rig transfers to another rig, a separate bearing, or a different sensor position \u2014 the questions that domain-adaptation work is designed for. We flag these gaps because the numbers in Table 3 are sometimes quoted as if they settled them."
  ),

  h1("6  Discussion"),
  rich(
    "The four protocols were designed to separate two explanations for the well-known gap between reported and deployed accuracy: leakage from overlapping windows, and shift between operating conditions. The experiment returns a clear verdict for this feature set. Leakage from overlap contributes nothing measurable \u2014 A and B1 agree to three decimal places \u2014 while removing a record costs 22 points and removing a load range costs up to 62. The gap that matters is not the one between random and blocked splits but the one between records."
  ),
  rich(
    "Why is within-record prediction so easy? Because a record is a single stationary acquisition: load, speed, mounting and background noise are constant, so the envelope harmonic ratios are nearly constant too, and successive windows differ only by the realisation of the noise. Predicting one window from another is close to predicting a sample from its own mean. Between records that mean can move by an order of magnitude \u2014 the RMS range within the outer-race class alone is 0.096 g to 0.603 g \u2014 and a model that has seen only one mean per class must extrapolate. Industrial practice makes this worse, not better: a machine's load profile and sensor installation change over the months that separate a training campaign from a deployment."
  ),
  rich(
    "The asymmetry between the two transfer directions is the most interesting single result. It is not that 2\u20133 hp \u2192 0\u20131 hp is intrinsically harder than the reverse; it is that training amplitudes at high load span a wider range, so low-load test points fall inside the convex hull of the high-load training data and are absorbed by whichever class has the widest spread \u2014 the ball class, whose 0.028 in record has an RMS of 2.095 g. Training on the narrow low-load range and testing on the wide high-load range leaves the test points outside the hull in every direction, and the model's errors are then spread over classes rather than concentrated in one, which is why accuracy drops less although the F1 drop is comparable. This reading also explains why the forest is immune: it partitions each feature axis at thresholds, so a monotone rescaling of a feature merely moves the test point along an axis without changing which side of the thresholds it lands on."
  ),
  rich(
    "For practice we would draw three conclusions. A reported accuracy on CWRU is interpretable only with its split; a paper reporting 99% should say whether any record was held out. When records are held out, the honest number for a classical feature baseline on this dataset is in the mid-70s, and the residual error is concentrated in the outer-race/ball distinction rather than spread evenly. And for kernel models, feature invariance matters more than model choice \u2014 an 11-dimensional scale-free subset recovers 60 points in the failing direction, more than any hyper-parameter change we tried."
  ),
  rich(
    "Seen against the domain-adaptation literature [6], our result is both encouraging and deflating. It is encouraging because a ten-line change to the feature set recovers most of the gap that state-of-the-art methods attack with adversarial objectives, which suggests that part of the reported benefit of those methods may be available for free. It is deflating because the features that make the recovery possible are not learned: the scale-free subset works because the physics of the problem says that amplitude is a nuisance variable for fault type, and a practitioner who did not know that would not have removed it. A learned representation that discovers the same invariance is doing something genuinely harder, and the comparison in Table 4 should be read as an argument for building such invariances in, not as an argument that learning them is unnecessary."
  ),
  rich(
    "The study has clear limits. Each (state, load) pair is a single record, so B2 and C cannot be separated as cleanly as we would like: there is no way to test generalisation to a second record of the same condition, which is the setting an industrial deployment actually faces. All faults are single-point and artificially seeded, the speed is essentially constant within a record, and only one accelerometer channel is used. The feature set is deliberately shallow, and we make no claim that a deep model would not do better under B2 \u2014 only that our ablation identifies which properties of the input would let it."
  ),
  h1("7  Conclusion"),
  rich(
    "We asked two questions. Can a small, physically motivated feature set separate bearing health states? Yes: 99.9\u2013100% within a record, 75.7\u201377.7% when whole records are held out, and 96.7% across an unseen load range once scale-dependent features are removed. Are the 99% accuracies reported in the literature real? They are real measurements of within-record interpolation; the number that requires extrapolation is 20 to 60 points lower. The useful lesson is not that the dataset is easy but that the protocol decides the answer, and that a five-line ablation can tell you which property of your features is doing the work."
  ),
  rich(
    "Future work follows directly: order tracking, so that the envelope is analysed in orders of shaft speed rather than in hertz and becomes invariant to speed; per-record normalisation, which we expect to close part of the B2 gap without an ablation; unsupervised domain adaptation between load ranges, for which the 0\u20131 \u2192 2\u20133 direction is a clean test bed; and validation on production data with multiple records per condition, the experiment this dataset cannot support."
  ),

  h1("References"),
];

const refs = [
  "[1] Randall, R. B. and Antoni, J. Rolling element bearing diagnostics \u2014 a tutorial. Mechanical Systems and Signal Processing, 25(2):485\u2013520, 2011.",
  "[2] Smith, W. A. and Randall, R. B. Rolling element bearing diagnostics using the Case Western Reserve University data: a benchmark study. Mechanical Systems and Signal Processing, 64\u201365:100\u2013131, 2015.",
  "[3] Case Western Reserve University Bearing Data Center. 12k drive end bearing fault data. https://engineering.case.edu/bearingdatacenter (accessed November 2025).",
  "[4] Zhang, W., Peng, G., Li, C., Chen, Y. and Zhang, Z. A new deep learning model for fault diagnosis with good anti-noise and domain adaptation ability on raw vibration signals. Sensors, 17(2):425, 2017.",
  "[5] Janssens, O., Slavkovikj, V., Vervisch, B., Stockman, K., Loccufier, M., Verstockt, S., Van de Walle, R. and Van Hoecke, S. Convolutional neural network based fault detection for rotating machinery. Journal of Sound and Vibration, 377:331\u2013345, 2016.",
  "[6] Lei, Y., Yang, B., Jiang, X., Jia, F., Li, N. and Niu, A. Applications of machine learning to machine fault diagnosis: a review and roadmap. Mechanical Systems and Signal Processing, 138:106587, 2020.",
  "[7] Zhao, Z., Li, T., Wu, J., Sun, C., Wang, S., Yan, R., Chen, X. and Li, W. Deep learning algorithms for rotating machinery intelligent diagnosis: an open source benchmark study. ISA Transactions, 107:224\u2013255, 2020.",
  "[8] Kaufman, S., Rosset, S. and Perlich, C. Leakage in data mining: formulation, detection, and avoidance. ACM Transactions on Knowledge Discovery from Data, 6(4):1\u201321, 2012.",
  "[9] Roberts, D. R., Bahn, V., Ciuti, S., Boyce, M. S., Elith, J., Guillera-Arroita, G., Hauenstein, S., Lahoz-Monfort, J. J., Schr\u00f6der, B., Thuiller, W., Warton, D. I., Wintle, B. A., Hartig, F. and Dormann, C. F. Cross-validation strategies for data with temporal, spatial, hierarchical, or phylogenetic structure. Ecography, 40(8):913\u2013929, 2017.",
  "[10] Pedregosa, F., Varoquaux, G., Gramfort, A., et al. Scikit-learn: machine learning in Python. Journal of Machine Learning Research, 12:2825\u20132830, 2011.",
  "[11] Harris, C. R., Millman, K. J., van der Walt, S. J., et al. Array programming with NumPy. Nature, 585:357\u2013362, 2020.",
  "[12] Virtanen, P., Gommers, R., Oliphant, T. E., et al. SciPy 1.0: fundamental algorithms for scientific computing in Python. Nature Methods, 17:261\u2013272, 2020.",
  "[13] McKinney, W. Data structures for statistical computing in Python. In Proceedings of the 9th Python in Science Conference, pp. 56\u201361, 2010.",
  "[14] Project repository, with the feature table, all scripts and the 48 raw records: https://github.com/[your-account]/cwru-bearing",
];

const refBlocks = refs.map(
  (t) =>
    new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      spacing: { line: 210, before: 0, after: 40 },
      indent: { left: 300, hanging: 300 },
      children: [run(t, { size: 17 })],
    })
);

// ---------- 附录 ----------
const appendix = [
  h1("Appendix A  Feature inventory"),
  rich(
    "All 52 features are computed per 2048-sample window. Features marked \u201cscale-free\u201d are invariant to a positive rescaling of the signal; the remaining ones carry absolute amplitude and are the ones removed in the ablation of Table 4."
  ),
  ...table(
    "Table A1: The 52 features, grouped by block. Every envelope feature is also computed as a ratio to the median amplitude in a \u00b1400 Hz neighbourhood, which makes it a local signal-to-noise ratio.",
    ["Block", "Names", "Meaning"],
    [
      ["Time (10)", "t_mean \u2026 t_clearance", "mean, standard deviation, RMS, peak, and the skewness, kurtosis, crest, shape, impulse and clearance factors"],
      ["Spectral (10)", "s_centroid, s_spread, s_entropy, s_dom_freq", "spectral centroid and spread, spectral entropy, dominant frequency"],
      ["Spectral (10)", "s_band_0_500 \u2026 s_band_4000_6000", "energy in six fixed bands of 0.5 kHz width from 0 to 6 kHz"],
      ["Envelope (32)", "e_BPFO_h1 \u2026 e_BPFO_h3", "envelope peak and local SNR at the first three BPFO harmonics"],
      ["Envelope (32)", "e_BPFI_h1 \u2026 e_BPFI_h3", "the same at the first three BPFI harmonics"],
      ["Envelope (32)", "e_BSF_h1 \u2026 e_BSF_h3", "the same at the first three BSF harmonics"],
      ["Envelope (32)", "e_BSF2_h1 \u2026 e_BSF2_h3", "the same at the first three 2BSF harmonics"],
      ["Envelope (32)", "e_FTF_h1 \u2026 e_FTF_h3", "the same at the first three FTF harmonics"],
      ["Envelope (32)", "e_bpfo_bpfi_ratio", "ratio of the first BPFO to the first BPFI envelope amplitude"],
      ["Envelope (32)", "e_band_kurt", "kurtosis of the 2\u20135.5 kHz demodulation band"],
    ],
    [820, 1440, 2600],
    [AlignmentType.LEFT, AlignmentType.LEFT, AlignmentType.LEFT]
  ),
  rich(
    "Scale-free features: skewness, kurtosis, crest, shape, impulse and clearance factors, spectral centroid, spectral spread, spectral entropy, the BPFO/BPFI ratio and the band kurtosis (11). The six spectral band energies are computed as absolute sums of the amplitude spectrum and are therefore counted with the absolute group, although band ratios would make them scale-free."
  ),
];

// ---------- 组装 ----------
const pageProps = {
  page: {
    size: { width: 12240, height: 15840 },
    margin: { top: 1080, bottom: 1080, left: 1080, right: 1080 },
  },
};

const footer = new Footer({
  children: [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 17 })],
    }),
  ],
});

const doc = new Document({
  styles: { default: { document: { run: { font: FONT, size: BODY } } } },
  sections: [
    { properties: pageProps, footers: { default: footer }, children: front },
    {
      properties: {
        ...pageProps,
        type: SectionType.CONTINUOUS,
        column: { count: 2, space: 360, equalWidth: true, separate: false },
      },
      children: [...body, ...refBlocks, ...appendix],
    },
  ],
});

Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync(OUT, buf);
  const words = body
    .concat(refBlocks)
    .length;
  console.log("written", OUT, (buf.length / 1024).toFixed(1) + " KB", "blocks:", words);
});
