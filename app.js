"use strict";
const $ = (id) => document.getElementById(id);
const { readSrt, clock, parseTime, transform, plain, write, maxTime } = Timing;
const sample = [
  [2000, 5100, "Son vapur kalkıyor."],
  [7300, 10400, "İskelede buluşalım."],
  [12500, 15900, "[Martı sesleri]"],
  [17800, 20600, "Çaylar hâlâ sıcak."],
  [22200, 25200, "Şehrin ışıkları yanıyor."],
  [27000, 30300, "Yarın yine aynı saatte."],
].map(([start, end, text]) => ({ start, end, text }));
const video = $("video"),
  points = ["A", "B"],
  pageSize = 40;
let source = [],
  result = [],
  view = [],
  name = "",
  demo = true,
  two = true,
  after = true;
let position = 0,
  duration = 0,
  playing = false,
  raf = 0,
  base = 0,
  movie = "",
  page = 0;
let editIndex = 0,
  changed = false,
  loadVersion = 0,
  hideToast;
const sec = (ms) => (ms / 1000).toFixed(3).replace(".", ",");
const sign = (n) => (n > 0 ? "+" : "") + sec(n) + " sn";
const short = (n) => clock(n).slice(n < 3600000 ? 3 : 0);
function error(id, msg = "") {
  $(id).hidden = !msg;
  $(id).textContent = msg;
}
function toast(msg) {
  clearTimeout(hideToast);
  $("toast").hidden = false;
  $("toast").textContent = msg;
  hideToast = setTimeout(() => ($("toast").hidden = true), 3000);
}
function buttonIcon(id, icon, title) {
  $(id)
    .querySelector("use")
    .setAttribute("href", "#i-" + icon);
  $(id).setAttribute("aria-label", title);
  $(id).title = title;
}
function setOptions() {
  const options = source.map((row, i) => new Option(i + 1 + " · " + plain(row.text).slice(0, 80), i));
  for (const p of points) {
    const menu = $("cue" + p),
      index = menu.selectedIndex;
    menu.replaceChildren(...options.map((option) => option.cloneNode(true)));
    menu.selectedIndex = Math.max(0, index);
  }
}
function setPoints(example = false) {
  $("cueA").selectedIndex = 0;
  $("cueB").selectedIndex = source.length - 1;
  $("toA").value = clock(example ? 3500 : source[0].start);
  $("toB").value = clock(example ? 30000 : source.at(-1).start);
  $("seconds").value = "0,000";
  $("pair").disabled = source[0].start === source.at(-1).start;
}
function load(cues, file, isDemo) {
  stop();
  source = cues.map((row) => ({ ...row }));
  name = file;
  demo = isDemo;
  changed = false;
  page = 0;
  after = true;
  $("fileName").textContent = file;
  $("demoTag").hidden = !demo;
  $("count").textContent = source.length + " satır";
  $("query").value = "";
  $("frame").classList.toggle("sample", demo);
  error("loadError");
  setOptions();
  setPoints(demo);
  mode(demo);
  seek(isDemo ? 6000 : Math.min(result[0].start + 250, result[0].end - 1));
}
function mode(pair) {
  two = pair;
  after = true;
  $("constant").setAttribute("aria-pressed", !two);
  $("pair").setAttribute("aria-pressed", two);
  $("anchors").hidden = !two;
  $("offset").hidden = two;
  calculate();
}
function shiftInput() {
  const s = $("seconds").value.trim().replace(",", ".");
  if (!/^[+-]?\d+(\.\d{1,3})?$/.test(s))
    throw Error("Saniyeyi en fazla üç ondalık basamakla gir. Örneğin −0,750 için -0,750 yaz.");
  return Math.round(Number(s) * 1000);
}
function calculate() {
  stop();
  let report;
  for (const id of points) {
    $("from" + id).textContent = clock(source[$("cue" + id).selectedIndex].start);
    $("shift" + id).textContent = "";
  }
  try {
    const settings = two
      ? {
          anchors: points.map((id) => {
            const from = source[$("cue" + id).selectedIndex].start;
            const to = parseTime($("to" + id).value);
            $("shift" + id).textContent = sign(to - from);
            return { from, to };
          }),
        }
      : { offset: shiftInput() };
    report = transform(source, settings);
    result = report.rows;
    error("issue");
  } catch (e) {
    result = [];
    error("issue", e.message);
  }
  const valid = result.length > 0;
  $("save").disabled = $("after").disabled = !valid;
  $("summary").textContent = valid ? summary(report) : "";
  view = after && valid ? result : source;
  duration = movie
    ? Math.min(maxTime, Math.round(video.duration * 1000))
    : Math.min(maxTime, Math.max(...source.map((r) => r.end), ...result.map((r) => r.end)) + 1000);
  $("duration").textContent = short(duration).split(",")[0];
  $("seek").max = duration;
  $("sceneName").textContent = movie ? video.title : demo ? "Örnek sahne · Sessiz" : "Metin önizlemesi";
  $("eject").hidden = $("audio").hidden = !movie;
  $("before").setAttribute("aria-pressed", view === source);
  $("after").setAttribute("aria-pressed", view === result);
  $("prev").disabled = $("next").disabled = false;
  position = Math.min(position, duration);
  list();
  draw();
  show();
}
function summary(report) {
  const n = result.filter((row, i) => row.start !== source[i].start || row.end !== source[i].end).length;
  const changes = n ? n + " satırın zamanı değişti" : "Zamanlar aynı";
  const diff = (report.rate - 1) * 100;
  const beyond = movie ? result.filter((row) => row.end > video.duration * 1000).length : 0;
  if (beyond) return changes + " · " + beyond + " satır video sonunu aşıyor";
  return (
    changes +
    (two
      ? " · Süre " +
        (diff >= 0 ? "+" : "−") +
        "%" +
        Math.abs(diff).toLocaleString("tr-TR", { maximumFractionDigits: 3 })
      : " · " + sign(shiftInput()))
  );
}
function cell(tag, cls, value) {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = value;
  return node;
}
function list() {
  const term = $("query").value.trim().toLocaleLowerCase("tr");
  const keys = source
    .map((_, i) => i)
    .filter((i) => !term || plain(source[i].text).toLocaleLowerCase("tr").includes(term));
  const pages = Math.max(1, Math.ceil(keys.length / pageSize));
  page = Math.min(page, pages - 1);
  const holder = $("rows");
  holder.replaceChildren();
  if (!keys.length) holder.append(cell("p", "empty", "Bu metinle eşleşen satır yok."));
  for (const i of keys.slice(page * pageSize, page * pageSize + pageSize)) {
    const row = source[i],
      dest = result[i];
    const node = cell("div", "row", "");
    node.dataset.i = i;
    const go = cell("button", "jump", plain(row.text) || row.text);
    go.setAttribute(
      "aria-label",
      i +
        1 +
        ". satıra git. " +
        go.textContent +
        " İlk başlangıç " +
        clock(row.start) +
        (dest ? ". Yeni başlangıç " + clock(dest.start) : ""),
    );
    go.title = "Bu satıra git";
    go.onclick = () => jump(i);
    const edit = cell("button", "icon", "");
    edit.innerHTML = '<svg aria-hidden="true"><use href="#i-edit"/></svg>';
    edit.setAttribute("aria-label", i + 1 + ". repliği düzenle");
    edit.onclick = () => editRow(i);
    node.append(
      cell("span", "number", String(i + 1).padStart(2, "0")),
      go,
      cell("span", "old", clock(row.start)),
      cell("span", "new", dest ? clock(dest.start) : "—"),
      cell("span", "delta", dest ? sign(dest.start - row.start) : "—"),
      edit,
    );
    holder.append(node);
  }
  $("pager").hidden = pages === 1;
  $("page").textContent = page + 1 + " / " + pages;
  $("older").disabled = page === 0;
  $("newer").disabled = page === pages - 1;
  highlight();
}
function editRow(i) {
  stop();
  editIndex = i;
  $("editTitle").textContent = i + 1 + ". repliği düzenle";
  $("editRange").textContent = clock(view[i].start) + " → " + clock(view[i].end);
  $("editText").value = source[i].text;
  $("editProblem").textContent = "";
  $("editor").showModal();
  $("editText").focus();
}
$("apply").onclick = () => {
  const value = $("editText").value.trim();
  if (!value || value.includes("-->") || /\n[ \t]*\n/.test(value) || value.includes("\0")) {
    $("editProblem").textContent = "Metin gerekli. Boş satır ve zaman oku kullanma.";
    return;
  }
  changed = true;
  source[editIndex].text = value;
  setOptions();
  calculate();
  $("editor").close();
  toast("Replik güncellendi.");
};
$("cancel").onclick = () => $("editor").close();
$("guide").onclick = () => {
  stop();
  $("help").showModal();
};
$("close").onclick = () => $("help").close();
$("query").oninput = () => {
  page = 0;
  list();
};
$("older").onclick = () => {
  page--;
  list();
};
$("newer").onclick = () => {
  page++;
  list();
};

