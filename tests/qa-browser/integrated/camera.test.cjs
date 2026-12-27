/* global Outing */
// DS-T001/004/011/012/013/022. Exercise the public maps using actions available to a visitor.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixture, guide, fits, renderFrames, app } = require('./fixture.cjs');
const links = require('../../original-invitations.json');
const { files } = require('../../../dist/manifest.json');
const sites = new Map([
  ['juniper', 'The cliff'],
  ['trinidad', 'South Shore'],
  ['blue-hole', 'Descent line'],
]);

async function enter(t, site, mobile, options = {}) {
  const { page, calls } = await fixture(t, mobile ? 390 : 912, mobile ? 844 : 624, options);
  const scripts = [];
  page.on('request', (r) => {
    if (r.resourceType() === 'script') scripts.push(new URL(r.url()));
  });
  page.setDefaultTimeout(70_000);
  await page.goto(guide(site) + (mobile ? links[site].at(-1) : ''));
  await page.locator('#enter').waitFor();
  assert.ok(!calls.some((path) => /\.glb$/.test(path)));
  if (options.keyboard) {
    await page.waitForFunction(() => ['welcome-title', 'enter'].includes(document.activeElement.id));
    for (let i = 0; i < 12 && (await focus(page)) !== 'enter'; i++) await page.keyboard.press('Tab');
    assert.equal(await focus(page), 'enter');
    assert.ok(await page.evaluate(() => document.hasFocus()));
    await page.keyboard.press('Enter');
  } else await page.click('#enter');
  await page.locator('body.ready #move-view').waitFor();
  await page.waitForFunction(
    () => document.body.dataset.mode === 'explore' && document.querySelector('#gauge').textContent.trim(),
  );
  await renderFrames(page);
  for (const script of scripts) {
    const path = script.pathname.slice(new URL(app).pathname.length);
    assert.ok(files[path], path);
    assert.deepEqual(script.searchParams.getAll('ds'), [files[path].slice(0, 16)], path);
  }
  assert.equal(await page.locator('#map canvas[tabindex="0"]').count(), 1);
  return page;
}

async function state(page) {
  await renderFrames(page);
  return page.evaluate(() => {
    const needle = document.querySelector('#needle').style.transform;
    const match = /rotate\(([-+.e0-9]+)(deg|rad)\)/.exec(needle);
    const north = (Number(match[1]) * (match[2] === 'rad' ? 180 / Math.PI : 1) + 720) % 360;
    const pins = {};
    // Recover the projected dots. Text can be rearranged to avoid buttons.
    for (const [i, node] of [...document.querySelectorAll('#pins button')].entries()) {
      if (!node.clientWidth || getComputedStyle(node).visibility === 'hidden') continue;
      const css = node.style;
      const n = (prop) => parseFloat(css.getPropertyValue(prop)) || 0;
      const left = n('left'),
        top = n('top');
      if ('place' in node.dataset) {
        pins[i] = node.classList.contains('leader')
          ? [left + n('--px'), top + n('--py')]
          : [
              left + n('--anchor'),
              top + (node.classList.contains('below') ? -17 : node.offsetHeight + 17),
            ];
      } else {
        const offset = document.documentElement.dataset.site === 'trinidad' ? node.offsetHeight / 2 : 0;
        pins[i] = [left + n('--dx'), top + n('--dy') - offset];
      }
    }
    return { north, pins, text: document.querySelector('#gauge').textContent };
  });
}
const delta = (a, b) => ((b - a + 540) % 360) - 180;
const distance = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const common = (a, b) => Object.keys(a.pins).filter((i) => b.pins[i]);
function sameView(a, b) {
  assert.ok(Math.abs(delta(a.north, b.north)) < 0.05);
  const ids = common(a, b);
  assert.ok(ids.length >= 2, 'two matching features after restoring the view');
  for (const id of ids) assert.ok(distance(a.pins[id], b.pins[id]) < 2, 'dot returns to its feature');
}
function turned(a, b) {
  const angle = delta(a.north, b.north);
  assert.ok(angle > 14.7 && angle < 15.1, 'right step turns the compass about 15 degrees, got ' + angle);
  assert.ok(
    common(a, b).filter((i) => distance(a.pins[i], b.pins[i]) > 2).length >= 2,
    'two moving landmarks',
  );
}
function zoomed(a, b) {
  const ids = common(a, b);
  assert.ok(
    ids.some((i) =>
      ids.some(
        (j) =>
          distance(a.pins[i], a.pins[j]) > 20 &&
          distance(b.pins[i], b.pins[j]) > 1.06 * distance(a.pins[i], a.pins[j]),
      ),
    ),
    'landmarks spread apart on zoom',
  );
}

const action = (page, name) => page.locator('#map-actions button[aria-label^="' + name + '"]');
const tap = async (page, name) => {
  await action(page, name).tap({ timeout: 14_000 });
  await renderFrames(page);
};
const focus = (page) => page.evaluate(() => document.activeElement.id);
async function visibleControls(page) {
  await renderFrames(page);
  const issues = await page.evaluate(() => {
    const problems = [];
    const pad = document.querySelector('#map-actions');
    const rect = pad.getBoundingClientRect();
    const visible = (node) => node.offsetWidth && getComputedStyle(node).visibility !== 'hidden';
    function overlaps(a, b) {
      return (
        Math.min(a.right, b.right) > Math.max(a.left, b.left) + 1 &&
        Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 1
      );
    }
    for (const node of pad.querySelectorAll('button')) {
      const r = node.getBoundingClientRect();
      if (
        !visible(node) ||
        r.x < 0 ||
        r.y < 0 ||
        r.right > innerWidth + 1 ||
        r.bottom > innerHeight + 1 ||
        r.width < 32 ||
        r.height < 32 ||
        r.top < rect.top - 1 ||
        r.bottom > rect.bottom + 1 ||
        !node.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
      )
        problems.push('hidden or blocked ' + node.title);
    }
    const blockers =
      '#pins button,#gauge,#north,#scene-notes span,#angle-note,#pool-badge,#grounds-tools,#focus-tools,#rail span,#turn-center';
    for (const node of document.querySelectorAll(blockers)) {
      if (visible(node) && overlaps(rect, node.getBoundingClientRect()))
        problems.push('under controls ' + (node.id || node.textContent));
    }
    for (const label of document.querySelectorAll('#scene-notes span,#north')) {
      for (const item of document.querySelectorAll('#rail span,#gauge,#focus-tools,#grounds-tools')) {
        if (
          visible(label) &&
          visible(item) &&
          overlaps(label.getBoundingClientRect(), item.getBoundingClientRect())
        )
          problems.push('overlap ' + label.textContent + ' ' + item.textContent);
      }
    }
    for (const control of document.querySelectorAll('.top-left > button')) {
      if (!visible(control)) continue;
      const r = control.getBoundingClientRect();
      if (
        control.scrollHeight > control.clientHeight + 1 ||
        control.scrollWidth > control.clientWidth + 1
      )
        problems.push('cut off ' + control.id);
      for (const item of document.querySelectorAll(
        '.top-right > button,#map-actions:not([hidden]),#scene-notes span',
      )) {
        if (visible(item) && overlaps(r, item.getBoundingClientRect()))
          problems.push(control.id + ' overlaps ' + item.id);
      }
    }
    const pivot = document.querySelector('#turn-center');
    if (
      visible(pivot) &&
      overlaps(pivot.getBoundingClientRect(), document.querySelector('#gauge').getBoundingClientRect())
    )
      problems.push('target hidden by readout');
    return problems;
  });
  assert.deepEqual(issues, []);
  await fits(page);
}

async function plan(page) {
  const summary = await page.locator('#itinerary').textContent();
  assert.ok(summary.trim().length > 30);
  return summary.replace(/\s+/g, ' ');
}

