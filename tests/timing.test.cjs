const test = require("node:test");
const assert = require("node:assert/strict");
const { readSrt, clock, parseTime, write, plain, transform, maxTime } = require("../timing.js");
const cues = [
  { start: 2000, end: 5100, text: "Son vapur." },
  { start: 7300, end: 10400, text: "İskelede\nbuluşalım." },
  { start: 27000, end: 30300, text: "Yarın." },
];
const pair = (a, b) => ({
  anchors: [
    { from: 2000, to: a },
    { from: 27000, to: b },
  ],
});
test("clock is reversible through the 99th hour", () => {
  for (const n of [0, 1, 999, 1000, 59999, 60000, 3599999, 3600000, maxTime])
    assert.equal(parseTime(clock(n)), n);
  for (const s of ["02:10:60,000", "00:00:12", "00:00:12.20", "0:60:00,000", "-1:00:00,000"])
    assert.throws(() => parseTime(s));
});
test("UTF-8 BOM, LF, CRLF, multiline and unnumbered cues", () => {
  const s = write(cues);
  assert.deepEqual(readSrt("\uFEFF" + s), cues);
  assert.deepEqual(readSrt(s.replaceAll("\r", "").replace(/^1\n/, "")), cues);
});
test("constant offset preserves durations and source", () => {
  const rows = transform(cues, { offset: -2000 }).rows;
  assert.equal(rows[0].start, 0);
  assert.equal(rows[0].end, 3100);
  assert.equal(cues[0].start, 2000);
  assert.deepEqual(readSrt(write(rows)), rows);
});
test("two anchors shift start and end times; source remains unchanged", () => {
  const { rows, rate } = transform(cues, pair(3500, 30000));
  assert.equal(rate, 1.06);
  assert.deepEqual(
    rows.map((r) => [r.start, r.end]),
    [
      [3500, 6786],
      [9118, 12404],
      [30000, 33498],
    ],
  );
  assert.deepEqual(readSrt(write(rows)), rows);
  assert.deepEqual(transform(cues, pair(2000, 27000)).rows, cues);
});
test("fractional milliseconds round only once and extrapolate", () => {
  const rows = transform(cues, {
    anchors: [
      { from: 7300, to: 9000 },
      { from: 27000, to: 27000 },
    ],
  }).rows;
  assert.equal(rows[0].start, 4157);
  assert.equal(rows[2].end, 30015);
});
test("no silent clipping on negative, collapsed or overflowing results", () => {
  assert.throws(() => transform(cues, { offset: -2001 }), /sıfır/);
  assert.throws(() => transform(cues, pair(2, 3)), /kısa/);
  assert.throws(() => transform(cues, { offset: maxTime }), /100 saat/);
});
test("reject unordered source or target anchors", () => {
  assert.throws(() => transform(cues, pair(3000, 2000)), /B hedefi/);
  assert.throws(
    () =>
      transform(cues, {
        anchors: [
          { from: 2000, to: 3000 },
          { from: 2000, to: 5000 },
        ],
      }),
    /sonra başlayan/,
  );
});
test("reject malformed subtitle blocks", () => {
  for (const s of [
    "",
    "WEBVTT",
    "1\n00:00:05,100 --> 00:00:05,000\nYazı",
    "1\n00:00:05,100 --> 00:00:06,000\n",
    write(cues).replace("\r\n\r\n", "\r\n"),
    write(cues.slice().reverse()),
  ])
    assert.throws(() => readSrt(s));
});
test("overlapping speakers remain independent", () => {
  const two = [cues[0], { start: 3000, end: 5200, text: "[Ses]" }];
  assert.deepEqual(readSrt(write(two)), two);
});
test("SRT keeps inline tags and WebVTT escapes literal markup", () => {
  const example = [{ ...cues[0], text: "<i>Ay</i> & <3" }];
  assert.equal(plain(example[0].text), "Ay & <3");
  assert.deepEqual(readSrt(write(example)), example);
  assert.match(write(example, "vtt"), /^WEBVTT\r\n\r\n00:00:02\.000 --> 00:00:05\.100\r\nAy &amp; &lt;3/);
});