function draw() {
  const canvas = $("chart"),
    w = canvas.clientWidth,
    h = canvas.clientHeight;
  const ctx = canvas.getContext("2d"),
    density = devicePixelRatio || 1;
  canvas.width = w * density;
  canvas.height = h * density;
  ctx.scale(density, density);
  const count = Math.max(2, Math.floor(w / 85));
  ctx.font = "12px Consolas,monospace";
  for (let i = 0; i <= count; i++) {
    const x = (w * i) / count;
    ctx.fillStyle = "#a9b2c4";
    ctx.textAlign = i === 0 ? "left" : i === count ? "right" : "center";
    ctx.fillText(short(Math.floor((duration * i) / count)).split(",")[0], x, 12);
    ctx.fillStyle = "#353b47";
    ctx.fillRect(x, 20, 1, h - 20);
  }
  [source, result].forEach((rows, index) => {
    const y = 28 + index * 33;
    ctx.fillStyle = "#12151a";
    ctx.fillRect(0, y, w, 24);
    for (const row of rows) {
      const x = (row.start / duration) * w;
      const width = Math.max(1, ((row.end - row.start) / duration) * w);
      const color = index ? "#77eed2" : "#ffa980";
      ctx.fillStyle = color + "40";
      ctx.beginPath();
      ctx.roundRect(x, y, width, 24, 4);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.fillRect(x, y + 3, 2, 18);
      if (width > 32) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x + 5, y, width - 8, 24);
        ctx.clip();
        ctx.textAlign = "left";
        const text = plain(row.text).replace(/\n/g, " ");
        const chars = Math.floor((width - 12) / 7);
        ctx.fillText(text.length > chars ? text.slice(0, chars - 1) + "…" : text, x + 7, y + 16);
        ctx.restore();
      }
    }
  });
}
function active(row) {
  return row.start <= position && row.end > position;
}
function highlight() {
  for (const node of $("rows").children) {
    if (node.dataset.i) node.classList.toggle("active", active(view[+node.dataset.i]));
  }
}
function show() {
  $("position").textContent = short(position);
  $("seek").value = position;
  $("seek").setAttribute("aria-valuetext", clock(position));
  $("needle").style.left = (position / duration) * 100 + "%";
  const text = view
    .filter(active)
    .map((row) => plain(row.text))
    .join("\n");
  if ($("words").textContent !== text) $("words").textContent = text;
  highlight();
}
function stop() {
  if (playing) {
    cancelAnimationFrame(raf);
    playing = false;
    video.pause();
  }
  buttonIcon("play", "play", "Oynat");
}
function seek(t) {
  position = Math.max(0, Math.min(duration, Math.round(t)));
  if (movie) video.currentTime = position / 1000;
  base = performance.now() - position;
  show();
}
function tick() {
  if (!playing) return;
  position = Math.min(duration, Math.round(movie ? video.currentTime * 1000 : performance.now() - base));
  show();
  if (position >= duration || (movie && video.ended)) stop();
  else raf = requestAnimationFrame(tick);
}
function jump(i) {
  stop();
  if (movie && view[i].start > duration) toast("Bu satır video bittikten sonra başlıyor.");
  seek(view[i].start);
}
$("play").onclick = async () => {
  if (playing) {
    stop();
    return;
  }
  if (position >= duration) seek(0);
  playing = true;
  buttonIcon("play", "pause", "Duraklat");
  base = performance.now() - position;
  if (movie) {
    try {
      await video.play();
    } catch {
      stop();
      toast("Video oynatılamadı. Başka bir dosya dene.");
      return;
    }
  }
  tick();
};
$("seek").oninput = (e) => seek(+e.target.value);
$("seek").onkeydown = (e) => {
  if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
    e.preventDefault();
    seek(position + (e.key === "ArrowRight" ? 100 : -100));
  }
};
$("prev").onclick = () =>
  jump(
    Math.max(
      0,
      view.findLastIndex((row) => row.start < position - 100),
    ),
  );