for (const [site, place] of sites) {
  test(site + ' · invited student inspects and returns to a place with single taps', async (t) => {
    const page = await enter(t, site, true);
    const outing = await plan(page);
    assert.ok(outing.includes('Meeting ' + (site === 'blue-hole' ? 'blue' : site)));
    if (site === 'blue-hole') assert.match(outing, /Red and white dots.*Estimated positions and north/);
    await tap(page, 'Move view');
    await visibleControls(page);
    const first = await state(page);
    await tap(page, 'Move camera right around center');
    const right = await state(page);
    turned(first, right);
    await tap(page, 'Move camera left around center');
    sameView(first, await state(page));
    await tap(page, 'Zoom in');
    zoomed(first, await state(page));
    await tap(page, 'Zoom out');
    sameView(first, await state(page));
    await tap(page, 'Pan');
    assert.equal(await page.isVisible('#turn-center'), false);
    await tap(page, 'Pan left');
    const panned = await state(page);
    assert.ok(Math.abs(delta(first.north, panned.north)) < 0.05);
    assert.ok(common(first, panned).some((i) => distance(first.pins[i], panned.pins[i]) > 2));
    await tap(page, 'Restore view');
    sameView(first, await state(page));
    await tap(page, 'Close move controls');

    await page.setViewportSize({ width: 320, height: 568 });
    await page.tap('#book');
    await page.locator('#stops button').filter({ hasText: place }).first().tap();
    await page.tap('#fold');
    await tap(page, 'Move view');
    await visibleControls(page);
    assert.equal(await page.locator('#camera-pad small').innerText(), place);
    const origin = await state(page);
    await tap(page, 'Move camera right around center');
    await visibleControls(page);
    const other = await state(page);
    assert.ok(Math.abs(delta(origin.north, other.north) - 14.9) < 0.1);
    if (site === 'trinidad') {
      assert.match(origin.text, /Camera faces N ≈10°/);
      assert.match(other.text, /Camera faces N ≈355°/);
      assert.equal(await page.locator('#view-notice').textContent(), 'Camera faces ≈355°');
    }
    if (site === 'blue-hole') {
      assert.match(
        await page.locator('#map canvas').getAttribute('aria-label'),
        /Restore view returns to Descent line/,
      );
    }
    await page.setViewportSize({ width: 568, height: 320 });
    await visibleControls(page);
    await tap(page, 'Restore view');
    await visibleControls(page);
    assert.ok(Math.abs(delta(origin.north, (await state(page)).north)) < 0.05);
    await tap(page, 'Close move controls');
    if (site === 'blue-hole') {
      await page.tap('#cut');
      await tap(page, 'Move view');
      await visibleControls(page);
      assert.equal(await page.locator('#cave-limit').innerText(), 'Cave closed to entry');
      assert.ok(await page.isVisible('#relief-key'));
      assert.match(await page.locator('#relief-key').innerText(), /≈\d+°/);
      await tap(page, 'Restore view');
      assert.equal(await page.locator('#cut').getAttribute('aria-pressed'), 'true');
      await page.setViewportSize({ width: 360, height: 660 });
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '125%';
      });
      await visibleControls(page);
      await page.setViewportSize({ width: 320, height: 568 });
      await visibleControls(page);
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '';
      });
      await page.setViewportSize({ width: 568, height: 320 });
      await tap(page, 'Close move controls');
    }
    await page.tap('#measure');
    await tap(page, 'Move view');
    await visibleControls(page);
    await tap(page, 'Tilt down');
    await tap(page, 'Restore view');
    await visibleControls(page);
    assert.ok(await page.isVisible('#gauge'));
    assert.equal(await page.isVisible('#turn-center'), false);
    await page.keyboard.press('Escape');
    assert.equal(await focus(page), 'move-view');
    assert.equal(await page.locator('#measure').getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#measure').getAttribute('aria-pressed'), 'false');
    await page.locator('header [data-tab=dossier]').tap();
    await page.locator('#dossier').waitFor();
    if (site === 'blue-hole') assert.equal(await page.locator('#itinerary .atlas canvas').count(), 1);
    assert.equal(await plan(page), outing);
  });
}

for (const site of sites.keys()) {
  test(site + ' · keys, controls and ruler stay with the active map', async (t) => {
    const page = await enter(t, site, false, { keyboard: true });
    const canvas = page.locator('#map canvas[tabindex="0"]');
    // Traversing backward from a dismissed dialog can leave the document.
    // Enter from the welcome page, then test both directions inside the map.
    const onCanvas = () => canvas.evaluate((n) => n === document.activeElement && document.hasFocus());
    for (let i = 0; i < 50 && !(await onCanvas()); i++) await page.keyboard.press('Tab');
    assert.ok(await onCanvas(), 'reachable from the keyboard');
    assert.ok(await canvas.isVisible());
    assert.match(await canvas.getAttribute('aria-label'), /Shift.*arrows pan/);
    const first = await state(page);
    await page.keyboard.press('ArrowRight');
    const right = await state(page);
    turned(first, right);
    assert.match(await page.locator('#view-notice').textContent(), /^Camera faces ≈\d+°$/);
    await page.keyboard.press('ArrowLeft');
    sameView(first, await state(page));
    await page.keyboard.press('=');
    zoomed(first, await state(page));
    await page.keyboard.press('-');
    sameView(first, await state(page));
    await page.keyboard.press('Shift+ArrowUp');
    const panned = await state(page);
    assert.ok(Math.abs(delta(first.north, panned.north)) < 0.05);
    assert.ok(common(first, panned).some((i) => distance(first.pins[i], panned.pins[i]) > 3));
    await page.keyboard.press('Home');
    sameView(first, await state(page));
    await page.keyboard.press('Tab');
    assert.ok(await canvas.evaluate((node) => node !== document.activeElement));
    await page.keyboard.press('Shift+Tab');
    assert.ok(await onCanvas(), 'reverse Tab returns to the canvas');
    await page.click('#layers');
    await page.locator('#options').waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await focus(page), 'layers');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    assert.equal(await focus(page), 'move-view');
    await page.keyboard.press('Enter');
    await visibleControls(page);
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Turn');
    await page.keyboard.press('Escape');
    assert.equal(await focus(page), 'move-view');
    await page.locator('#measure').press('Enter');
    await page.keyboard.press('ArrowRight');
    await page.locator('#measure-cursor').waitFor();
    const cursor = page.locator('#measure-cursor');
    const x = (await cursor.boundingBox()).x;
    await page.keyboard.press('ArrowRight');
    assert.ok((await cursor.boundingBox()).x > x);
    const bearing = (await state(page)).north;
    assert.ok(Math.abs(delta(first.north, bearing)) < 0.05);
    const before = (await cursor.boundingBox()).x;
    await page.keyboard.press('Shift+ArrowRight');
    const fine = (await cursor.boundingBox()).x - before;
    assert.ok(fine > 0 && fine < 1.1);
    await page.keyboard.press('Enter');
    await renderFrames(page);
    const measured = await page.locator('#gauge').innerText();
    assert.ok(measured);
    await page.click('#move-view');
    await action(page, 'Move camera right around center').click();
    await action(page, 'Restore view').click();
    assert.equal(await page.locator('#measure').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#gauge').innerText(), measured);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#measure').getAttribute('aria-pressed'), 'false');
    await page.click('#dive');
    await page.locator('#swim-hud').waitFor();
    assert.equal(await page.locator('#vista canvas[tabindex="-1"]').count(), 1);
    assert.equal(await page.isVisible('#camera-pad'), false);
    assert.equal(await page.isVisible('#move-view'), false);
    await page.evaluate(() => (document.documentElement.style.fontSize = '112.5%'));
    await renderFrames(page);
    await page.keyboard.press('Escape');
    await page.locator('#cinema').waitFor({ state: 'hidden' });
    await page.locator('#map canvas[tabindex="0"]').waitFor();
    assert.equal(await page.locator('#map-actions').count(), 1);
    await page.click('#move-view');
    await renderFrames(page);
    assert.equal(await page.locator('#viewer.map-flow').count(), 1);
    await page.evaluate(() => (document.documentElement.style.fontSize = ''));
    await page.waitForFunction(() => !document.querySelector('#viewer').classList.contains('map-flow'));
    await canvas.evaluate((node) => {
      const gl = node.getContext('webgl2') || node.getContext('webgl');
      gl.getExtension('WEBGL_lose_context').loseContext();
    });
    await page
      .locator('#scene-status')
      .filter({ hasText: /3D is unavailable/ })
      .waitFor();
    assert.equal(await page.locator('#map-actions').count(), 0);
    if (site === 'blue-hole') {
      await page.click('#retry-graphics');
      await page.locator('body.ready #move-view').waitFor();
      assert.equal(await page.locator('#map-actions').count(), 1);
      const start = await state(page);
      await canvas.press('ArrowRight');
      turned(start, await state(page));
    }
    await page.locator('header [data-tab=dossier]').click();
    await page.locator('#dossier').waitFor();
    await plan(page);
  });
}

// DS-F61. A short Cutaway and a larger reading size can both put controls
// below the map. Crossing either boundary must leave the other one intact.
test('Blue Hole · a short Cutaway keeps the ruler when text and height change', async (t) => {
  const p = await enter(t, 'blue-hole', false);
  const height = (h) => p.setViewportSize({ width: 568, height: h });
  const scale = (pct) =>
    p.evaluate((s) => {
      document.documentElement.style.fontSize = s;
    }, pct);
  async function readingOrder(flow) {
    await p.waitForFunction(
      (expected) => document.querySelector('#viewer').classList.contains('map-flow') === expected,
      flow,
    );
    await renderFrames(p);
    assert.equal(await p.locator('#measure').getAttribute('aria-pressed'), 'true');
    assert.equal(await p.locator('#viewer.map-flow').count(), Number(flow));
    assert.equal(await p.innerText('#cave-limit'), 'Cave closed to entry');
  }
  await height(401);
  await p.click('#cut');
  await p.click('#measure');
  await readingOrder(false);
  await height(400);
  await readingOrder(true);
  await height(401);
  await readingOrder(false);
  await height(320);
  await readingOrder(true);
  await scale('125%');
  await readingOrder(true);
  await height(401);
  await readingOrder(true);
  await scale('');
  await readingOrder(false);
});

