// Build the 6-slide presentation from figures/ and the numbers in results/.
//   node report/build_slides.js
const path = require("path");
const { execSync } = require("child_process");
const root = execSync("npm root -g", { encoding: "utf8" }).trim();
const PptxGenJS = require(path.join(root, "pptxgenjs"));

const ROOT = path.resolve(__dirname, "..");
const FIG = (f) => path.join(ROOT, "figures", f);

const NAVY = "0E2A47";
const TEAL = "12798A";
const AMBER = "E0962E";
const INK = "1B1F24";
const MUTED = "5C6672";
const PAPER = "F6F7F9";
const WHITE = "FFFFFF";

const HEAD = "Georgia";
const BODY = "Calibri";

const pptx = new PptxGenJS();
pptx.defineLayout({ name: "WIDE", width: 13.333, height: 7.5 });
pptx.layout = "WIDE";
pptx.author = "CWRU Bearing Diagnosis Project";
pptx.title = "Is 99% Real? Evaluation Protocols for Bearing Fault Diagnosis";

const M = 0.62; // left margin
const W = 13.333;

function eyebrow(slide, text) {
  slide.addText(text, {
    x: M, y: 0.42, w: 8.5, h: 0.3,
    fontFace: BODY, fontSize: 11, color: MUTED, charSpacing: 1.2,
  });
}

function title(slide, text, opts = {}) {
  slide.addText(text, {
    x: M, y: opts.y ?? 0.78, w: opts.w ?? 11.6, h: opts.h ?? 1.1,
    fontFace: HEAD, fontSize: opts.size ?? 34, bold: true,
    color: opts.color ?? INK, lineSpacingMultiple: 1.05,
  });
}

function rule(slide, x, y, h, color) {
  slide.addShape(pptx.ShapeType.rect, {
    x, y, w: 0.055, h, fill: { color }, line: { color, width: 0 },
  });
}

// ---------------------------------------------------------------- slide 1
const s1 = pptx.addSlide();
s1.background = { color: NAVY };
s1.addText("Machine Learning Course Project  \u00b7  Data Mining  \u00b7  2026", {
  x: M, y: 0.95, w: 11.5, h: 0.3, fontFace: BODY, fontSize: 12, color: "9FB3C8", charSpacing: 1.4,
});
s1.addText("Is 99% Real?", {
  x: M, y: 1.55, w: 11.5, h: 1.5, fontFace: HEAD, fontSize: 66, bold: true, color: WHITE,
});
s1.addText("Evaluation protocols for bearing fault diagnosis on the CWRU dataset", {
  x: M, y: 3.05, w: 9.6, h: 1.0, fontFace: BODY, fontSize: 22, color: "D7E1EA", lineSpacingMultiple: 1.15,
});
s1.addShape(pptx.ShapeType.rect, {
  x: M, y: 4.15, w: 2.5, h: 0.045, fill: { color: AMBER }, line: { color: AMBER, width: 0 },
});
s1.addText(
  [
    { text: "48 records", options: { bold: true, color: WHITE } },
    { text: "  \u00b7  3,423 windows  \u00b7  52 features  \u00b7  4 held-out protocols", options: { color: "9FB3C8" } },
  ],
  { x: M, y: 4.5, w: 11.5, h: 0.35, fontFace: BODY, fontSize: 15 }
);
s1.addText("Student ID [xxxxxx]  \u00b7  [name@university.edu]  \u00b7  github.com/wmx-wmx/cwru", {
  x: M, y: 6.45, w: 11.5, h: 0.35, fontFace: BODY, fontSize: 12, color: "8CA1B5",
});
s1.addNotes(
  "[0:00-0:30] 开场：先说结论——CWRU 上人人报 99%，我今天想回答的是这 99% 到底测了什么。\n" +
  "一句话：同一段记录内部怎么切都是满分，真正掉点只发生在换记录/换工况时。"
);

// ---------------------------------------------------------------- slide 2
const s2 = pptx.addSlide();
s2.background = { color: PAPER };
rule(s2, 0, 0, 7.5, AMBER);
eyebrow(s2, "MOTIVATION");
s2.addText(
  [
    { text: "The 99% is real.", options: { breakLine: true } },
    { text: "It answers a different question." },
  ],
  {
    x: M, y: 0.72, w: 6.05, h: 1.75,
    fontFace: HEAD, fontSize: 27, bold: true, color: INK,
    lineSpacingMultiple: 1.1, valign: "top",
  }
);