$("next").onclick = () => {
  const i = view.findIndex((row) => row.start > position);
  jump(i < 0 ? view.length - 1 : i);
};
$("before").onclick = () => {
  after = false;
  calculate();
};
$("after").onclick = () => {
  after = true;
  calculate();
};
$("audio").onclick = () => {
  video.muted = !video.muted;
  buttonIcon("audio", video.muted ? "mute" : "sound", video.muted ? "Sesi aç" : "Sesi kapat");
};

function update() {
  after = true;
  changed = true;
  calculate();
}
for (const p of points) {
  const input = $("to" + p);
  $("cue" + p).onchange = () => {
    const i = $("cue" + p).selectedIndex;
    input.value = clock((result[i] || source[i]).start);
    update();
    seek(view[i].start);
  };
  input.oninput = update;
  $("take" + p).onclick = () => {
    stop();
    input.value = clock(position);
    update();
  };
}
$("reset").onclick = () => {
  setPoints();
  after = true;
  mode(false);
  toast("Zamanlar kaynağa döndü.");
};
$("constant").onclick = () => mode(false);
$("pair").onclick = () => mode(true);
$("seconds").oninput = update;
function nudge(ms) {
  let current = 0;
  try {
    current = shiftInput();
  } catch {}
  $("seconds").value = sec(current + ms);
  update();
}
$("more").onclick = () => nudge(100);
$("less").onclick = () => nudge(-100);
document
  .querySelectorAll("[data-sec]")
  .forEach((el) => (el.onclick = () => nudge(Number(el.dataset.sec) * 1000)));