// DS-F48/51. The 800px guide used to translate the camera under a dismissing tap.
for (const site of ['juniper', 'trinidad']) {
  test(site + ' · a deliberate ruler leg survives an interrupted hold and pad dismissal', async (t) => {
    const p = await enter(t, site, true);
    await p.setViewportSize({ width: 800, height: 628 });
    await p.tap('#book');
    await p
      .locator('#stops button')
      .filter({ hasText: sites.get(site) })
      .first()
      .tap();
    await p.tap('#fold');
    await p.tap('#measure');
    await renderFrames(p);
    const box = await p.locator('#map').boundingBox();
    const tapAt = (x, y) => p.touchscreen.tap(Math.round(box.x + x), Math.round(box.y + y));
    const x = Math.round(box.width * 0.49),
      y = Math.round(box.height * 0.49);
    const dots = () =>
      p
        .locator('#tape circle')
        .evaluateAll((nodes) =>
          nodes.map((n) => [Number(n.getAttribute('cx')), Number(n.getAttribute('cy'))]),
        );
    await tapAt(x, y);
    await renderFrames(p);
    assert.match(await p.locator('#gauge').innerText(), /second point/);
    const anchored = async () =>
      assert.ok(distance((await dots())[0], [x, y]) < 1.5, 'the first mark stays fixed');
    await anchored();
    const canvas = p.locator('#map canvas');
    // Interrupted mouse presses have no hold timer. A key or a wheel must
    // retire the pick even if release lands on the same screen pixel.
    for (const kind of ['key', 'wheel']) {
      await p.mouse.move(box.x + x + 21, box.y + y + 16);
      await p.mouse.down();
      if (kind === 'key') await canvas.press('ArrowLeft');
      else await p.mouse.wheel(0, 96);
      await renderFrames(p);
      await p.mouse.up();
      await renderFrames(p);
      assert.match(await p.locator('#gauge').innerText(), /second point/);
      assert.equal(await p.locator('#tape .saved-leg').count(), 0);
      if (kind === 'wheel') {
        await canvas.press('Home');
        await renderFrames(p);
      }
      await anchored();
    }
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: box.x + x + 30, y: box.y + y + 10 }],
    });
    await p.locator('#move-view').press('Enter');
    // The hold timer fires at 550ms. Neither its callback nor the release may add a mark.
    await p.waitForTimeout(650);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
    await renderFrames(p);
    assert.equal(await p.locator('dialog[open]').count(), 0);
    assert.match(await p.locator('#gauge').innerText(), /second point/);
    assert.equal(await p.locator('#tape .saved-leg').count(), 0);
    await anchored();
    if (!(await p.isVisible('#camera-pad'))) await tap(p, 'Move view');
    await visibleControls(p);
    await anchored();
    await tapAt(x - 55, y + 20);
    await renderFrames(p);
    await anchored();
    assert.equal(await p.locator('#tape .saved-leg').count(), 1);
    assert.ok(distance((await dots())[1], [x - 55, y + 20]) < 1.5);
    const length = await p.locator('#gauge').innerText();
    assert.match(length, site === 'juniper' ? /Straight line/ : /Model span/);
    await tap(p, 'Move view');
    await tap(p, 'Tilt down');
    await tap(p, 'Restore view');
    await anchored();
    assert.equal(await p.locator('#gauge').innerText(), length);
    await tap(p, 'Close move controls');
    await p.tap('#spans');
    await p.getByRole('button', { name: 'Zoom to this point' }).tap();
    await tap(p, 'Move view');
    assert.equal(await p.locator('#camera-pad small').innerText(), 'Ruler point');
    await tap(p, 'Close move controls');
    await p.tap('#spans');
    await p.getByRole('button', { name: 'Clear all legs' }).tap();
    await p.keyboard.press('Escape');
    await tap(p, 'Move view');
    assert.notEqual(await p.locator('#camera-pad small').innerText(), 'Ruler point');
    assert.equal(await p.locator('#tape .saved-leg').count(), 0);
  });
}

// DS-F47/51. Human-scale controls in a narrow map, including the named depth endpoints.
test('blue-hole · adjust depth without dropping Move, then restore the scrubbed position', async (t) => {
  const p = await enter(t, 'blue-hole', true);
  await p.setViewportSize({ width: 320, height: 568 });
  await p.tap('#angle');
  await tap(p, 'Move view');
  await visibleControls(p);
  const range = p.locator('#focus');
  const before = await range.boundingBox();
  const read = async () => Number(await range.inputValue());
  const level = async (n) => {
    await renderFrames(p);
    assert.ok(Math.abs(n - (await read())) <= 1);
    assert.deepEqual(await range.boundingBox(), before, 'no jump at the pointer');
    assert.equal(await p.locator('#camera-pad small').innerText(), 'Depth setting');
  };
  const touch = async (id, n) => {
    const button = await p.locator(id).boundingBox();
    await p.touchscreen.tap(button.x + button.width / 2, button.y + button.height / 2);
    await level(n);
  };
  await touch('#floor', 100);
  await touch('#surface', 0);
  await tap(p, 'Pan');
  await tap(p, 'Pan right');
  await range.press('ArrowRight');
  await level(1);
  const cdp = await p.context().newCDPSession(p);
  for (const x of [0.09, 0.23, 0.37, 0.5]) {
    const pos = {
      x: Math.round(before.x + x * before.width),
      y: Math.round(before.y + before.height / 2),
    };
    await cdp.send('Input.dispatchTouchEvent', {
      type: x === 0.09 ? 'touchStart' : 'touchMove',
      touchPoints: [pos],
    });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  await level(50);
  const scrubbed = await state(p);
  await tap(p, 'Pan left');
  await tap(p, 'Zoom in');
  await tap(p, 'Restore view');
  await level(50);
  sameView(scrubbed, await state(p));
  await tap(p, 'Close move controls');
  await p.tap('#book');
  await p.tap('#grounds-guide');
  await p.locator('#grounds-view option[value=lots]').waitFor({ state: 'attached' });
  await p.selectOption('#grounds-view', 'lots');
  await tap(p, 'Move view');
  await tap(p, 'Move camera left around center');
  await visibleControls(p);
  assert.equal(await p.locator('#camera-pad small').innerText(), 'Street and parking');
  await tap(p, 'Restore view');
  assert.equal(await p.locator('#grounds-view').inputValue(), 'lots');
  await tap(p, 'Close move controls');
  await p.tap('#grounds-pool');
  assert.equal(await p.isVisible('#grounds-tools'), false);
});

test('trinidad · return to a chosen part of the lake after a wide pan', async (t) => {
  const p = await enter(t, 'trinidad', true);
  await p.setViewportSize({ width: 844, height: 490 });
  await p.tap('#lake-button');
  await p.tap('#pins [data-lake=dam]');
  await tap(p, 'Move view');
  await visibleControls(p);
  const dam = p.locator('#pins [data-lake=dam]');
  const selected = () => dam.evaluate((n) => n.classList.contains('active'));
  assert.equal(await selected(), true);
  const target = await state(p);
  await tap(p, 'Pan');
  await tap(p, 'Pan right');
  assert.equal(await selected(), false);
  assert.match(await p.locator('#camera-pad small').innerText(), /dam/i);
  await tap(p, 'Restore view');
  assert.equal(await selected(), true);
  const restored = await state(p);
  assert.ok(Math.abs(delta(target.north, restored.north)) < 0.05);
  const landmarks = common(target, restored);
  assert.ok(landmarks.length);
  for (const id of landmarks) assert.ok(distance(target.pins[id], restored.pins[id]) < 2);
  await tap(p, 'Close move controls');
  await p.tap('#lake-button');
  await p.locator('#viewer.lake-wide').waitFor({ state: 'hidden' });
  assert.equal(await p.locator('#lake-button').innerText(), 'Whole lake');
});

// The shortcut arrives after the destination was chosen but before its
// first animation frame. Let the old flight run out before checking ownership.
for (const [site, place] of sites) {
  test(site + ' · taking over a moving view still lets the guest return', async (t) => {
    const p = await enter(t, site, true, { options: { reducedMotion: 'no-preference' } });
    assert.equal(await p.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), false);
    const pool = site === 'blue-hole';
    if (pool) await p.tap('#angle');
    else await p.tap('#book');
    const start = await state(p);
    const initialDepth = pool && Number(await p.inputValue('#focus'));
    const target = pool
      ? p.locator('#floor')
      : p.locator('#stops button').filter({ hasText: place }).first();
    const accepted = await target.evaluate((node, pool) => {
      node.click();
      if (!pool) document.querySelector('#fold').click();
      const canvas = document.querySelector('#map canvas');
      canvas.focus();
      return !canvas.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
      );
    }, pool);
    assert.ok(accepted, 'the active camera took the shortcut');
    await p.waitForTimeout(850);
    const arrived = await state(p);
    assert.ok(
      Math.abs(delta(start.north, arrived.north) - 14.9) < 0.1,
      'earlier movement stayed cancelled',
    );
    if (pool) {
      assert.ok(initialDepth < 90);
      assert.equal(Number(await p.inputValue('#focus')), initialDepth);
    }
    await p.locator('#map canvas').press('Home');
    const destination = await state(p);
    assert.equal(
      await p.locator('#view-notice').textContent(),
      'View restored · ' + (pool ? 'Depth setting' : place),
    );
    if (pool) assert.equal(Number(await p.inputValue('#focus')), 100);
    else {
      // Absolute landmark views, independent of the shortcut. At South Shore
      // the interrupted angle and the requested one are only 0.56° apart.
      const trinidad = site === 'trinidad';
      const initial = trinidad ? 0.43 : 0.33;
      const expected = trinidad ? Math.atan2(54, 297) : Math.atan2(36, 74);
      assert.ok(
        Math.abs(delta(start.north, destination.north) - ((initial - expected) * 180) / Math.PI) < 0.05,
      );
      // The labels float above the terrain. Compare the same raised pin
      // after a second, uninterrupted selection via the shore guide.
      await p.tap('#overview');
      await p.tap('#book');
      await target.tap();
      await p.tap('#fold');
      await p.waitForTimeout(850);
      const reference = await state(p),
        id = trinidad ? 0 : 2;
      assert.ok(Math.abs(delta(destination.north, reference.north)) < 0.05);
      assert.ok(
        distance(destination.pins[id], reference.pins[id]) < 2,
        'same named point after an uninterrupted selection',
      );
    }
    await p.locator('header [data-tab=dossier]').tap();
    await p.locator('#dossier').waitFor();
    assert.equal(await p.isVisible('#map-actions'), false);
    assert.equal(await p.isVisible('#view-notice'), false);
  });
}