const bullets = [
  "CWRU is the default bearing benchmark: papers report 99\u2013100% accuracy routinely.",
  "Almost none of them state what was held out when the number was produced.",
  "So we fix one interpretable 52-dim feature set and vary only the split.",
];
s2.addText(
  bullets.map((t) => ({ text: t, options: { bullet: { code: "25AA" }, paraSpaceAfter: 13 } })),
  { x: M, y: 2.8, w: 5.45, h: 2.2, fontFace: BODY, fontSize: 14.5, color: INK, lineSpacingMultiple: 1.2 }
);
s2.addText("Every peak below is predicted by the bearing geometry \u2014 the inputs are physically meaningful, not an arbitrary 52-D space.", {
  x: M, y: 5.15, w: 5.45, h: 1.1, fontFace: BODY, fontSize: 12.5, italic: true, color: MUTED, lineSpacingMultiple: 1.25,
});
s2.addImage({ path: FIG("slide_envelope.png"), x: 6.45, y: 1.3, w: 6.3, h: 4.01 });
s2.addNotes(
  "[0:30-1:30] 右图是我所有论证的物理基础：取一段 0 hp 记录，带通 2–5.5 kHz 后取包络谱。\n" +
  "内圈峰 162 Hz 对上 BPFI=162.19；外圈 107 Hz 对上 BPFO=107.36；滚动体 70/141 对上 BSF/2BSF；正常只有 30 Hz 轴频。误差都小于 1%。\n" +
  "意思是：特征不是黑箱学出来的，峰位由轴承几何决定。于是所有差异都能归给划分方式，而不是模型。"
);

// ---------------------------------------------------------------- slide 3
const s3 = pptx.addSlide();
s3.background = { color: WHITE };
rule(s3, 0, 0, 7.5, TEAL);
eyebrow(s3, "DATA");
title(s3, "48 records: twelve health states \u00d7 four loads", { y: 0.75, w: 7.2, size: 30 });

const stats = [
  ["48", "records\n141 MB of raw .mat"],
  ["3,423", "windows\n2048 samples, no overlap"],
  ["52", "features\n10 time \u00b7 10 spec \u00b7 32 env"],
];
stats.forEach(([big, small], i) => {
  const x = M + i * 2.32;
  s3.addShape(pptx.ShapeType.rect, {
    x, y: 2.35, w: 2.15, h: 1.95, fill: { color: PAPER }, line: { color: "E3E7EC", width: 1 },
  });
  s3.addText(big, { x, y: 2.5, w: 2.15, h: 0.75, fontFace: HEAD, fontSize: 34, bold: true, color: TEAL, align: "center" });
  s3.addText(small, { x: x + 0.12, y: 3.25, w: 1.91, h: 0.95, fontFace: BODY, fontSize: 10.5, color: MUTED, align: "center", lineSpacingMultiple: 1.15 });
});

s3.addText(
  "Windows are 2048 samples with a hop equal to the window length. Overlapping windows of a stationary record are near-duplicates, so we remove the trap at the source instead of relying on grouping to absorb it.",
  { x: M, y: 4.55, w: 6.7, h: 1.1, fontFace: BODY, fontSize: 13, color: INK, lineSpacingMultiple: 1.25 }
);
s3.addText("Outer-race 0.028 in is not in the 12 kHz set (official table marks it unavailable, files 3009\u20133012 return 404) \u2014 hence 48, not the usual 52.", {
  x: M, y: 5.75, w: 6.7, h: 0.9, fontFace: BODY, fontSize: 12, italic: true, color: MUTED, lineSpacingMultiple: 1.2,
});

