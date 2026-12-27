/* global DiveLessons */
// Render original classroom diagrams to WebP using the very same canvas the audience sees.
'use strict';
const { app, launch, publicContext } = require('./browser.cjs');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
/** Render exactly the requested model, without screenshots, labels, live data, or the rest of the page. */
async function draw(page, id, initial = false) {
  await page.goto(app + '#classroom/' + id);
  await page.waitForFunction(
    (id) => document.querySelector('.experiment-picker select')?.value === id,
    id,
  );
  const canvas = page.locator('.model-stage canvas');
  await canvas.waitFor({ state: 'visible', timeout: 18000 });
  const poses = {
    regulator: [],
    henry: ['1 half-time'],
    ears: ['Tube opens'],
    temperature: ['Locked piston'],
    boyle: ['2 ATA'],
    frames: ['Compare at water level'],
    lane: ['Tilt'],
    'sky-window': ['Trace the light'],
    'shell-view': ['Show the crossing'],
    'color-path': ['Show the return'],
    trim: ['Release the carrier'],
  };
  const start = { boyle: ['1 ATA'], henry: ['Start'], ears: ['At rest'] };
  for (const name of (initial ? start : poses)[id] || [])
    await page.getByRole('button', { name, exact: true }).first().click();
  const code = await canvas.evaluate(async (src, id) => {
    const w = 820,
      h = 450;
    Object.assign(src.parentElement.style, { width: w + 'px', height: h + 'px' });
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    let pixels;
    // Resizing clears the WebGL buffer. Wait for the first painted frame at the new size.
    for (let i = 0; i < 80; i++) {
      await new Promise((r) => requestAnimationFrame(r));
      if (src.width !== w || src.height !== h) continue;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(src, 0, 0, w, h);
      pixels = ctx.getImageData(0, 0, w, h).data;
      if (pixels.some((v, i) => i % 4 === 3 && v > 90)) break;
    }
    if (!pixels) throw Error('The model never reached the preview size.');
    let left = w,
      right = 0,
      top = h,
      bottom = 0;
    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] < 34) continue;
      const x = Math.floor(i / 4) % w,
        y = Math.floor(i / (4 * w));
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
    if (right - left < 10 || bottom - top < 10) throw Error('The diagram did not render.');
    const tint =
      {
        ears: '#65485c',
        boyle: '#134f68',
        temperature: '#564054',
        buoyancy: '#104d5b',
        basin: '#1f4b76',
        lane: '#285376',
        henry: '#234669',
        regulator: '#204862',
        'sky-window': '#214a71',
        'shell-view': '#394562',
        'color-path': '#234963',
        trim: '#165163',
      }[id] || '#19515d';
    const g = ctx.createRadialGradient(w * 0.47, h * 0.41, 0, w * 0.47, h * 0.43, w * 0.69);
    g.addColorStop(0, tint);
    g.addColorStop(0.77, '#0b2334');
    g.addColorStop(1, '#071927');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(164,231,255,.145)';
    for (let i = 16; i < w; i += 34)
      for (let j = 16; j < h; j += 34) {
        ctx.beginPath();
        ctx.arc(i, j, 1.35, 0, Math.PI * 2);
        ctx.fill();
      }
    const scale = Math.min((w * 0.81) / (right - left), (h * 0.78) / (bottom - top));
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      src,
      w * 0.5 - (left + right) * scale * 0.5,
      h * 0.543 - (top + bottom) * scale * 0.5,
      w * scale,
      h * scale,
    );
    return out.toDataURL('image/webp', 0.89);
  }, id);
  assert.match(code, /^data:image\/webp;base64,/);
  return Buffer.from(code.split(',')[1], 'base64');
}
async function main() {
  const dest = process.argv[2] && path.resolve(process.argv[2]);
  assert(
    dest && fs.realpathSync(dest) === dest && fs.statSync(dest).isDirectory(),
    'Choose an empty folder to review the results.',
  );
  assert.equal(fs.readdirSync(dest).length, 0, 'Choose an empty directory.');
  const browser = await launch();
  try {
    const context = await publicContext(browser, { viewport: { width: 1800, height: 1040 } });
    const page = await context.newPage();
    await page.goto(app + '#classroom');
    const ids = await page.evaluate(() => [...DS.experiments.experiments.keys()]);
    for (const id of ids) {
      assert.match(id, /^[a-z-]+$/);
      if (await page.evaluate((id) => Object.hasOwn(DiveLessons.predictions, id), id)) {
        const prompt = await draw(page, id, true);
        fs.writeFileSync(path.join(dest, 'demo-' + id + '-start.webp'), prompt, { flag: 'wx' });
        console.log(id + '-start', prompt.length);
        await page.goto(app + '#classroom');
        await page.locator('.demo-card').first().waitFor();
      }
      const out = await draw(page, id);
      fs.writeFileSync(path.join(dest, 'demo-' + id + '.webp'), out, { flag: 'wx' });
      console.log(id, out.length);
    }
    await context.close();
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