test('trinidad · a long press and right click on the whole lake never start a shore measurement', async (t) => {
  const p = await enter(t, 'trinidad', true);
  await p.tap('#lake-button');
  await p.locator('#viewer.lake-wide').waitFor();
  const cdp = await p.context().newCDPSession(p);
  const pos = await p.locator('#map canvas').evaluate((canvas) => {
    const box = canvas.getBoundingClientRect();
    for (const x of [0.5, 0.37, 0.66])
      for (const y of [0.5, 0.62, 0.44]) {
        const X = Math.floor(box.x + box.width * x),
          Y = Math.floor(box.y + box.height * y);
        if (document.elementFromPoint(X, Y) === canvas) return { x: X, y: Y };
      }
  });
  assert.ok(pos);
  const verify = async () => {
    await renderFrames(p);
    assert.equal(await p.locator('dialog[open]').count(), 0);
    assert.equal(await p.isVisible('#measure'), false);
    assert.equal(await p.getAttribute('#measure', 'aria-pressed'), 'false');
    assert.equal(await p.isVisible('#viewer.lake-wide'), true);
  };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pos] });
  await p.waitForTimeout(680);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  await verify();
  await p.mouse.click(pos.x, pos.y, { button: 'right' });
  await verify();
  await p.tap('#lake-button');
  await p.tap('#measure');
  assert.equal(await p.getAttribute('#measure', 'aria-pressed'), 'true');
});

// DS-F49. Mutate a response in this isolated origin only. A stale renderer must
// never claim it can drive the current controls. The invitation stays readable.
for (const site of sites.keys()) {
  test(site + ' · older renderer or missing camera cannot strand a guest', async (t) => {
    const { page } = await fixture(t, 390, 844, {
      allowed: (s) => /^Failed to load resource: net::ERR_BLOCKED_BY_CLIENT/.test(s),
    });
    page.setDefaultTimeout(55_000);
    const spring = site === 'blue-hole';
    const file = 'sites/' + site + (spring ? '/explore/controller.js' : '/src/scene.js');
    const renderer = require('node:fs').readFileSync(
      require('node:path').resolve(__dirname, '../../../dist', file),
      'utf8',
    );
    const previous = renderer.replace(
      spring ? 'mapControls:1' : 'createScene.mapControls = 1',
      spring ? 'mapControls:0' : 'createScene.mapControls = 0',
    );
    assert.notEqual(previous, renderer);
    let fault = 'incompatible',
      changed = 0,
      dropped = 0;
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === new URL(file, app).pathname && fault === 'incompatible') {
        changed += 1;
        return route.fulfill({ body: previous, contentType: 'text/javascript' });
      }
      if (url.pathname === new URL('core/camera.js', app).pathname && fault === 'missing') {
        dropped += 1;
        return route.abort('blockedbyclient');
      }
      return route.fallback();
    });
    for (const problem of ['incompatible', 'missing']) {
      // The same invitation on the same page only triggers hashchange.
      // Let the dashboard load its own camera before injecting a planner fault.
      fault = 'correct';
      await page.goto(app);
      fault = problem;
      await page.goto(guide(site) + links[site].at(-1));
      await page.click('#enter');
      await page
        .locator('#scene-status')
        .filter({ hasText: /3D is unavailable/ })
        .waitFor();
      assert.equal(await page.locator('#map-actions').count(), 0);
      // The text guide is already open in fallback mode.
      assert.ok((await page.locator('#stops button').count()) > 1);
      await page.locator('#stops button').first().click();
      await page.locator('#place').waitFor();
      await page.click('#back');
      await page.locator('header [data-tab=dossier]').click();
      await page.locator('#dossier').waitFor();
      const summary = await plan(page);
      assert.ok(summary.includes('Meeting ' + (spring ? 'blue' : site)));
      assert.match(summary, /Oct 1, 2027/);
      assert.match(summary, /\d+ ft/);
      if (spring) {
        fault = 'correct';
        await page.locator('header [data-tab=explore]').click();
        await page.click('#retry-graphics');
        await page.locator('body.ready #move-view').waitFor();
        assert.equal(await page.locator('#map-actions').count(), 1);
        const origin = await state(page);
        await page.locator('#map canvas').press('ArrowRight');
        turned(origin, await state(page));
        const detail = 'Red and white dots mark the two groups of floats. ';
        const ready = await plan(page);
        assert.ok(ready.includes(detail));
        assert.equal(ready.replace(detail, ''), summary.replace(detail, ''));
      }
    }
    assert.equal(changed, 1);
    assert.equal(dropped, 1);
  });
}

// The guide can still explore if only the optional ruler was from an older build.
for (const site of sites.keys()) {
  test(
    site + ' · an incompatible ruler leaves working map movement and a visible explanation',
    async (t) => {
      const { page } = await fixture(t, 770, 615);
      const spring = site === 'blue-hole';
      const file = spring ? '/explore/ruler.js' : '/src/world.js';
      let injected = 0;
      await page.route('**/*', (route) => {
        if (!new URL(route.request().url()).pathname.endsWith(file)) return route.fallback();
        injected++;
        const old = spring
          ? 'function createSpringRuler(){ throw Error("old spring ruler"); }'
          : 'globalThis.DiveWorld={mount(){ throw Error("old lake ruler"); }};';
        return route.fulfill({ body: old, contentType: 'text/javascript' });
      });
      await page.goto(guide(site));
      await page.click('#enter');
      await page.locator('body.ready #move-view').waitFor({ timeout: 65000 });
      assert.equal(injected, 1);
      assert.equal(await page.isVisible('#measure'), false);
      await page
        .locator('#gauge')
        .filter({ hasText: /Ruler unavailable/ })
        .waitFor();
      const start = await state(page);
      await page.locator('#map canvas').press('ArrowRight');
      turned(start, await state(page));
      if (site === 'trinidad') assert.match(await page.locator('#gauge').innerText(), /fictional/);
      if (spring) assert.equal(await page.isVisible('#cave-limit'), true);
    },
  );
}

