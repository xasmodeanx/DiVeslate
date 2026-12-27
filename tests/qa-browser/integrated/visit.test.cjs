// DS-T004/010/012/013/022. The real three guide entry points, including software fallback.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { guide, fixture, fits, renderFrames } = require('./fixture.cjs');
const links = require('../../original-invitations.json');
const markers = {
  juniper: ['Picnic Road', 'The cliff'],
  'blue-hole': ['Stair landing', 'The overhang'],
  trinidad: ['South Shore', 'Rock garden'],
};

async function readPlace(page, name) {
  const select = page.locator('#stops button').filter({ hasText: name }).first();
  const dock = page.locator('#book');
  if (!(await select.isVisible()) && (await dock.isVisible())) await dock.click();
  await select.click();
  const heading = page.locator('#place');
  await heading.waitFor();
  const label = await heading.innerText();
  assert.ok(label.trim());
  await page.locator('#back').click();
  await select.waitFor();
  return label;
}
async function checkPlan(page) {
  await page.locator('header [data-tab=dossier]').click();
  await page.locator('#dossier').waitFor();
  assert.ok((await page.locator('#itinerary').innerText()).trim().length > 30);
  await fits(page);
}
async function angle(page) {
  return page.locator('#pins button').evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return [Math.round(r.x), Math.round(r.y)];
    }),
  );
}
/** Confirm that we actually move the camera, not just a map label. Use a clear part of the live canvas. */
async function orbit(page, mobile) {
  const point = await page.evaluate(() => {
    const canvas = document.querySelector('#map canvas');
    const r = canvas.getBoundingClientRect();
    const obstacles = [...document.querySelectorAll('#viewer button')]
      .filter((b) => b.clientWidth)
      .map((b) => b.getBoundingClientRect());
    for (const y of [0.39, 0.61, 0.49, 0.24, 0.7, 0.28])
      for (const x of [0.55, 0.34, 0.5, 0.23, 0.58, 0.18]) {
        const cx = Math.round(r.x + x * r.width),
          cy = Math.round(r.y + y * r.height);
        // Chrome adjusts touch targets near actionable labels, even for a pixel that hits the canvas.
        if (
          obstacles.some(
            (b) => cx > b.left - 25 && cx < b.right + 25 && cy > b.top - 25 && cy < b.bottom + 25,
          )
        )
          continue;
        if (document.elementFromPoint(cx, cy) === canvas) return { x: cx, y: cy };
      }
    return null;
  });
  assert.ok(point, 'Uncovered 3D map hit area');
  const before = await angle(page);
  assert.ok(before.length > 1);
  const { x, y } = point;
  if (mobile) {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, dx = 0, dy = 0) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx, y: y + dy }],
      });
    await touch('touchStart');
    await touch('touchMove', 26, 22);
    await touch('touchMove', 78, 63);
    await touch('touchEnd');
    await cdp.detach();
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 124, y + 94, { steps: 5 });
    await page.mouse.up();
  }
  await renderFrames(page);
  const after = await angle(page);
  assert.ok(
    after.filter(([u, v], i) => Math.hypot(u - before[i][0], v - before[i][1]) > 3).length >= 2,
    'Landmarks must move in projection',
  );
}

for (const [site, names] of Object.entries(markers)) {
  for (const invitation of [false, true]) {
    const mobile = !invitation;
    test(
      site + ' · ' + (invitation ? 'invited desktop' : 'phone') + ' tour, orbit, inspect and read plan',
      async (t) => {
        const { page, calls } = await fixture(t, mobile ? 390 : 1366, mobile ? 844 : 840);
        page.setDefaultTimeout(70_000);
        await page.goto(guide(site) + (invitation ? links[site].at(-1) : ''));
        await page.locator('#walk').waitFor();
        assert.equal(
          calls.some((name) => name.endsWith('.glb')),
          false,
        );
        await page.click('#walk');
        await page.locator('body.ready #advance').waitFor();
        const line = page.locator('#speech');
        await page.waitForFunction(() => document.querySelector('#speech').textContent.trim());
        const first = await line.innerText();
        const focus = () => page.evaluate(() => document.activeElement.id);
        assert.equal(await focus(), 'advance');
        assert.equal(await page.locator('#vista canvas[tabindex="-1"]').count(), 1);
        assert.equal(await page.locator('#map canvas[tabindex="0"]').count(), 0);
        assert.equal(await page.isVisible('#map-actions'), false);
        await page.click('#advance');
        await page.waitForFunction(
          (value) => document.querySelector('#speech').innerText !== value,
          first,
        );
        await page.click('#prev-beat');
        await page.waitForFunction(
          (value) => document.querySelector('#speech').innerText === value,
          first,
        );
        await page.click('#exit-beat');
        await page.locator('#cinema').waitFor({ state: 'hidden' });
        await page.locator('#map canvas[tabindex="0"]').waitFor();
        assert.equal(await page.locator('#vista canvas').count(), 0);
        assert.equal(await page.locator('#map-actions').count(), 1);
        await page.waitForFunction(
          () =>
            document.body.dataset.mode === 'explore' && document.querySelector('#gauge').innerText.trim(),
        );
        await renderFrames(page);
        await orbit(page, mobile);
        await page.click('#overview');
        if (site === 'blue-hole') {
          await page.click('#cut');
          await page.locator('#cut[aria-pressed=true]').waitFor();
          await page.click('#angle');
          await page.locator('#angle[data-side="1"]').waitFor();
          await page.click('#overview');
        }
        if (site === 'trinidad') {
          await page.click('#lake-button');
          await page.locator('#viewer.lake-wide').waitFor();
          assert.match(await page.locator('#map-place').innerText(), /Estimated contours/);
          await page.locator('#pins [data-lake=dam]').waitFor();
          await page.click('#lake-button');
          await page.locator('#viewer.lake-wide').waitFor({ state: 'hidden' });
          if (!(await page.isVisible('#levels'))) await page.click('#book');
          await page.click('#levels');
          await page.click('#past-shores');
          await page.locator('#lake-view').waitFor();
          await page.click('#lake-tilt');
          await page.locator('#lake-tilt[aria-pressed=true]').waitFor();
          await page.click('#lake-close');
          await page.locator('#past-shores:focus').waitFor();
          await page.click('#close');
        }
        const firstPlace = await readPlace(page, names[0]);
        assert.notEqual(firstPlace, await readPlace(page, names[1]));
        await checkPlan(page);
      },
    );
  }
  test(site + ' · a reader without WebGL can inspect places and open the plan', async (t) => {
    const { page } = await fixture(t, 360, 740, {
      allowed: (value) => value === 'THREE.WebGLRenderer: Error creating WebGL context.',
    });
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type.includes('webgl') ? null : original.call(this, type, ...args);
      };
    });
    await page.goto(guide(site));
    await page.click('#enter');
    await page
      .locator('#scene-status')
      .filter({ hasText: /3D is unavailable/ })
      .waitFor();
    const first = await readPlace(page, names[0]);
    assert.notEqual(first, await readPlace(page, names[1]));
    await checkPlan(page);
  });
}
