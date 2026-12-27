// DS-T001/010/011/013/021/022. Real form events on the three shipped entry points.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { app, guide, fixture, captureLink, fits } = require('./fixture.cjs');
// The legacy standalone guides use their real saved links. A new guide
// runs through its own fresh-link journey in extension.cjs.
const sites = Object.keys(require('../../original-invitations.json'));
const invented = 'fixture-731';
const { dock, planText, gear, fromOriginal, prepare, tank } = require('./plan.cjs');
async function copy(p) {
  await p.click('#send-proof');
  await p.click('#copyLink');
  await p.waitForFunction(() => !!globalThis.testLink);
  const url = await p.evaluate(() => globalThis.testLink);
  assert.ok(url.startsWith(app));
  return url;
}
// The illustrated guide can load its 2D relief and the spring's controller even with WebGL unavailable.
const heavy = (file) =>
  /three\.min\.js|OrbitControls\.js|\/(?:habitat|scenery)\.js|\.glb$|\.bin$/.test(file);

for (const site of sites) {
  test(site + ' updates SAC after the rate is entered before the pressure basis', async (t) => {
    const { page: p } = await fixture(t);
    await prepare(p, site);
    await tank(p, false);
    await gear(p, 'basis').selectOption({ label: 'SAC · psi/min' });
    await gear(p, 'amount').fill('12');
    assert.match(await p.innerText('#gas-check'), /Choose the surface pressure/);
    await gear(p, 'reference').selectOption('1.01325');
    assert.match(await p.innerText('#gas-check'), /Estimated pressures/);
  });

  for (const invited of [false, true])
    test(
      site +
        (invited ? ' guest' : ' host') +
        ' withdraws old preview and buddy information after consent changes',
      async (t) => {
        const { page: p } = await fixture(t);
        await prepare(p, site, { invited });
        await tank(p);
        await p.click('#step-next');
        await p.check('#add-leader');
        for (const [field, value] of Object.entries({
          'first-name': 'Guest',
          'last-name': 'Example',
          member: invented,
          mail: 'buddy@example.invalid',
        }))
          await p.fill('#' + field, value);
        await p.click('#step-next');
        await p.waitForSelector('#proof:visible');
        await p.click('#send-proof');
        await p.locator('#qr-preview summary').first().click();
        assert.match(await p.innerText('#qr-preview'), new RegExp(invented));
        await p.click('#close');
        await p.click('#edit-proof');
        await p.uncheck('#add-leader');
        await p.click('#settings summary');
        await p.click('#pro');
        await p.waitForSelector('#dossier:visible');
        assert.equal(await p.locator('#received').isVisible(), false);
        for (const id of [
          'dossier',
          'content',
          'qr-preview',
          'edition-text',
          'brief-source',
          'cue-source',
        ])
          assert.ok(!(await p.textContent('#' + id)).includes(invented), 'Outdated detail in ' + id);
        assert.equal(await p.inputValue('#url'), '');
      },
    );
}

test('independent guest sees the reviewed itinerary and never the private prep rows', async (t) => {
  const links = new Map(),
    summaries = new Map();
  for (const site of sites) {
    const { page: p, context } = await fixture(t, 1440, 900);
    await captureLink(p);
    await prepare(p, site);
    await tank(p);
    await p.locator('#divers input[placeholder="Me"]').first().fill('EXCLUDEDTEAM');
    if (site !== 'blue-hole') {
      // Isolate the editor and map preferences. The old edition leaked these into the preview.
      await p.evaluate(() => {
        document.querySelector('#photo-level').click();
        document.querySelector('#display-units').click();
      });
      await p.selectOption('#units', 'US');
    }
    await p.click('#step-next');
    await p.click('#step-next');
    await p.locator('#proof').waitFor();
    summaries.set(site, await planText(p));
    const url = await copy(p);
    assert.ok(url.startsWith(guide(site)));
    assert.doesNotMatch(
      Buffer.from(url.split('#invite=')[1].split('.')[1], 'base64url').toString(),
      /EXCLUDEDTEAM/,
    );
    links.set(site, url);
    await context.close();
  }
  const { page: guest, calls } = await fixture(t, 390, 844);
  for (const site of ['trinidad', 'blue-hole', 'juniper', 'trinidad']) {
    await guest.goto(app);
    await guest.getByRole('button', { name: 'Open invitation', exact: true }).first().click();
    await guest.locator('#notice input').fill(links.get(site));
    await guest.locator('#notice input').press('Enter');
    await guest.locator('#arrival:visible').waitFor();
    assert.match(await guest.innerText('#arrival'), new RegExp(dock(site)));
    assert.equal(await guest.isVisible('#start-plan'), false);
    assert.equal(new URL(guest.url()).hash, '');
    await guest.click('#visit');
    await guest.waitForSelector('#dossier:visible');
    assert.deepEqual(await planText(guest), summaries.get(site));
    await fits(guest);
  }
  assert.deepEqual(calls.filter(heavy), []);
  const bad = links.get('juniper');
  for (const entry of [
    links.get('blue-hole').replace('/blue-hole/', '/juniper/'),
    bad.slice(0, -1) + (bad.endsWith('z') ? 'a' : 'z'),
  ]) {
    await guest.goto(entry);
    await guest.locator('#link-error:visible').waitFor();
    assert.equal(await guest.isVisible('#arrival'), false);
    assert.equal(await guest.isVisible('#start-plan'), false);
    await guest.click('#visit');
    assert.doesNotMatch(await guest.innerText('#itinerary'), /Practice dock/);
  }
});