for (const planOpen of [false, true]) {
  test(
    'blue-hole · late model follows the current chapter in ' + (planOpen ? 'Plan' : 'Explore'),
    async (t) => {
      const { page: p } = await fixture(t, 390, 844);
      p.setDefaultTimeout(70000);
      const held = Promise.withResolvers(),
        path = '/explore/blue-hole.glb';
      await p.route('**/*', async (route) => {
        if (new URL(route.request().url()).pathname.endsWith(path)) await held.promise;
        await route.fallback();
      });
      await p.goto(guide('blue-hole') + links['blue-hole'].at(-1));
      const request = p.waitForRequest((r) => new URL(r.url()).pathname.endsWith(path));
      let focusBefore;
      try {
        await p.click('#enter');
        await request;
        await p.locator('#stops button').filter({ hasText: 'Red frame' }).first().click();
        assert.equal(await p.innerText('#place'), 'Red frame');
        assert.equal(await p.isVisible('#move-view'), false);
        await p.click('#next');
        assert.equal(await p.innerText('#place'), 'White frame');
        assert.equal(await focus(p), 'guide-heading');
        if (planOpen) {
          await p.locator('header [data-tab=dossier]').click();
          assert.equal(await p.isVisible('#dossier'), true);
        }
        focusBefore = await p.evaluateHandle(() => document.activeElement);
      } finally {
        held.resolve();
      }
      await p.locator('body.ready #move-view').waitFor({ state: 'attached' });
      assert.equal(await focusBefore.evaluate((n) => n === document.activeElement), true);
      if (planOpen) {
        assert.equal(await p.isVisible('#dossier'), true);
        await p.click('#open-world');
      } else await p.click('#fold');
      await p.click('#move-view');
      assert.equal(await p.locator('#camera-pad small').innerText(), 'White frame');
      const read = await p.inputValue('#focus');
      assert.ok(+read > 5);
      await p.locator('#map-actions button[aria-label*="right around"]').click();
      await p.locator('#map-actions button[aria-label^="Restore"]').click();
      assert.equal(await p.inputValue('#focus'), read);
      if (planOpen) {
        await p.keyboard.press('Escape');
        await p.click('#help');
        await p.locator('#modal[open]').waitFor();
        const help = await p.innerText('#modal');
        const button = await focus(p);
        await p
          .locator('#map canvas')
          .evaluate((n) =>
            (n.getContext('webgl2') || n.getContext('webgl'))
              .getExtension('WEBGL_lose_context')
              .loseContext(),
          );
        await p
          .locator('#scene-status')
          .filter({ hasText: /3D is unavailable/ })
          .waitFor();
        assert.equal(await p.isVisible('#modal'), true);
        assert.equal(await p.innerText('#modal'), help);
        assert.equal(await focus(p), button);
      }
    },
  );
}
// DS-T012. Two visible points on the captured rock. A hole in the mesh cannot
// silently serve as an endpoint. Move the view and compare actual marks.
test('blue-hole · two deliberate points on rock remain attached through a camera change', async (t) => {
  const p = await enter(t, 'blue-hole', true);
  await p.setViewportSize({ width: 800, height: 628 });
  await p.tap('#layers');
  await p.uncheck('#fill');
  await p.tap('#map-tab');
  await p.uncheck('#labels');
  await p.uncheck('#depth-lines');
  await p.tap('#close-options');
  await p.tap('#measure');
  await renderFrames(p);
  const canvas = p.locator('#map canvas');
  const box = await canvas.boundingBox();
  const at = (x, y) => [Math.round(box.x + x * box.width), Math.round(box.y + y * box.height)];
  const a = at(0.35, 0.28),
    b = at(0.57, 0.54);
  const dots = () =>
    p
      .locator('#tape circle')
      .evaluateAll((nodes) =>
        nodes.map((n) => [Number(n.getAttribute('cx')), Number(n.getAttribute('cy'))]),
      );
  const line = () => p.locator('#gauge').innerText();
  const pinned = async () => {
    const positions = await dots();
    assert.equal(positions.length, 2);
    for (const [i, point] of [a, b].entries()) {
      assert.ok(distance(positions[i], [point[0] - box.x, point[1] - box.y]) < 1.5);
    }
  };
  await p.touchscreen.tap(...at(0.4, 0.31));
  assert.match(await line(), /Pick gold rock/);
  assert.equal((await dots()).length, 0);
  await p.touchscreen.tap(...a);
  assert.match(await line(), /Pick the other end/);
  await p.mouse.move(...b);
  await p.mouse.down();
  await canvas.press('ArrowLeft');
  await p.mouse.up();
  assert.equal((await dots()).length, 1);
  await p.touchscreen.tap(...b);
  const span = await line();
  assert.match(span, /Leg 1.*Approx. bearing/);
  await pinned();
  const first = await dots();
  await tap(p, 'Move view');
  await tap(p, 'Tilt down');
  const second = await dots();
  assert.equal(second.length, 2);
  assert.ok(second.some((v, i) => distance(v, first[i]) > 2));
  await tap(p, 'Restore view');
  assert.equal(await line(), span);
  await pinned();
  assert.equal(await p.isChecked('#fill'), false);
  assert.equal(await p.isChecked('#labels'), false);
  assert.equal(await p.locator('#cave-limit').innerText(), 'Cave closed to entry');
  await tap(p, 'Close move controls');
  await p.tap('#spans');
  await p.locator('#modal').waitFor();
  assert.match(await p.innerText('#modal'), /Leg 1/);
  assert.match(await p.innerText('#modal'), /round up to whole cycles/);
  // Compare the displayed span with an estimate just above seven cycles.
  const feet = Number(/Leg 1 · ≈([\d.]+) ft/.exec(await p.innerText('#leg-details'))[1]);
  assert.ok(feet > 10);
  await p.getByLabel(/Distance per kick cycle/).fill((feet / 7.2).toFixed(3));
  assert.match(await p.innerText('#leg-details'), /≈8 kick cycles/);
  await canvas.evaluate((n) =>
    (n.getContext('webgl2') || n.getContext('webgl')).getExtension('WEBGL_lose_context').loseContext(),
  );
  await p
    .locator('#scene-status')
    .filter({ hasText: /3D is unavailable/ })
    .waitFor();
  assert.equal(await p.isVisible('#modal'), false);
  assert.doesNotMatch(await p.textContent('#modal'), /Leg 1/);
  assert.equal(await p.textContent('#gauge'), '');
  assert.equal((await dots()).length, 0);
  assert.equal(await focus(p), 'retry-graphics');
});
// DS-F51. Select an endpoint, then spill beyond the 24-leg display limit.
for (const site of ['juniper', 'trinidad']) {
  test(
    site + ' · the restore target follows removal, layer changes and oldest-leg retirement',
    async (t) => {
      const p = await enter(t, site, false);
      const place = sites.get(site);
      const overview = await state(p);
      await p.click('#book');
      await p.locator('#stops button').filter({ hasText: place }).first().click();
      await p.click('#fold');
      await p.click('#measure');
      await renderFrames(p);
      const canvas = p.locator('#map canvas');
      const box = await canvas.boundingBox();
      const pick = (x, y) =>
        p.mouse.click(Math.round(box.x + box.width * x), Math.round(box.y + box.height * y));
      const mark = () => p.locator('#tape .saved-leg').count();
      const zoom = async () => {
        await p.click('#spans');
        await p.getByRole('button', { name: 'Zoom to this point' }).click();
        await renderFrames(p);
      };
      const restoredPoint = async (expected) => {
        await p.click('#move-view');
        assert.equal((await p.locator('#camera-pad small').innerText()) === 'Ruler point', expected);
        await p.keyboard.press('Escape');
      };
      await pick(0.49, 0.49);
      await zoom();
      await restoredPoint(true);
      await p.click('#restart-measure');
      await restoredPoint(false);
      await canvas.press('Home');
      // The ruler deliberately hides pins. Compare their anchors after Done.
      await p.click('#measure');
      sameView(overview, await state(p));
      await p.click('#measure');
      assert.equal(await mark(), 0);
      await pick(0.49, 0.49);
      await pick(0.43, 0.53);
      assert.equal(await mark(), 1);
      await zoom();
      await restoredPoint(true);
      for (let i = 0; i < 24; i++) {
        await pick(0.485, 0.48);
        await pick(0.55, 0.53);
        if (i === 22) {
          assert.equal(await mark(), 24);
          await restoredPoint(true);
        }
      }
      assert.equal(await mark(), 24);
      await restoredPoint(false);
      await zoom();
      await restoredPoint(true);
      await p.click('#layers');
      await p.click('#map-tab');
      await p.uncheck(site === 'juniper' ? '#layer-wreck' : '#layer-snag');
      await p.click('#close-options');
      assert.equal(await mark(), 0);
      assert.equal(await p.locator('#measure').getAttribute('aria-pressed'), 'false');
      await restoredPoint(false);
    },
  );
}

// The model ruler and the proposed plan may use different units. Show which
// number belongs to each and keep the timed outing intact until acceptance.
async function reviewedLeg(t, site, metricMap = false) {
  const { page: p } = await fixture(t, 912, 680);
  p.setDefaultTimeout(70_000);
  await require('./plan.cjs').prepare(p, site, { invited: true });
  const lake = site === 'juniper';
  if (metricMap) {
    if (!(await p.isVisible('#display-units'))) await p.click('#settings summary');
    await p.click('#display-units');
    assert.equal(await p.getAttribute('#display-units', 'aria-checked'), 'true');
    if (await p.isVisible('#display-units')) await p.click('#settings summary');
  }
  await p.selectOption('#units', metricMap ? 'US' : 'SI');
  const depth = p.locator('#depth');
  const before = await depth.inputValue();
  const snapshot = await plan(p);
  await p.click('#open-world');
  await p.locator('body.ready #measure').waitFor();
  await p.click('#measure');
  await renderFrames(p);
  const box = await p.locator('#map canvas').boundingBox();
  const mark = (x, y) =>
    p.mouse.click(Math.round(box.x + x * box.width), Math.round(box.y + y * box.height));
  const angle = async () => p.locator('#needle').evaluate((n) => n.style.transform);
  const initial = await angle();
  if (lake) {
    await mark(0.44, 0.56);
    await mark(0.58, 0.58);
  } else {
    await mark(0.45, 0.48);
    await mark(0.54, 0.52);
  }
  const reading = () => p.locator('#gauge').innerText();
  const course = (text) => Number(/(\d+)° out/.exec(text)[1]);
  const original = await reading();
  assert.match(original, /back true/);
  await p.click('#spans');
  const modal = p.locator('#modal');
  const point = (metricMap ? /Last point · ([\d.]+ m deep)/ : /Last point · ([\d.]+ ft deep)/).exec(
    await modal.innerText(),
  )[1];
  assert.match(await modal.innerText(), /nearest whole cycle/);
  await modal.getByLabel(/Distance per kick cycle/).fill('6');
  await modal.getByLabel(/Add to true course/).fill('-45');
  await modal.getByRole('button', { name: 'Update courses' }).click();
  await p.keyboard.press('Escape');
  const adjusted = await reading();
  assert.match(adjusted, /back adjusted/);
  assert.equal(course(adjusted), (course(original) + 315) % 360);
  assert.equal(await angle(), initial);
  return { p, modal, point, depth, before, snapshot, lake };
}