$("save").onclick = () => {
  if (!result.length) return;
  const format = $("format").value;
  try {
    const data = write(result, format);
    const file = new Blob([data], {
      type: format === "vtt" ? "text/vtt;charset=utf-8" : "application/x-subrip;charset=utf-8",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = name.replace(/\.srt$/i, "") + "-eslesti." + format;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    toast("İndirme başlatıldı · " + link.download);
    changed = false;
  } catch (e) {
    toast(e.message);
  }
};
function replaceOK() {
  return !changed || confirm("İndirilmemiş değişiklikler var. Mevcut altyazı değiştirilsin mi?");
}
async function openFile(file) {
  if (!file) return;
  const id = ++loadVersion;
  try {
    if (!/\.srt$/i.test(file.name) || file.size > 2000000)
      throw Error("En fazla 2 MB boyutunda bir .srt dosyası seç.");
    const contents = await file.arrayBuffer();
    let text;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(contents);
    } catch {
      throw Error("Dosyayı UTF-8 olarak kaydedip tekrar dene.");
    }
    const cues = readSrt(text);
    if (id === loadVersion && replaceOK()) load(cues, file.name, false);
  } catch (e) {
    if (id === loadVersion)
      error("loadError", "Altyazı yüklenemedi. " + e.message + " Açık dosya korundu.");
  }
}
let pendingUrl = "";
function closeMovie() {
  stop();
  video.onloadedmetadata = video.onerror = null;
  video.removeAttribute("src");
  video.load();
  video.hidden = true;
  if (movie) URL.revokeObjectURL(movie);
  if (pendingUrl) URL.revokeObjectURL(pendingUrl);
  pendingUrl = "";
  movie = "";
  $("frame").classList.toggle("sample", demo);
  calculate();
}
function openMovie(file) {
  if (!file) return;
  closeMovie();
  const url = (pendingUrl = URL.createObjectURL(file));
  const fail = () => {
    closeMovie();
    error("loadError", "Video açılamadı. Tarayıcının desteklediği bir MP4 veya WebM dosyası seç.");
  };
  video.onerror = fail;
  video.onloadedmetadata = () => {
    if (
      !video.videoWidth ||
      !Number.isFinite(video.duration) ||
      video.duration <= 0 ||
      video.duration * 1000 > maxTime
    ) {
      fail();
      return;
    }
    pendingUrl = "";
    movie = url;
    video.title = file.name;
    video.hidden = false;
    $("frame").classList.remove("sample");
    error("loadError");
    calculate();
    seek(position);
  };
  video.src = url;
}
$("open").onclick = () => $("srtFile").click();
$("openVideo").onclick = () => $("videoFile").click();
$("eject").onclick = closeMovie;
$("srtFile").onchange = (e) => {
  openFile(e.target.files[0]);
  e.target.value = "";
};
$("videoFile").onchange = (e) => {
  openMovie(e.target.files[0]);
  e.target.value = "";
};
$("demo").onclick = () => {
  if (!replaceOK()) return;
  ++loadVersion;
  closeMovie();
  load(sample, "son-vapur.srt", true);
};
document.addEventListener("dragover", (e) => e.preventDefault());
document.addEventListener("drop", (e) => {
  e.preventDefault();
  const file = e.dataTransfer.files[0];
  if (file?.type.startsWith("video/")) openMovie(file);
  else openFile(file);
});
load(sample, "son-vapur.srt", true);
new ResizeObserver(draw).observe($("chart"));