const rows = [
  [
    { text: "Health state", options: { bold: true, color: WHITE, fill: { color: TEAL } } },
    { text: "Severities (in)", options: { bold: true, color: WHITE, fill: { color: TEAL } } },
    { text: "Records", options: { bold: true, color: WHITE, fill: { color: TEAL }, align: "center" } },
    { text: "Windows", options: { bold: true, color: WHITE, fill: { color: TEAL }, align: "center" } },
  ],
];
[
  ["Normal", "\u2014", "4", "828"],
  ["Inner race", "0.007 / 0.014 / 0.021 / 0.028", "16", "944"],
  ["Outer race", "0.007 / 0.014 / 0.021", "12", "708"],
  ["Ball", "0.007 / 0.014 / 0.021 / 0.028", "16", "943"],
  ["Total", "", "48", "3,423"],
].forEach((r, i) => {
  const fill = i === 4 ? { color: "EDF1F4" } : { color: WHITE };
  const bold = i === 4;
  rows.push(
    r.map((c, j) => ({
      text: c,
      options: {
        bold, fill,
        color: INK,
        align: j >= 2 ? "center" : "left",
        fontSize: 11,
      },
    }))
  );
});
s3.addTable(rows, {
  x: 7.62, y: 2.35, w: 5.2, colW: [1.45, 2.1, 0.8, 0.85],
  border: { type: "solid", color: "DDE2E7", pt: 1 },
  fontFace: BODY, valign: "middle", rowH: 0.325, fontSize: 10.5,
});
s3.addNotes(
  "[1:30-2:00] 数据只有 48 条记录：12 个健康状态 × 4 档负载，每条记录一个工况。\n" +
  "关键点：每个 (状态, 负载) 只有一条记录——所以'留出文件'就等于'留出工况'，这一点后面会用上。\n" +
  "另一个坑：正常类记录更长，828 个窗，单类只有 236 左右，所以指标一律用宏 F1。"
);

// ---------------------------------------------------------------- slide 4
const s4 = pptx.addSlide();
s4.background = { color: WHITE };
rule(s4, 0, 0, 7.5, AMBER);
eyebrow(s4, "RESULT 1  \u00b7  FOUR PROTOCOLS");
title(s4, "Random windows are not the bias. Records are.", { y: 0.75, w: 8.2, size: 30 });

const head = ["Protocol", "Held out", "SVM-RBF", "Random forest"];
const body = [
  ["A", "random windows", "0.999", "1.000"],
  ["B1", "last 30% of each record", "1.000", "1.000"],
  ["B2", "whole records", "0.757", "0.777"],
  ["C  0-1 \u2192 2-3 hp", "an entire load range", "0.993", "0.997"],
  ["C  2-3 \u2192 0-1 hp", "an entire load range", "0.376", "0.999"],
];
const t4 = [
  head.map((h, i) => ({
    text: h,
    options: { bold: true, color: WHITE, fill: { color: NAVY }, align: i >= 2 ? "center" : "left" },
  })),
  ...body.map((r, ri) => {
    const bad = r[0].startsWith("C  2-3");
    return r.map((c, i) => ({
      text: c,
      options: {
        color: bad && i === 2 ? "B3261E" : INK,
        bold: bad && i === 2,
        fill: { color: ri % 2 ? PAPER : WHITE },
        align: i >= 2 ? "center" : "left",
      },
    }));
  }),
];
s4.addTable(t4, {
  x: M, y: 2.15, w: 8.1, colW: [2.05, 2.75, 1.65, 1.65],
  border: { type: "solid", color: "DDE2E7", pt: 1 },
  fontFace: BODY, fontSize: 12.5, valign: "middle", rowH: 0.42,
});

s4.addShape(pptx.ShapeType.rect, {
  x: M, y: 5.15, w: 8.1, h: 1.15, fill: { color: "FDF4E4" }, line: { color: "F0D8AE", width: 1 },
});
s4.addText(
  [
    { text: "A \u2248 B1.  ", options: { bold: true, color: "8A5A11" } },
    {
      text: "If random windows inflated accuracy, removing the overlap would cost something. It costs nothing \u2014 so on this feature set the 99% is not leakage, it is interpolation within a record.",
      options: { color: "6B4A12" },
    },
  ],
  { x: M + 0.22, y: 5.3, w: 7.66, h: 0.85, fontFace: BODY, fontSize: 12.5, lineSpacingMultiple: 1.2 }
);