for (const site of ['juniper', 'trinidad']) {
  test(site + ' · an over-limit point explains why it cannot replace the draft', async (t) => {
    const { p, lake, depth, modal, before, snapshot } = await reviewedLeg(t, site);
    await p.locator('header [data-tab=dossier]').click();
    await p.locator('#bed-limit').waitFor();
    await p.click('#open-world');
    if (!lake) {
      await p.click('#layers');
      await p.locator('#pool').press('End');
      await p.click('#close-options');
      assert.equal(Number(await p.inputValue('#pool')), 6190);
    }
    await p.click('#measure');
    await renderFrames(p);
    const box = await p.locator('#map canvas').boundingBox();
    const [x, y] = lake ? [0.8, 0.7] : [0.543, 0.1175];
    await p.mouse.click(Math.round(box.x + box.width * x), Math.round(box.y + box.height * y));
    const gauge = await p.innerText('#gauge');
    assert.ok(Number(/([\d.]+) ft deep/.exec(gauge)?.[1]) > 60, gauge);
    await p.click('#spans');
    const explanation = await modal.innerText();
    assert.doesNotMatch(explanation, /Open Plan/);
    assert.match(explanation, /exceeds the plan limit of 60 ft \(18\.288 m\)/);
    await p.keyboard.press('Escape');
    await p.locator('header [data-tab=dossier]').click();
    assert.equal(await p.isVisible('#bed-limit'), false);
    assert.equal(await depth.inputValue(), before);
    assert.equal(await plan(p), snapshot);
  });

  test(site + ' · losing graphics retires the active ruler before a second guest', async (t) => {
    const { p } = await reviewedLeg(t, site);
    const map = p.locator('#map canvas');
    await map.press('ArrowRight');
    const stale = () =>
      p.evaluate(() => ({
        gauge: document.querySelector('#gauge').textContent,
        dialog: !!document.querySelector('#leg-details'),
        legs: document.querySelectorAll('#tape .saved-leg').length,
        active: document.querySelector('#stage').classList.contains('measuring'),
        action: !document.querySelector('#bed-limit').hidden,
        tape: document.querySelector('#tape')?.getBoundingClientRect().width > 0,
        cursor: document.querySelector('#measure-cursor')?.getBoundingClientRect().width > 0,
      }));
    assert.equal((await stale()).legs, 1);
    assert.equal((await stale()).active, true);
    assert.ok((await stale()).cursor);
    if (site === 'trinidad') await p.click('#spans');
    await map.evaluate((n) =>
      (n.getContext('webgl2') || n.getContext('webgl')).getExtension('WEBGL_lose_context').loseContext(),
    );
    await p
      .locator('#scene-status')
      .filter({ hasText: /3D is unavailable/ })
      .waitFor();
    const lost = await stale();
    const accepted = p.waitForEvent('dialog').then((d) => d.accept());
    await p.evaluate((h) => {
      location.hash = h;
    }, links[site][1]);
    await accepted;
    await p.locator('#arrival').waitFor();
    await p.click('#enter');
    await p.waitForFunction(
      () => document.body.dataset.mode === 'explore' && !document.querySelector('#welcome').open,
    );
    const replaced = await stale();
    const blank = {
      gauge: '',
      dialog: false,
      legs: 0,
      active: false,
      action: false,
      tape: false,
      cursor: false,
    };
    assert.deepEqual({ lost, replaced }, { lost: blank, replaced: blank });
  });

  test(site + ' · metric map to feet draft preserves the received outing', async (t) => {
    const { p, point, depth, before, snapshot } = await reviewedLeg(t, site, true);
    await p.locator('header [data-tab=dossier]').click();
    const action = p.locator('#bed-limit');
    await action.waitFor();
    assert.equal(
      await action.innerText(),
      'Map · Leg 1 end · About ' + point + ' · Review draft limit in ft',
    );
    const timed = await p.innerText('#draft-swim');
    for (const apply of [false, true]) {
      const response = p.waitForEvent('dialog').then(async (dialog) => {
        const message = dialog.message();
        if (apply) await dialog.accept();
        else await dialog.dismiss();
        return message;
      });
      await action.click();
      const message = await response;
      assert.ok(message.includes(point));
      const edit = /Set the draft depth limit to ([\d.]+) ft\?/.exec(message)[1];
      // The two independent one-decimal displays allow 0.05 m + 0.05 ft.
      assert.ok(Math.abs(parseFloat(edit) * 0.3048 - parseFloat(point)) <= 0.06525);
      assert.notEqual(edit, before);
      assert.equal(await depth.inputValue(), apply ? edit : before);
      assert.equal(await p.inputValue('#duration'), '30');
      if (apply) assert.match(await p.innerText('#draft-swim'), /Timing removed/);
      else assert.equal(await p.innerText('#draft-swim'), timed);
      assert.equal(await plan(p), snapshot);
    }
  });

  test(site + ' · review a leg endpoint before transferring depth to the draft', async (t) => {
    const { p, modal, point, depth, before, snapshot, lake } = await reviewedLeg(t, site);
    await p.locator('header [data-tab=dossier]').click();
    const action = p.locator('#bed-limit');
    await action.waitFor();
    assert.equal(
      await action.innerText(),
      'Map · Leg 1 end · About ' + point + ' · Review draft limit in m',
    );
    await p.setViewportSize({ width: 320, height: 568 });
    await action.scrollIntoViewIfNeeded();
    await fits(p);
    const timed = () => p.innerText('#draft-swim');
    const duration = () => p.inputValue('#duration');
    const original = await timed();
    assert.match(original, /Proposed swim · 30 min/);
    assert.equal(await duration(), '30');
    const choose = async (accept) => {
      const response = p.waitForEvent('dialog').then(async (d) => {
        const msg = d.message();
        if (accept) await d.accept();
        else await d.dismiss();
        return msg;
      });
      await action.click();
      return response;
    };
    const declined = await choose(false);
    assert.ok(declined.includes(point));
    assert.match(
      declined,
      /timed swim pairs each depth with a time.*removes the swim.*Total duration stays/,
    );
    assert.equal(declined.startsWith('This depth is illustrative.'), !lake);
    assert.equal(await depth.inputValue(), before);
    assert.equal(await timed(), original);
    assert.equal(await duration(), '30');
    const accepted = await choose(true);
    assert.match(await timed(), /Timing removed/);
    assert.equal(await duration(), '30');
    assert.equal(accepted, declined);
    const edit = /Set the draft depth limit to ([\d.]+) m\?/.exec(accepted)[1];
    assert.equal(await depth.inputValue(), edit);
    assert.ok(Math.abs(Number(edit) / 0.3048 - parseFloat(point)) <= 0.051);
    assert.notEqual(edit, before);
    assert.equal(await focus(p), 'depth');
    assert.equal(await plan(p), snapshot);
    assert.doesNotMatch(await choose(false), /timed swim/);

    // A guest who keeps the draft keeps their measurements too. An accepted
    // second visit to the same lake must start with its own blank ruler.
    // Keep the original v2 link in the graphics-loss case. This visit must
    // also be distinguishable by a guest reading only the meeting details.
    const other = await p.evaluate((hash) => {
      const invitation = Outing.decode(hash);
      return Outing.encode({ ...invitation, date: '2027-10-15', meet: 'Second group dock' });
    }, links[site][1]);
    const first = 'Meeting ' + site;
    assert.ok(snapshot.includes(first));
    assert.match(snapshot, /Oct 1, 2027/i);
    const advance = async (accept) => {
      const ask = p.waitForEvent('dialog', { timeout: 8000 }).then(async (dialog) => {
        const msg = dialog.message();
        if (accept) await dialog.accept();
        else await dialog.dismiss();
        assert.match(msg, /unsaved plan/);
      });
      await p.evaluate((link) => {
        location.hash = link;
      }, other);
      await ask;
    };
    await advance(false);
    assert.equal(await plan(p), snapshot);
    assert.equal(await action.isVisible(), true);
    assert.equal(await depth.inputValue(), edit);
    assert.equal(await p.locator('#tape .saved-leg').count(), 1);
    await advance(true);
    await p.locator('#arrival').waitFor();
    assert.match(await p.innerText('#arrival'), /Second group dock/);
    await p.click('#visit');
    const replacement = await plan(p);
    assert.ok(replacement.includes('Second group dock') && !replacement.includes(first));
    assert.match(replacement, /Oct 15, 2027/i);
    assert.doesNotMatch(replacement, /Oct 1, 2027/i);
    await p.click('#settings summary');
    await p.click('#pro');
    await p.locator('[data-tab=plan]').first().click();
    const offered = await action.evaluate((n) => !n.hidden);
    assert.equal(await action.textContent(), '');
    const oldLegs = await p.locator('#tape .saved-leg').count();
    await p.click('#open-world');
    await p.click('#measure');
    await p.click('#spans');
    const correction = Number(await modal.getByLabel(/Add to true course/).inputValue());
    const stride = Number(await modal.getByLabel(/Distance per kick cycle/).inputValue());
    const metric = (await p.locator('#display-units').evaluate((n) => n.value)) === 'SI';
    assert.deepEqual(
      { offered, oldLegs, correction, stride },
      { offered: false, oldLegs: 0, correction: 0, stride: metric ? 1.3716 : 4.5 },
    );
  });
}

