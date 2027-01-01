const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const fs = require("node:fs/promises");
const path = require("node:path");
const { readSrt, write } = require("../timing.js");

(async () => {
  const browser = await chromium.launch(process.env.CHROME ? { channel: "chrome" } : {});
  try {
    const p = await browser.newPage({ viewport: { width: 1440, height: 970 } });
    p.setDefaultTimeout(6500);
    p.on("dialog", (d) => d.accept());
    const failures = [],
      network = [];
    p.on("pageerror", (e) => failures.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") failures.push(m.text());
    });
    const url = process.env.TEST_URL || pathToFileURL(path.resolve(__dirname, "../index.html")).href;
    const allowed = new Set([
      url,
      ...[
        "style.css",
        "app.js",
        "timing.js",
        "mark.svg",
        "vapur.svg",
        "font/manrope-latin-wght-normal.woff2",
        "font/manrope-latin-ext-wght-normal.woff2",
      ].map((s) => new URL(s, url).href),
    ]);
    p.on("request", (r) => {
      if (
        /^https?:/.test(r.url()) &&
        (!allowed.has(r.url()) || r.method() !== "GET" || r.postData() !== null)
      )
        network.push(r.url());
    });
    p.on("websocket", (s) => network.push(s.url()));
    await p.goto(url);
    const shot = async (name, fullPage = false) => {
      if (!process.env.CAPTURE) return;
      await p.mouse.move(0, 0);
      await p.evaluate(() => document.fonts.ready);
      await p.screenshot({ path: path.join(process.env.CAPTURE, name + ".png"), fullPage });
    };
    const text = (sel) => p.locator(sel).textContent();
    const file = (body, name = "ders.srt") =>
      p.setInputFiles("#srtFile", { name, mimeType: "text/plain", buffer: Buffer.from(body) });
    const save = async (fmt) => {
      await p.selectOption("#format", fmt);
      const event = p.waitForEvent("download");
      await p.click("#save");
      const dl = await event;
      assert.ok(dl.suggestedFilename().endsWith("." + fmt));
      return fs.readFile(await dl.path(), "utf8");
    };
    assert.match(await text("#words"), /Son vapur/);
    assert.equal(await p.locator(".row").count(), 6);
    await shot("iki-nokta", true);
    await p.click("#before");
    assert.equal(await text("#words"), "");
    await p.click("#after");
    assert.match(await text("#words"), /Son vapur/);
    await p.click("#next");
    assert.equal(await text("#position"), "00:09,118");
    await p.click("#prev");
    assert.equal(await text("#position"), "00:03,500");
    await p.click("#play");
    await p.waitForFunction(() => document.querySelector("#seek").valueAsNumber > 3650);
    await p.click("#play");
    const srt = await save("srt");
    const rows = readSrt(srt);
    assert.deepEqual(
      rows.map((r) => r.start),
      [3500, 9118, 14630, 20248, 24912, 30000],
    );
    assert.equal(rows.at(-1).end, 33498);
    const vtt = await save("vtt");
    // Validate through Chromium's built-in WebVTT reader, independent of our parser.
    const native = await p.evaluate(async (data) => {
      const video = document.createElement("video"),
        t = document.createElement("track");
      document.body.append(video);
      t.kind = "captions";
      t.srclang = "tr";
      const url = URL.createObjectURL(new Blob([data], { type: "text/vtt" }));
      const loaded = new Promise((resolve, reject) => {
        t.onload = () =>
          resolve(
            Array.from(t.track.cues, (c) => [
              Math.round(c.startTime * 1000),
              Math.round(c.endTime * 1000),
              c.text,
            ]),
          );
        t.onerror = () => reject(new Error("WebVTT rejected"));
      });
      t.src = url;
      video.append(t);
      t.track.mode = "hidden";
      try {
        return await loaded;
      } finally {
        video.remove();
        URL.revokeObjectURL(url);
      }
    }, vtt);
    assert.deepEqual(
      native,
      rows.map((c) => [c.start, c.end, c.text]),
    );
    await file(srt, "tekrar.srt");
    await p.waitForFunction(() => document.querySelector("#fileName").textContent === "tekrar.srt");
    assert.deepEqual(readSrt(await save("srt")), rows);
    console.log("PASS sample, compare, seek, playback, re-imported SRT and native WebVTT");
    await p.click("#pair");
    await p.fill("#toB", "00:00:01,000");
    assert.ok(await p.isDisabled("#save"));
    assert.match(await text("#issue"), /B hedefi/);
    await p.click("#reset");
    await p.fill("#seconds", "-4");
    assert.ok(await p.isDisabled("#save"));
    assert.match(await text("#issue"), /sıfır/);
    await p.fill("#seconds", "-0,500");
    assert.equal(readSrt(await save("srt"))[0].start, 3000);
    await file("1\n00:00:01,000 --> 00:00:00,000\nHata");
    await p.waitForSelector("#loadError");
    assert.equal(await text("#fileName"), "tekrar.srt");
    assert.equal(await p.locator(".row").count(), 6);
    await file([255, 255, 254]);
    await p.waitForFunction(() => document.querySelector("#loadError").textContent.includes("UTF-8"));
    await file(write([{ start: 1234, end: 3345, text: "<img src=x> İki\nSatır" }]));
    await p.waitForFunction(() => document.querySelectorAll(".row").length === 1);
    assert.ok(await p.isDisabled("#pair"));
    assert.equal(await p.locator("#words img").count(), 0);
    await p.click(".row .icon");
    await p.fill("#editText", "");
    await p.click("#apply");
    assert.ok(await p.isVisible("#editor"));
    await p.fill("#editText", "İçerik\ndeğişti.");
    await p.click("#apply");
    assert.equal(readSrt(await save("srt"))[0].text, "İçerik\ndeğişti.");
    const many = Array.from({ length: 85 }, (_, i) => ({
      start: 5000 * i,
      end: 5000 * i + 2000,
      text: "Replik " + i,
    }));
    await file(write(many));
    await p.waitForSelector("#newer");
    await p.click("#newer");
    assert.equal(await text("#page"), "2 / 3");
    await p.fill("#query", "Replik 83");
    await p.click(".jump");
    assert.equal(await text("#words"), "Replik 83");
    console.log(
      "PASS malformed SRT, bad encoding, invalid anchors, negative time, literal markup, editing, pagination, search",
    );
    await p.click("#demo");
    if (process.env.CLIP) {
      const clip = await require("./clip.cjs")(browser);
      await file(
        write([
          { start: 200, end: 3050, text: "Satürn’ün halkalarına bakalım." },
          { start: 3420, end: 6400, text: "[Anlatıcı kısa bir süre durur.]" },
          { start: 6750, end: 9850, text: "Şimdi biraz daha yaklaşalım." },
        ]),
        "gezegenler.srt",
      );
      await p.waitForFunction(() => document.querySelector("#fileName").textContent === "gezegenler.srt");
      await p.setInputFiles("#videoFile", { name: "satürn.mp4", mimeType: "video/mp4", buffer: clip });
      await p.waitForSelector("#video:visible");
      await p.click("#play");
      await p.waitForFunction(() => document.querySelector("video").currentTime > 1.6);
      await p.click("#play");
      await p.click('[data-sec="1"]');
      await p.selectOption("#format", "vtt");
      await p.waitForFunction(() => !document.querySelector("video").seeking);
      assert.equal(await text("#words"), "Satürn’ün halkalarına bakalım.");
      await p.evaluate(() => window.scrollTo(0, 0));
      await shot("sabit-kayma", true);
      await p.click("#pair");
      await p.focus("#seek");
      await p.keyboard.press("ArrowRight");
      const point = await text("#position");
      await p.click("#takeA");
      assert.equal(await p.inputValue("#toA"), "00:" + point);
      await p.click("#eject");
      assert.ok(await p.isHidden("#video"));
      await p.click("#demo");
      console.log("PASS synthetic MP4, player clock capture and unload");
    }
    for (const width of [320, 375, 390, 600, 720, 768, 921, 1024, 1230, 1440]) {
      await p.setViewportSize({ width, height: 910 });
      if (width === 390) await shot("mobil", true);
      for (const mode of ["#constant", "#pair"]) {
        await p.click(mode);
        const overflow = await p.evaluate(() =>
          Array.from(
            document.querySelectorAll(
              "body, .adjust, .preview, .fields, .transport, .download, .row, .pointHead",
            ),
          )
            .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
            .map((el) => [el.className, el.scrollWidth, el.clientWidth]),
        );
        assert.deepEqual(overflow, [], width + " " + mode + " " + JSON.stringify(overflow));
      }
    }
    assert.deepEqual(failures, []);
    assert.deepEqual(network, []);
    console.log("PASS 10 viewport widths, both modes, no unexpected HTTP requests", url);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