s4.addText("The number that matters", { x: 9.6, y: 2.15, w: 3.1, h: 0.35, fontFace: BODY, fontSize: 12, bold: true, color: MUTED });
s4.addText("76%", { x: 9.6, y: 2.45, w: 3.1, h: 0.9, fontFace: HEAD, fontSize: 54, bold: true, color: TEAL });
s4.addText("honest accuracy when a record is unseen (macro-F1 0.757, SVM)", {
  x: 9.6, y: 3.4, w: 3.0, h: 1.0, fontFace: BODY, fontSize: 12, color: INK, lineSpacingMultiple: 1.2,
});
s4.addText("\u221224 pts", { x: 9.6, y: 4.6, w: 3.1, h: 0.6, fontFace: HEAD, fontSize: 30, bold: true, color: "B4650F" });
s4.addText("from the 99% the literature reports", { x: 9.6, y: 5.2, w: 3.0, h: 0.6, fontFace: BODY, fontSize: 12, color: MUTED });
s4.addNotes(
  "[2:00-3:00] 四个协议，同一套特征、同一套模型，只改留出什么。\n" +
  "第一行和第二行几乎一样：A 0.999、B1 1.000。这是反直觉的——如果重叠窗造成虚高，把时间上靠后的窗留出来应该掉分，但它没掉。所以在这套特征上，'随机切窗偏差'不成立。\n" +
  "真正掉分发生在 B2：留出整条记录，75.7%。而且因为每个(状态,负载)只有一条记录，B2 其实就是跨工况——很多论文报的单次划分结果，测的就是这件事。\n" +
  "所以诚实的数字是 76% 左右，不是 99%。"
);

// ---------------------------------------------------------------- slide 5
const s5 = pptx.addSlide();
s5.background = { color: PAPER };
rule(s5, 0, 0, 7.5, TEAL);
eyebrow(s5, "RESULT 2  \u00b7  WHY IT COLLAPSES");
title(s5, "The failure is scale invariance, not capacity.", { y: 0.75, w: 7.6, size: 30 });

s5.addImage({ path: FIG("confusion_C_2-3HP_to_0-1HP.png"), x: M - 0.05, y: 2.15, w: 4.2, h: 3.8 });
s5.addText("2\u20133 hp \u2192 0\u20131 hp: everything becomes a ball fault", {
  x: M - 0.05, y: 6.0, w: 4.2, h: 0.4, fontFace: BODY, fontSize: 11, italic: true, color: MUTED, align: "center",
});

const abl = [
  ["Feature subset", "SVM \u00b7 B2", "SVM \u00b7 2-3 \u2192 0-1"],
  ["all 52", "0.757", "0.376"],
  ["scale-free only (11)", "0.708", "0.967"],
  ["absolute only (41)", "0.745", "0.361"],
];
const t5 = abl.map((r, ri) =>
  r.map((c, i) => ({
    text: c,
    options: {
      bold: ri === 0 || (ri === 2 && i === 2),
      color: ri === 2 && i === 2 ? "126B33" : ri === 3 && i === 2 ? "B3261E" : ri === 0 ? WHITE : INK,
      fill: { color: ri === 0 ? NAVY : ri % 2 ? WHITE : "EDF1F4" },
      align: i === 0 ? "left" : "center",
    },
  }))
);
s5.addTable(t5, {
  x: 5.55, y: 2.15, w: 7.15, colW: [3.0, 1.9, 2.25],
  border: { type: "solid", color: "DDE2E7", pt: 1 },
  fontFace: BODY, fontSize: 12, valign: "middle", rowH: 0.42,
});
s5.addText(
  "Absolute amplitudes scale with load; standardisation is fixed on the training load, so every test point lands far from its class and the widest training cluster absorbs them all. Eleven scale-free features restore the SVM to 96.7%.",
  { x: 5.55, y: 4.05, w: 7.15, h: 1.3, fontFace: BODY, fontSize: 13, color: INK, lineSpacingMultiple: 1.28 }
);
s5.addText(
  "The forest is immune \u2014 it compares ranks at fixed thresholds, so a monotone rescaling only slides a point along one axis.",
  { x: 5.55, y: 5.3, w: 7.15, h: 0.8, fontFace: BODY, fontSize: 12.5, italic: true, color: MUTED, lineSpacingMultiple: 1.25 }
);
s5.addShape(pptx.ShapeType.rect, {
  x: 5.55, y: 6.28, w: 7.15, h: 0.72, fill: { color: "FDF4E4" }, line: { color: "F0D8AE", width: 1 },
});
s5.addText(
  [
    { text: "Bottleneck: ", options: { bold: true, color: "8A5A11" } },
    { text: "feature invariance, not model capacity \u2014 eleven dimensions do what a deeper model would not.", options: { color: "6B4A12" } },
  ],
  { x: 5.77, y: 6.38, w: 6.75, h: 0.52, fontFace: BODY, fontSize: 12.5, lineSpacingMultiple: 1.2, valign: "middle" }
);
s5.addNotes(
  "[3:00-4:00] 现在看崩塌长什么样：反向 2-3 → 0-1 hp，SVM 把 98% 内圈、94% 外圈、100% 球、67% 正常全判成 ball——不是分错一点，是塌成一类。\n" +
  "消融把原因分开了：只用绝对幅值的 41 维（含 RMS、频带能量）仍然 36.1%；只留 11 维尺度不变特征（偏度、峭度、波形因子、谱质心、BPFO/BPFI 比等），立刻回到 96.7%，代价是顺向 99.3%→91.1%。\n" +
  "机理一句话：幅值随负载整体缩放，标准化参数却锁在训练负载上，RBF 的距离就整体平移；随机森林只看排序，所以不受影响。\n" +
  "结论：跨工况的瓶颈是特征是否尺度不变，不是模型容量。"
);