// DS-F60. A larger default font changes the space needed for the labels, even
// on desktop. Use the strip beside the touch surface to scroll past the model.
async function inView(p, selector) {
  const r = await p.locator(selector).boundingBox();
  const { width, height } = p.viewportSize();
  assert.ok(
    r && r.x >= -1 && r.y >= -1 && r.x + r.width <= width + 1 && r.y + r.height <= height + 1,
    selector + ' ' + JSON.stringify(r),
  );
}
async function tapLabel(p, selector) {
  await inView(p, selector);
  // A real touch on a label dismisses Move without sampling the hidden bed.
  const current = () =>
    p.evaluate(() => [
      document.querySelector('#gauge').innerText,
      document.querySelector('#tape').innerHTML,
    ]);
  const before = await current();
  const [x, y, hit] = await p.locator(selector).evaluate((n) => {
    const rect = n.getBoundingClientRect();
    const x = Math.round(rect.x + rect.width / 2),
      y = Math.round(rect.y + rect.height / 2);
    return [x, y, n.contains(document.elementFromPoint(x, y))];
  });
  await p.touchscreen.tap(x, y);
  await renderFrames(p);
  assert.deepEqual(await current(), before);
  assert.equal(await p.isVisible('#camera-pad'), false);
  assert.ok(hit, selector + ' should receive the tap');
}
// A depth label sits over rock in Cutaway. Tap numbers and exposed space
// separately so the rail cannot become an invisible wall over the model.
test('blue-hole · cutaway depths and open rock have separate touch targets', async (t) => {
  const p = await enter(t, 'blue-hole', true);
  await p.setViewportSize({ width: 844, height: 720 });
  await p.tap('#cut');
  if ((await p.getAttribute('#angle', 'data-side')) !== '1') await p.tap('#angle');
  await p.locator('#angle[data-side="1"]').waitFor();
  await p.tap('#measure');
  for (const size of [100, 200]) {
    await p.evaluate((s) => (document.documentElement.style.fontSize = s + '%'), size);
    await p.waitForFunction(
      (s) => document.querySelector('#viewer').classList.contains('map-flow') === s > 100,
      size,
    );
    for (const mark of [30, 60]) {
      await tap(p, 'Move view');
      await renderFrames(p);
      await tapLabel(p, '#rail span:visible:has-text("≈' + mark + ' ft")');
    }
    const gap = await p.locator('#rail span:visible').evaluateAll((labels) => {
      const [a, b] = labels
        .filter((n) => /30|60/.test(n.innerText))
        .map((n) => n.getBoundingClientRect());
      const x = Math.round(a.x + a.width / 2),
        y = Math.round((a.bottom + b.top) / 2);
      return [x, y, document.elementFromPoint(x, y) === document.querySelector('#map canvas')];
    });
    assert.ok(gap[2]);
    await p.touchscreen.tap(gap[0], gap[1]);
    await renderFrames(p);
    assert.match(await p.innerText('#gauge'), /pick unstriped gold rock|Pick the other end|Leg \d/);
  }
});
// DS-F60. At 200% the right-aligned numbers used to lose up to 41 pixels.
// A live tap alone could pass while all three depths looked like zero.
async function depths(p, expected) {
  await renderFrames(p);
  const { issues, text, heights, concealed } = await p.evaluate(() => {
    const rail = document.querySelector('#rail').getBoundingClientRect();
    const visible = (n) => n.getClientRects().length && getComputedStyle(n).visibility === 'visible';
    const mask = [
      ...document.querySelectorAll(
        '#scene-notes span,#gauge,#north,#camera-pad,#pins button,#move-cue,#turn-center,#stage .controls button',
      ),
    ]
      .filter(visible)
      .map((n) => n.getBoundingClientRect());
    const orbit = document.querySelector('#pins').getBoundingClientRect();
    for (const pin of [...document.querySelectorAll('#pins button.leader')].filter(visible)) {
      const x = orbit.left + parseFloat(pin.style.left) + parseFloat(pin.style.getPropertyValue('--px'));
      const y = orbit.top + parseFloat(pin.style.top) + parseFloat(pin.style.getPropertyValue('--py'));
      mask.push(new DOMRect(x - 6, y - 6, 12, 12));
    }
    const text = [],
      issues = [],
      heights = [],
      concealed = [];
    for (const n of document.querySelectorAll('#rail span')) {
      const r = n.getBoundingClientRect();
      const x = r.x + r.width / 2,
        y = r.y + r.height / 2;
      if (!visible(n)) {
        if (r.width && r.height) {
          const hit = document.elementFromPoint(x, y);
          if (hit === n) issues.push(['hidden mark still active', n.textContent]);
          concealed.push([n.textContent, hit?.closest('button,span')?.id]);
        }
        continue;
      }
      text.push(n.textContent);
      if (
        r.left < rail.left ||
        r.top < rail.top ||
        r.right > rail.right ||
        r.bottom > rail.bottom ||
        n.scrollWidth > n.clientWidth + 1
      )
        issues.push(['clipped', n.textContent, Math.round(r.left - rail.left)]);
      if (
        mask.some(
          (m) =>
            m.width &&
            m.height &&
            r.left < m.right &&
            r.right > m.left &&
            r.top < m.bottom &&
            r.bottom > m.top,
        )
      )
        issues.push(['overlap', n.textContent]);
      if (heights.length && y - rail.top <= heights.at(-1)) issues.push(['depth order', text.slice()]);
      heights.push(y - rail.top);
      mask.push(r);
    }
    return { issues, text, heights, concealed };
  });
  assert.deepEqual(issues, []);
  if (expected) assert.deepEqual(text, expected);
  return { heights, text, concealed };
}
test('blue-hole · read full cutaway ticks on a narrow phone', async (t) => {
  const p = await enter(t, 'blue-hole', true);
  await p.setViewportSize({ width: 320, height: 568 });
  await p.tap('#cut');
  if ((await p.getAttribute('#angle', 'data-side')) !== '1') await p.tap('#angle');
  await p.locator('#angle[data-side="1"]').waitFor();
  const scale = async (size) => {
    await p.evaluate((s) => (document.documentElement.style.fontSize = s + '%'), size);
    await p.waitForFunction(
      (s) => document.querySelector('#viewer').classList.contains('map-flow') === s > 100,
      size,
    );
    await renderFrames(p);
  };
  await scale(200);
  await p.tap('#measure');
  const feet = ['0 ft', '≈30 ft', '≈60 ft'];
  const base = await depths(p, feet);
  const sameHeight = (a, b) => {
    assert.equal(a.length, b.length);
    a.forEach((y, i) => assert.ok(Math.abs(y - b[i]) < 1));
  };
  for (const [system, names] of [
    ['US', feet],
    ['SI', ['0 m', '≈10 m', '≈20 m']],
    ['US', feet],
  ]) {
    if ((await p.locator('#display-units').evaluate((n) => n.value)) !== system) {
      await p.tap('#settings summary');
      await p.tap('#display-units');
      if (await p.isVisible('#display-units')) await p.tap('#settings summary');
    }
    const { heights } = await depths(p, names);
    if (system === 'SI') {
      // 10 m and 20 m are deeper than 30 and 60 ft in this projection.
      assert.ok(Math.abs(heights[0] - base.heights[0]) < 1);
      for (const i of [1, 2]) assert.ok(heights[i] - base.heights[i] > 4);
    } else sameHeight(heights, base.heights);
    for (const size of [100, 112.5, 125, 200]) {
      await scale(size);
      const marks = await depths(p, size === 100 ? names.slice(0, 2) : names);
      if (size > 100) sameHeight(marks.heights, heights);
      else assert.deepEqual(marks.concealed, [[names[2], 'north']]);
    }
    for (const name of names) {
      await tap(p, 'Move view');
      sameHeight((await depths(p, names)).heights, heights);
      await tapLabel(p, '#rail span:visible:text-is("' + name + '")');
    }
  }
  // A keyboard cursor and the selected terrain point can both cross a
  // depth label. The optional label returns when that space clears.
  const map = p.locator('#map canvas');
  await map.evaluate((n) => n.scrollIntoView({ block: 'center' }));
  await map.focus();
  assert.match(await map.getAttribute('aria-label'), /floor can be deeper than the last mark/);
  const step = async (name, count) => {
    for (let i = 0; i < count; i++) await p.keyboard.press(name);
  };
  const endpoints = () =>
    p.locator('#tape circle').evaluateAll((nodes) => nodes.map((n) => Number(n.getAttribute('cx'))));
  const exposed = async (sel) => {
    await map.evaluate((n) => n.scrollIntoView({ block: 'center' }));
    await renderFrames(p);
    const point = await p
      .locator(sel)
      .first()
      .evaluate((n) => {
        const r = n.getBoundingClientRect();
        return (
          document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) ===
          document.querySelector('#map canvas')
        );
      });
    assert.ok(point, sel);
    await depths(p, [feet[0], feet[2]]);
  };
  await step('ArrowLeft', 9);
  await step('ArrowUp', 2);
  await exposed('#measure-cursor');
  await p.keyboard.press('Enter');
  assert.match(await p.innerText('#gauge'), /Below water ≈28\.9 ft · Pick the other end/);
  const [picked] = await endpoints();
  await step('ArrowRight', 11);
  await exposed('#tape circle');
  await tap(p, 'Move view');
  await tap(p, 'Pan');
  await tap(p, 'Pan left');
  const [shifted] = await endpoints();
  assert.ok(shifted > picked + 20);
  await exposed('#tape circle');
  await tap(p, 'Restore view');
  assert.ok(Math.abs((await endpoints())[0] - picked) < 1);
  await exposed('#tape circle');
  await tap(p, 'Close move controls');
  await p.tap('#restart-measure');
  await depths(p, feet);
  // The side-view warning must win over a projected depth behind it.
  await scale(100);
  await tap(p, 'Move view');
  await tap(p, 'Pan');
  await tap(p, 'Pan down');
  await tap(p, 'Pan down');
  const low = await depths(p, feet.slice(1));
  assert.deepEqual(low.concealed, [[feet[0], 'cave-limit']]);
  await tap(p, 'Pan up');
  await tap(p, 'Pan up');
  await depths(p, feet.slice(0, 2));
  await tap(p, 'Restore view');
  await tap(p, 'Close move controls');
  // On a short screen, leave the model clear of the notes and move the
  // measurement prompt with Done below the rock. Follow a rotation and
  // enter the mode again directly, without relying on the resize.
  const short = (height, flow) =>
    p.setViewportSize({ width: 568, height }).then(async () => {
      await p.waitForFunction(
        (needed) => document.querySelector('#viewer').classList.contains('map-flow') === needed,
        flow,
      );
      await renderFrames(p);
    });
  await short(320, true);
  await depths(p, feet);
  await p.tap('#measure');
  await p.locator('#viewer:not(.map-flow)').waitFor();
  await p.tap('#measure');
  await p.locator('#viewer.map-flow').waitFor();
  assert.equal(await p.locator('#map canvas:focus').count(), 1);
  await depths(p, feet);
  await p.tap('#cut');
  await p.locator('#viewer:not(.map-flow)').waitFor();
  await p.tap('#cut');
  await p.locator('#viewer.map-flow').waitFor();
  await short(401, false);
  await short(400, true);
  await depths(p, feet);
  await p.setViewportSize({ width: 320, height: 568 });
  await scale(200);
  sameHeight((await depths(p, feet)).heights, base.heights);
  await p.tap('#measure');
  await depths(p, feet);
  await tap(p, 'Move view');
  await tap(p, 'Pan');
  for (const direction of ['Pan right', 'Pan right', 'Pan left']) {
    await tap(p, direction);
    await depths(p);
  }
  await tap(p, 'Restore view');
  sameHeight((await depths(p, feet)).heights, base.heights);
});
async function checkRows(p) {
  await renderFrames(p);
  await fits(p);
  const collisions = await p.evaluate(() => {
    const visible = (n) => n.offsetWidth && getComputedStyle(n).visibility !== 'hidden';
    const controls = [
      ...document.querySelectorAll(
        '#map-actions button, #scene-notes span, #gauge, #move-cue, #view-notice, .top-left button, .top-right > button, #angle-note, #pool-badge, #focus-tools > *, #north, #turn-center, #options .view-tabs button',
      ),
    ].filter((n) => visible(n) && (n.id !== 'view-notice' || n.parentElement.id === 'camera-pad'));
    const result = [];
    const label = (n) => n.id || n.title || n.textContent;
    controls.forEach((n, i) => {
      const a = n.getBoundingClientRect();
      if (
        n.scrollHeight > n.clientHeight + 1 ||
        n.scrollWidth > n.clientWidth + 1 ||
        a.left < -1 ||
        a.right > innerWidth + 1
      )
        result.push('clipped ' + label(n));
      for (const other of controls.slice(i + 1)) {
        const b = other.getBoundingClientRect();
        if (
          Math.min(a.right, b.right) > Math.max(a.left, b.left) + 1 &&
          Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 1
        )
          result.push(label(n) + ' covers ' + label(other));
      }
    });
    return result;
  });
  assert.deepEqual(collisions, []);
}
for (const [site, place] of sites) {
  test(site + ' · enlarged map, scrolling, rotation and focus recovery', async (t) => {
    const p = await enter(t, site, true);
    const scale = async (pct) => {
      await p.evaluate((s) => {
        document.documentElement.style.fontSize = s + '%';
      }, pct);
      await p.waitForFunction(
        (s) => document.querySelector('#viewer').classList.contains('map-flow') === s > 100,
        pct,
      );
      await renderFrames(p);
    };
    await p.setViewportSize({ width: 320, height: 568 });
    await p.tap('#measure');
    for (const selector of site === 'blue-hole' ? ['#cave-limit', '#gauge'] : ['#gauge']) {
      await tap(p, 'Move view');
      await renderFrames(p);
      await tapLabel(p, selector);
    }
    await p.tap('#measure');
    await scale(200);
    await p.locator('#stage').evaluate((n) => n.scrollIntoView({ block: 'center' }));
    const map = p.locator('#map canvas');
    const start = await map.boundingBox();
    const x = Math.ceil(start.x + start.width + 17);
    assert.ok(x < 320);
    const before = await p.evaluate(() => scrollY);
    const cdp = await p.context().newCDPSession(p);
    for (const y of [360, 334, 282, 243, 211, 204, 200]) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: y === 360 ? 'touchStart' : 'touchMove',
        touchPoints: [{ x, y }],
      });
      await renderFrames(p);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
    await p.waitForFunction((y) => scrollY > y + 50, before);
    await tap(p, 'Move view');
    assert.ok(await action(p, 'Turn').evaluate((n) => document.activeElement === n));
    await inView(p, '#turn-center');
    const siteCue = async () => {
      if (site === 'juniper') return;
      await inView(p, '#move-cue');
      assert.equal(
        await p.innerText('#move-cue'),
        site === 'trinidad' ? 'Tree, garden & shelf are fictional' : 'Cave closed to entry',
      );
    };
    await tap(p, 'Move camera right');
    await siteCue();
    await inView(p, '#view-notice');
    await checkRows(p);
    await p.keyboard.press('Escape');
    assert.equal(await focus(p), 'move-view');
    await inView(p, '#move-view');
    await p.keyboard.press('Enter');
    await p.setViewportSize({ width: 568, height: 320 });
    await renderFrames(p);
    await inView(p, '#turn-center');
    await tap(p, 'Move camera left');
    await siteCue();
    await inView(p, '#view-notice');
    await checkRows(p);
    await p.keyboard.press('Escape');
    await inView(p, '#move-view');
    await p.setViewportSize({ width: 320, height: 568 });
    await p.tap('#book');
    await inView(p, '#guide-heading');
    await p.tap('#fold');
    await inView(p, '#book');
    await p.tap('#layers');
    await fits(p, '#options');
    await checkRows(p);
    await p.tap('#map-tab');
    await fits(p, '#options');
    await checkRows(p);
    await p.keyboard.press('Escape');
    assert.equal(await focus(p), 'layers');
    await p.tap('#measure');
    await inView(p, '#map canvas');
    assert.ok(await map.evaluate((n) => document.activeElement === n));
    await p.keyboard.press('ArrowRight');
    await tap(p, 'Move view');
    if (site !== 'juniper') {
      await tapLabel(p, '#move-cue');
      await tap(p, 'Move view');
    }
    await p.keyboard.press('Escape');
    assert.equal(await p.getAttribute('#measure', 'aria-pressed'), 'true');
    await p.tap('#measure');
    if (site !== 'blue-hole') {
      await p.tap('#book');
      await p.locator('#stops button').filter({ hasText: place }).first().tap();
      await p.tap('#fold');
      await p.locator('#stage').evaluate((n) => n.scrollIntoView({ block: 'center' }));
      await renderFrames(p);
      const initial = await map.boundingBox();
      // South Shore's enlarged label crosses the center of the model.
      const [u, v] = site === 'trinidad' ? [0.45, 0.24] : [0.49, 0.49];
      const point = {
        x: Math.round(initial.x + initial.width * u),
        y: Math.round(initial.y + initial.height * v),
      };
      assert.ok(
        await map.evaluate((n, p) => document.elementFromPoint(p.x, p.y) === n, point),
        'press bare terrain',
      );
      const hold = await p.context().newCDPSession(p);
      await hold.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
      await p.locator('#modal').waitFor({ timeout: 14_000 });
      await hold.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await hold.detach();
      await renderFrames(p);
      const mark = await p
        .locator('#tape circle')
        .first()
        .evaluate((n) => [+n.getAttribute('cx'), +n.getAttribute('cy')]);
      assert.ok(Math.hypot(mark[0] + initial.x - point.x, mark[1] + initial.y - point.y) < 1.5);
      await p.locator('#leg-details').waitFor();
      await p.keyboard.press('Escape');
      await p.tap('#measure');
    }
    await tap(p, 'Move view');
    await scale(100);
    await visibleControls(p);
    await p.keyboard.press('Escape');
    await inView(p, '#move-view');
    if (site === 'blue-hole') {
      await p.tap('#cut');
      await scale(200);
      await checkRows(p);
      assert.equal(await p.innerText('#cave-limit'), 'Cave closed to entry');
      await p.locator('#focus').press('ArrowRight');
      await p.tap('#book');
      await p.tap('#grounds-guide');
      await p.locator('#grounds-view option[value=hall]').waitFor({ state: 'attached' });
      await p.selectOption('#grounds-view', 'hall');
      await p.locator('#gauge').filter({ hasText: 'Blue Hole Convention Center' }).waitFor();
      await tap(p, 'Move view');
      await checkRows(p);
      assert.equal(await p.innerText('#camera-pad small'), 'Blue Hole Convention Center');
      for (const [width, height] of [
        [320, 568],
        [568, 320],
        [1300, 840],
      ]) {
        await p.setViewportSize({ width, height });
        for (const pct of [100, 112.5, 125, 200]) {
          await scale(pct);
          await checkRows(p);
          assert.equal(await p.innerText('#camera-pad small'), 'Blue Hole Convention Center');
        }
      }
    }
  });
}
// DS-F49. Reproduce the previous apps' listener ownership and call shapes
// without bundling historical applications or relying on a browser cache.
for (const site of sites.keys()) {
  test(site + ' · a previous guide cannot attach two sets of map actions', async (t) => {
    const { page: p } = await fixture(t, 1000, 720);
    p.setDefaultTimeout(60000);
    const spring = site === 'blue-hole';
    const file = 'sites/' + site + (spring ? '/explore/experience.js' : '/src/app.js');
    const source = require('node:fs').readFileSync(
      require('node:path').resolve(__dirname, '../../../dist', file),
      'utf8',
    );
    const body = spring
      ? source.replace('()=>names[selected],1)', '()=>names[selected])')
      : source.replace(
          '}, invalidatePick);',
          `});
      for(const [id,amount] of [['closer',.8],['farther',1.25]]) click(id,()=>scene.zoom(amount));`,
        );
    assert.notEqual(body, source);
    let supplied = 0;
    await p.route('**/*', (route) => {
      if (new URL(route.request().url()).pathname !== new URL(file, app).pathname)
        return route.fallback();
      supplied++;
      return route.fulfill({ body, contentType: 'text/javascript' });
    });
    await p.goto(guide(site) + links[site].at(-1));
    await p.click('#enter');
    if (spring) {
      await p
        .locator('#scene-status')
        .filter({ hasText: /3D is unavailable/ })
        .waitFor();
      assert.equal(await p.locator('#map canvas').count(), 0);
    } else {
      await p.locator('body.ready #move-view').waitFor();
      assert.equal(await p.isVisible('#measure'), false);
      assert.match(await p.innerText('#gauge'), /Ruler unavailable/);
      const origin = await state(p);
      await p.click('#closer');
      const close = await state(p);
      zoomed(origin, close);
      await p.click('#farther');
      sameView(origin, await state(p));
      await p.locator('#map canvas').press('=');
      sameView(close, await state(p));
    }
    assert.equal(supplied, 1);
    await p.locator('header [data-tab=dossier]').click();
    assert.ok((await plan(p)).includes('Meeting ' + (spring ? 'blue' : site)));
  });
}
