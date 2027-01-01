/* Times are whole milliseconds. Every change is made from the source cues. */
(function (root) {
  "use strict";
  const maxTime = 100 * 3600000 - 1;
  function parseTime(s) {
    const m = /^(\d{1,2}):([0-5]\d):([0-5]\d)[,.](\d{3})$/.exec(s.trim());
    if (!m) throw Error("Zamanı 00:00:05,250 biçiminde yazın.");
    return ((+m[1] * 60 + +m[2]) * 60 + +m[3]) * 1000 + +m[4];
  }
  const pad = (n, length = 2) => String(n).padStart(length, "0");
  function clock(n, sep = ",") {
    if (!Number.isInteger(n) || n < 0 || n > maxTime)
      throw Error("Zaman 0 ile 100 saat arasında olmalı.");
    return (
      [Math.floor(n / 3600000), Math.floor(n / 60000) % 60, Math.floor(n / 1000) % 60]
        .map((i) => pad(i))
        .join(":") +
      sep +
      pad(n % 1000, 3)
    );
  }

  function readSrt(raw) {
    const clean = raw
      .replace(/^\uFEFF/, "")
      .replace(/\r\n?/g, "\n")
      .trim();
    if (!clean || clean.includes("\0"))
      throw Error("Boş veya okunamayan dosya. UTF-8 kodlu bir SRT seçin.");
    const blocks = clean.split(/\n[ \t]*\n(?:[ \t]*\n)*/);
    if (blocks.length > 10000) throw Error("En fazla 10.000 altyazı satırı açabilirsiniz.");
    let previous = -1;
    return blocks.map((block, index) => {
      const lines = block.split("\n");
      if (/^\s*\d+\s*$/.test(lines[0])) lines.shift();
      const parts = (lines.shift() || "").trim().split(/\s*-->\s*/);
      const fail = (msg) => {
        throw Error(index + 1 + ". altyazı satırı " + msg);
      };
      if (parts.length !== 2) fail("için başlangıç ve bitiş zamanı bulunamadı.");
      let start, end;
      try {
        [start, end] = parts.map(parseTime);
      } catch {
        fail("geçersiz zaman içeriyor. Örnek zaman 00:01:12,500.");
      }
      if (start >= end) fail("başladığı andan sonra bitmeli.");
      if (start < previous) fail("zaman sırasına uymuyor.");
      previous = start;
      const text = lines.join("\n");
      if (!text.trim() || text.includes("-->"))
        fail("boş veya hatalı. Bloklar arasında boş satır bırakın.");
      return { start, end, text };
    });
  }

  function transform(cues, options) {
    let rate = 1,
      from = 0,
      to = options.offset;
    if (options.anchors) {
      const [a, b] = options.anchors;
      if (![a.from, b.from, a.to, b.to].every((v) => Number.isInteger(v) && v >= 0 && v <= maxTime))
        throw Error("İki noktaya da geçerli bir zaman girin.");
      if (a.from >= b.from) throw Error("B için A’dan sonra başlayan bir satır seçin.");
      if (a.to >= b.to) throw Error("B hedefi A hedefinden sonra olmalı.");
      rate = (b.to - a.to) / (b.from - a.from);
      from = a.from;
      to = a.to;
    }
    if (!Number.isInteger(to)) throw Error("Kaymayı milisaniye hassasiyetinde girin.");
    const shift = (x) => Math.round((x - from) * rate) + to;
    const rows = cues.map((cue, i) => {
      const start = shift(cue.start),
        end = shift(cue.end);
      if (start < 0)
        throw Error(i + 1 + ". satır sıfırdan önce başlıyor. Kaymayı azaltın veya hedefi ilerletin.");
      if (end > maxTime) throw Error("Çıktı 100 saat sınırını aşıyor.");
      if (end <= start) throw Error("Bir satır 1 ms’den kısa oldu. Hedef zamanları uzaklaştırın.");
      return { ...cue, start, end };
    });
    return { rows, rate };
  }

  // Preview and WebVTT use plain text. SRT retains the original inline tags.
  function plain(text) {
    return text.replace(/<\/?(?:i|b|u|s|font)(?:\s[^>]*)?>/gi, "");
  }
  function write(rows, format = "srt") {
    const vtt = format === "vtt",
      sep = vtt ? "." : ",";
    const parts = rows.map(({ start, end, text }, i) => {
      let body = text;
      if (vtt) {
        body = plain(text)
          .split("\n")
          .filter((line) => line.trim())
          .join("\n")
          .replaceAll("&", "&amp;")
          .replaceAll("<", "&lt;")
          .replaceAll(">", "&gt;");
        if (!body) throw Error(i + 1 + ". satır biçim etiketleri dışında metin içermiyor.");
      }
      return (vtt ? "" : i + 1 + "\n") + clock(start, sep) + " --> " + clock(end, sep) + "\n" + body;
    });
    return ((vtt ? "WEBVTT\n\n" : "") + parts.join("\n\n") + "\n").replace(/\n/g, "\r\n");
  }
  const api = { parseTime, clock, readSrt, transform, write, plain, maxTime };
  if (typeof module !== "undefined") module.exports = api;
  else root.Timing = api;
})(globalThis);
