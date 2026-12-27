// Synthetic, isolated browser checks. Do not point these fixtures at owner files or remote sites.
'use strict';
const { before, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, launch, publicContext } = require('../../../tools/browser.cjs');
const sites = require('../../../planners/catalog.json').map((site) => site.id);
const guide = (id) => app + 'sites/' + id + '/';
let chrome;
before(async () => {
  chrome = await launch();
});
after(async () => {
  await chrome?.close();
});

async function fixture(
  t,
  width = 390,
  height = 844,
  { allowed = () => false, options = {}, offline = false } = {},
) {
  const calls = [],
    issues = [];
  const spec = { viewport: { width, height }, hasTouch: width < 900, isMobile: width < 900, ...options };
  const context = offline
    ? await chrome.newContext({
        ...spec,
        offline: true,
        serviceWorkers: 'block',
        reducedMotion: 'reduce',
      })
    : await publicContext(chrome, spec, (file) => calls.push(file));
  context.setDefaultTimeout(25_000);
  function record(message) {
    if (!allowed(message) && issues.length < 8) issues.push(message.slice(0, 300));
  }
  context.on('page', (tab) => {
    tab.on('pageerror', (error) => record(error.message));
    tab.on('console', (msg) => {
      if (msg.type() === 'error') record(msg.text());
    });
    tab.on('response', (res) => {
      if (res.status() >= 400) record('HTTP ' + res.status() + ' ' + new URL(res.url()).pathname);
    });
  });
  context.on('request', (request) => {
    if (/^https?:/i.test(request.url()) && (offline || !request.url().startsWith(app)))
      record('Off-origin request');
  });
  const page = await context.newPage();
  const close = async () => {
    await context.close();
    assert.deepEqual(issues, []);
  };
  t.after(close);
  return { page, context, calls, issues };
}

/** Synthetic clipboard avoids writing to the computer's real clipboard. */
async function captureLink(page) {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          globalThis.testLink = text;
        },
      },
    }),
  );
}
async function fits(page, target = 'html') {
  const sizes = await page
    .locator(target)
    .first()
    .evaluate((node) => [node.clientWidth, node.scrollWidth]);
  assert.ok(
    sizes[1] <= sizes[0] + 1,
    target + ' at ' + page.viewportSize().width + 'px, measured ' + sizes.join('/'),
  );
}
async function renderFrames(p) {
  await p.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  );
}
module.exports = { app, sites, guide, fixture, captureLink, fits, renderFrames };