for (const site of sites) {
  test(
    site + ' resumes timed swim after missing gear and refuses to advance an unapplied edit',
    async (t) => {
      const { page: p } = await fixture(t);
      await prepare(p, site, { plain: true });
      await p.click('#build-swim');
      await p.selectOption('#replay-mix', '32');
      const held = String(Number(await p.inputValue('#leg-1')) + 0.2);
      await p.fill('#leg-1', held);
      await p.click('#apply-swim');
      await p.locator('#keep-swim').waitFor();
      assert.equal(await p.evaluate(() => document.activeElement.id), 'keep-swim');
      await p.click('#keep-swim');
      assert.equal(await p.evaluate(() => document.activeElement?.getAttribute('data-gear')), 'kind');
      assert.equal(await p.isVisible('#pending-swim'), true);
      await tank(p);
      await p.click('#step-next');
      assert.match(await p.textContent('#editor-error'), /Resume your/);
      await p.click('#build-swim');
      assert.equal(await p.inputValue('#leg-1'), held);
      assert.equal(await p.inputValue('#replay-mix'), '32');
      await p.locator('.replay .ds-plot-canvas').first().waitFor();
      await p.selectOption('#replay-station', '1.01325');
      assert.equal(await p.isDisabled('#apply-swim'), true);
      await p.selectOption('#replay-station', { index: 0 });
      await p.click('#apply-swim');
      assert.equal(await p.isVisible('#pending-swim'), false);
      assert.equal(await p.isVisible('#draft-swim'), true);
      assert.equal(await p.inputValue('#blend'), '32');
      assert.match(await p.innerText('#gas-check'), /Estimated pressures/);
      await p.click('#step-next');
      assert.match(await p.textContent('#step-count'), /4 of 4/);
    },
  );
  test(site + ' opens other tasks in a new tab while preserving a draft', async (t) => {
    const { page: p, context } = await fixture(t, 320, 640);
    await p.goto(app + '#sites');
    await p.locator('[data-unit=SI]').first().click();
    await p.locator('a.site-card[href="sites/' + site + '/"]').click();
    await p.locator('#start-plan').waitFor();
    assert.equal(await p.locator('#display-units').evaluate((node) => node.value), 'SI');
    await fits(p, '#welcome');
    await p.click('#start-plan');
    await p.fill('#meet', dock(site));
    await p.click('#home');
    const open = async (target, suffix) => {
      const [tab] = await Promise.all([context.waitForEvent('page'), target.click()]);
      await tab.waitForLoadState('domcontentloaded');
      assert.equal(tab.url(), app + suffix);
      assert.equal(await tab.evaluate(() => window.opener), null);
      await tab.close();
    };
    await open(p.locator('.slate-destinations a[href="../../#classroom"]'), '#classroom');
    await p.click('#close');
    assert.equal(await p.inputValue('#meet'), dock(site));
    await p.click('#settings summary');
    await open(p.locator('#settings .ds-home').first(), '#sites');
    assert.equal(await p.inputValue('#meet'), dock(site));
  });
}

