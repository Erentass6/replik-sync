/* Original silent synthetic video fixture. Requires ffmpeg on PATH. */
const { execFileSync } = require("node:child_process");
module.exports = async function clip(browser) {
  const tab = await browser.newPage({ viewport: { width: 1600, height: 700 } });
  await tab.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 1600;
    c.height = 700;
    document.body.style.margin = 0;
    document.body.append(c);
    const g = c.getContext("2d");
    let seed = 178;
    function rnd() {
      return (seed = (seed * 16807) % 2147483647) / 2147483647;
    }
    function disc(x, y, r, col) {
      g.fillStyle = col;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    const bg = g.createRadialGradient(1230, 640, 40, 1070, 530, 1200);
    bg.addColorStop(0, "#32678e");
    bg.addColorStop(0.47, "#222c60");
    bg.addColorStop(1, "#070a28");
    g.fillStyle = bg;
    g.fillRect(0, 0, 1600, 700);
    for (let i = 0; i < 1800; i++)
      disc(rnd() * 1600, rnd() * 700, Math.pow(rnd(), 6) * 2 + 0.25, "rgba(233,245,255," + rnd() + ")");
    g.translate(785, 324);
    g.rotate(-0.29);
    function rings(angle) {
      for (let i = 305; i < 540; i++) {
        if ((i > 430 && i < 452) || i % 43 === 0) continue;
        g.strokeStyle = "rgba(221,204,171," + ((i > 360 && i < 430 ? 0.6 : 0.2) + rnd() * 0.26) + ")";
        g.lineWidth = 1.3;
        g.beginPath();
        g.ellipse(0, 0, i, i * 0.28, 0, angle, angle + Math.PI);
        g.stroke();
      }
    }
    rings(Math.PI);
    g.save();
    disc(0, 0, 235, "#e3a871");
    g.clip();
    const bands = ["#fff2c6", "#f5c285", "#deb38a", "#db916a", "#fff0c7"];
    for (let y = -234; y < 240;) {
      g.fillStyle = bands[Math.floor(rnd() * bands.length)];
      g.globalAlpha = 0.25 + rnd() * 0.4;
      g.beginPath();
      g.ellipse(0, y, 310, 24, 0, 0, Math.PI);
      g.fill();
      y += 1 + rnd() * 13;
    }
    g.globalAlpha = 1;
    const shade = g.createRadialGradient(-188, -158, 40, -157, -107, 405);
    shade.addColorStop(0, "#fff9d557");
    shade.addColorStop(0.45, "#fca06509");
    shade.addColorStop(0.85, "#191337d9");
    shade.addColorStop(1, "#070929");
    disc(0, 0, 235, shade);
    g.restore();
    rings(0);
    disc(517, -107, 13, "#eadac6");
    disc(-490, -161, 7, "#b3bbdb");
  });
  const pic = await tab.screenshot();
  await tab.close();
  return execFileSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-i",
      "pipe:0",
      "-vf",
      "zoompan=z='1+on*0.00045':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=288:s=1280x560:fps=24",
      "-pix_fmt",
      "yuv420p",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-movflags",
      "frag_keyframe+empty_moov",
      "-f",
      "mp4",
      "pipe:1",
    ],
    { input: pic, maxBuffer: 12000000 },
  );
};