// ---------------------------------------------------------------- slide 6
const s6 = pptx.addSlide();
s6.background = { color: NAVY };
s6.addText("TAKEAWAYS", {
  x: M, y: 0.7, w: 8, h: 0.3, fontFace: BODY, fontSize: 12, color: "9FB3C8", charSpacing: 1.4,
});
s6.addText("A reported accuracy is only as good as the sentence that says what was held out.", {
  x: M, y: 1.15, w: 10.6, h: 1.5, fontFace: HEAD, fontSize: 28, bold: true, color: WHITE, lineSpacingMultiple: 1.2,
});

const takes = [
  ["1", "Within a record, 99\u2013100% is real \u2014 and uninteresting.", "A and B1 differ by one thousandth."],
  ["2", "Across records, 76% is the number.", "B2 drops 24 points; 76% of the error is outer-race \u2192 ball."],
  ["3", "Feature invariance beats model choice.", "11 scale-free dims: 37.6% \u2192 96.7%, a 60-point swing."],
];
takes.forEach(([n, head, sub], i) => {
  const y = 3.05 + i * 1.05;
  s6.addShape(pptx.ShapeType.ellipse, {
    x: M, y, w: 0.44, h: 0.44, fill: { color: AMBER }, line: { color: AMBER, width: 0 },
  });
  s6.addText(n, { x: M, y, w: 0.44, h: 0.44, fontFace: BODY, fontSize: 13, bold: true, color: NAVY, align: "center", valign: "middle" });
  s6.addText(head, { x: M + 0.62, y: y - 0.05, w: 7.4, h: 0.35, fontFace: BODY, fontSize: 15, bold: true, color: WHITE });
  s6.addText(sub, { x: M + 0.62, y: y + 0.3, w: 7.4, h: 0.32, fontFace: BODY, fontSize: 12, color: "9FB3C8" });
});

s6.addShape(pptx.ShapeType.rect, {
  x: 9.62, y: 3.05, w: 3.1, h: 1.95, fill: { color: "14365A" }, line: { color: "2C5478", width: 1 },
});
s6.addText("CODE + 141 MB OF DATA", { x: 9.82, y: 3.2, w: 2.7, h: 0.3, fontFace: BODY, fontSize: 9.5, color: "A8BCCF", charSpacing: 1.1 });
s6.addText("github.com/wmx-wmx/cwru", { x: 9.82, y: 3.52, w: 2.72, h: 0.5, fontFace: BODY, fontSize: 13, color: WHITE });
s6.addText("every number in this talk is reproducible from the repo", {
  x: 9.82, y: 4.3, w: 2.7, h: 0.8, fontFace: BODY, fontSize: 10, italic: true, color: "9FB3C8", lineSpacingMultiple: 1.2,
});
s6.addText("Questions?", {
  x: M, y: 6.1, w: 4.0, h: 0.5, fontFace: HEAD, fontSize: 22, italic: true, color: AMBER,
});
s6.addNotes(
  "[4:00-4:30] 收口三句：记录内部 99% 是真的但没意思；跨记录 76% 才是这个数据集上的真实水平；而补回差距靠的是特征尺度不变性，不是更大的模型。\n" +
  "[4:30-5:00] 问答准备：(1) 为什么不用深度学习——本工作在评测协议，刻意用可解释特征做对照；(2) 为什么不划分验证集调参——超参固定，未在测试域上调；(3) 48 而非 52——外圈 0.028 官方缺失；(4) 结论能否外推——只在四条负载上验证过。"
);

const out = path.join(ROOT, "report", "CWRU_bearing_slides.pptx");
pptx.writeFile({ fileName: out }).then((f) => console.log("written", f));