// Resolve in a second user journey, without access to the device clipboard.
async function slowCopy(page, site) {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: () =>
          new Promise((resolve, reject) => {
            window.rejectCopy = () => reject(Error('Synthetic denial'));
          }),
      },
    }),
  );
  await prepare(page, site);
  await tank(page);
  await page.locator('#divers input[placeholder="Me"]').first().fill('OLDPRIVATE');
  await page.click('#step-next');
  await page.click('#step-next');
  await page.click('#send-proof');
  await page.click('#copyLink');
  await page.waitForFunction(() => !!window.rejectCopy);
  await page.click('#close');
  await page.click('#edit-proof');
}
async function requestOtherVisit(page, site, accept) {
  const question = page.waitForEvent('dialog', { timeout: 3000 }).then(async (dialog) => {
    const prompt = dialog.message();
    await (accept ? dialog.accept() : dialog.dismiss());
    assert.match(prompt, /unsaved plan/);
    assert.match(prompt, /still copy/);
  });
  await page.evaluate((hash) => {
    location.hash = hash;
  }, fromOriginal(site));
  await question;
}
for (const site of sites) {
  test(site + ' late clipboard failure stays with its old snapshot', async (t) => {
    const { page } = await fixture(t);
    await slowCopy(page, site);
    await page.click('#step-back');
    await page.fill('#reserve', '550');
    await page.evaluate(() => window.rejectCopy());
    await page.waitForFunction(() =>
      document.getElementById('compose-state').textContent.includes('Earlier copy failed'),
    );
    assert.equal(await page.isVisible('#manual'), false);
    assert.equal(await page.inputValue('#url'), '');
    assert.equal(await page.inputValue('#reserve'), '550');
  });
  test(site + ' switching visits protects a pending copy and isolates the next guest', async (t) => {
    const { page } = await fixture(t);
    await slowCopy(page, site);
    await requestOtherVisit(page, site, false);
    assert.equal(await page.inputValue('#meet'), dock(site));
    assert.equal(await page.isVisible('#step-title'), true);
    await requestOtherVisit(page, site, true);
    await page.waitForSelector('#arrival:visible');
    assert.match(await page.innerText('#arrival'), /Meeting /);
    assert.equal(new URL(page.url()).hash, '');
    await page.evaluate(() => window.rejectCopy());
    await page.click('#visit');
    await page.waitForSelector('#dossier:visible');
    assert.equal(await page.inputValue('#meet'), '');
    assert.equal(await page.isVisible('#manual'), false);
    const inspect = () =>
      page.evaluate(() =>
        [
          document.body.textContent,
          ...Array.from(document.querySelectorAll('input'), (field) => field.value),
          document.URL,
          JSON.stringify(history.state),
          JSON.stringify(localStorage),
          JSON.stringify(sessionStorage),
        ].join(' '),
      );
    assert.doesNotMatch(await inspect(), /OLDPRIVATE|Practice dock|Earlier copy|#invite=/);
    // Sanitized Back must not recreate the preceding guest or carry this guest into a different visit.
    await page.goBack();
    await page.waitForSelector('#welcome:visible');
    assert.equal(await page.isVisible('#arrival'), false);
    assert.doesNotMatch(await inspect(), /OLDPRIVATE|Practice dock|Meeting (?:blue|trinidad|juniper)/);
  });
}

for (const site of sites) {
  test(site + ' uses the sender’s units on a new visit and keeps the local preference', async (t) => {
    const { page: p } = await fixture(t);
    const units = () => p.locator('#display-units').evaluate((node) => node.value);
    await p.goto(guide(site));
    await p.click('#visit');
    await p.click('#guest-units');
    assert.equal(await units(), 'SI');
    await p.evaluate((hash) => {
      location.hash = hash;
    }, fromOriginal(site));
    await p.waitForSelector('#arrival:visible');
    assert.equal(await units(), 'US');
    await p.click('#visit');
    assert.equal(await p.getAttribute('#guest-units', 'aria-checked'), 'false');
    assert.match(await p.innerText('#itinerary'), /psi/);
    assert.equal(await p.evaluate(() => localStorage.getItem('diveslate.units')), 'SI');
    await p.goto(app);
    await p.goto(guide(site));
    await p.waitForSelector('#start-plan');
    assert.equal(await units(), 'SI');
  });
}
