// DS-REQ-003/011/022. Share only the frozen, reviewed copy. No network
// calls for a QR image. Recheck the visit after any async clipboard operation.
function mountOutingShare(options) {
  'use strict';
  const {
    $,
    click,
    show,
    el,
    Outing,
    standard,
    changed,
    reviewSteps,
    activeHeading,
    modal,
    getSession,
    siteId,
    siteName,
    siteNote,
    query = '',
  } = options;
  const { editPlan, canShare } = reviewSteps;
  const online =
    /^https?:$/.test(location.protocol) && document.documentElement.dataset.portable !== 'true';
  if (!online) $('send-proof').textContent = 'Summary';
  click('send-proof', () => {
    if (canShare()) viewEdition(true);
  });
  let earlierNotice = '';
  function resetManual() {
    show('manual', false);
    $('url').value = '';
  }
  function copyNotice(message = earlierNotice) {
    const pending = getSession().pending;
    $('copyLink').disabled = !!pending;
    // Selection and confirmation belong to the current dialog alone.
    for (const id of ['copy-state', 'compose-state']) {
      const text = pending
        ? 'Copy in progress. Wait before pasting, copying again or handing over this device.'
        : id === 'compose-state'
          ? earlierNotice
          : message;
      $(id).textContent = id === 'copy-state' && !$('copyLink').onclick ? '' : text;
      show(id, !!$(id).textContent);
    }
  }
  // JB-056. Without cross-tab exclusion, offer selection in this preview.
  // Never start an automatic write that could finish after another tab’s copy.
  async function writeLink(link, current) {
    if (!navigator.clipboard?.writeText) throw Error('Clipboard unavailable');
    const write = () => navigator.clipboard.writeText(link);
    if (!navigator.locks?.request) throw Error('Clipboard coordination unavailable');
    return navigator.locks.request('juniper-copy', { ifAvailable: true }, (lock) => {
      if (!lock) return 'busy';
      if (!current()) throw Error('Preview closed');
      return write();
    });
  }
  // Render locally with a four-module quiet zone. Never send QR fields to a service.
  function codeCard(parent, label, value, miniature = false) {
    if (!miniature) el('h3', label, parent);
    try {
      const code = qrcode(0, 'M');
      qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
      code.addData(value, 'Byte');
      code.make();
      const size = code.getModuleCount();
      const canvas = document.createElement('canvas');
      canvas.className = 'scan';
      canvas.width = canvas.height = (size + 8) * 6;
      canvas.setAttribute('aria-label', label);
      const c = canvas.getContext('2d');
      c.fillStyle = '#fff';
      c.fillRect(0, 0, canvas.width, canvas.height);
      c.fillStyle = '#000';
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) if (code.isDark(y, x)) c.fillRect(6 * (x + 4), 6 * (y + 4), 6, 6);
      parent.append(canvas);
      if (miniature) parent.hidden = false;
      return canvas;
    } catch {
      if (!miniature) el('p', 'QR image unavailable. Reopen the guide to try again.', parent);
    }
  }
  const buddyScan = globalThis.BuddyPhoto?.mount(
    $,
    (person) => codeCard(document.createElement('div'), '', Outing.buddyPayload(person)),
    changed,
  );
  if (!buddyScan) show('scan-label', false);

  // The welcome buttons always use the site's own public code.
  function siteCode(parent, miniature = false) {
    if (!siteId) {
      if (!miniature) el('p', 'Check the site by name in MySSI.', parent);
      return;
    }
    codeCard(parent, siteName + ' · Site ID ' + siteId, 'site;' + siteId, miniature);
    if (!miniature) siteNote?.(parent);
  }
  for (const id of ['site-qr', 'header-qr']) {
    if (!siteId) {
      show(id, false);
      continue;
    }
    siteCode($(id), true);
    click(id, () => siteCode(modal('Dive site QR code')));
  }
  function showLeader(dest, e) {
    if (!e?.leader) return;
    const { first, last, email, id, pro } = e.leader;
    const details = el('details', '', dest);
    el('summary', 'MySSI logbook · ' + Outing.buddyName(e) + ' · Show ID, email and QR', details);
    el('p', 'Diver ID · ' + id + (pro ? ' · SSI Pro ' + pro : '') + '\n' + email, details, 'paper');
    codeCard(details, first + ' ' + last + ' · Diver ID ' + id, Outing.buddyPayload(e.leader));
  }
  function showCodes() {
    const dest = modal('MySSI QR codes');

    const owner = reviewSteps.section || getSession().active;
    if (owner) el('div', activeHeading(owner), dest, 'paper');
    if (owner?.edition.status === 'Canceled') {
      el('p', 'This outing was canceled. No codes to show.', dest);
      return;
    }
    const edition = owner?.edition ?? standard;
    if (!owner) el('small', 'Example dive', dest);
    const tabs = el('div', '', dest, 'code-tabs');
    const panel = el('div', '', dest);
    const site = el('button', 'Dive site', tabs);
    const buddy = el('button', 'Dive buddy', tabs);
    buddy.hidden = !edition.leader;
    function select(person) {
      panel.replaceChildren();
      site.setAttribute('aria-pressed', !person);
      buddy.setAttribute('aria-pressed', person);
      if (!person) return siteCode(panel);
      const pro = edition.leader.pro;
      const label = Outing.buddyName(edition) + ' · Diver ID ' + edition.leader.id;
      const payload = Outing.buddyPayload({ ...edition.leader, pro });
      codeCard(panel, pro ? label + ' · SSI Pro ' + pro : label, payload);
    }
    site.onclick = () => select(false);
    buddy.onclick = () => select(true);
    select(false);
  }
  // JB-042. Label the snapshot independently of the editable plan.
  function editionTitle({ edition, source }) {
    if (edition.status === 'Canceled') return 'Outing canceled';
    if (source === 'Your preview') return 'Your preview';
    if (edition.goal === 'Shore orientation') return 'Your shore walk';
    return edition.goal === Outing.goals[0] ? 'Outing details' : 'Your dive';
  }
  function viewEdition(pro = false) {
    const session = getSession();
    const owner = session.active;
    if (!owner) return;
    const e = owner.edition;
    modal(pro ? (online ? 'Share guest plan' : 'Guest summary') : editionTitle(owner));
    show('edition-view', true);
    $('edition-text').textContent = Outing.describe(e);
    if (e.leader) {
      if (pro)
        el(
          'strong',
          (online ? 'The link' : 'This preview') +
            ' includes the buddy’s name, diver ID, email and any SSI Pro ID.',
          $('qr-preview'),
        );
      showLeader($('qr-preview'), e);
    }
    const advice = pro
      ? online
        ? 'Anyone with the link can read and forward it. It may stay in browser history.'
        : 'You can review the invitation here. Only the web version of this planner can create a link for guests.'
      : e.status === 'Canceled'
        ? ''
        : 'For changes, check your guide’s latest message.';
    $('copyAdvice').textContent = advice;
    show('copyAdvice', !!advice);
    show('editInvite', pro);
    show('copyLink', pro && online);
    copyNotice();
    if (!pro || !online) return;
    // Current invitations always open at the site root.
    const link =
      location.origin + location.pathname.replace(/index\.html$/, '') + query + Outing.encode(e);
    $('copyLink').onclick = async function copyFromPreview() {
      if (getSession() !== session || session.pending || session.active !== owner || !canShare()) return;
      resetManual();
      $('modal-status').textContent = '';
      earlierNotice = '';
      if ($('status').firstElementChild.textContent.startsWith('Earlier ')) show('status', false);
      const current = () =>
        getSession() === session &&
        session.active === owner &&
        $('modal').open &&
        !$('edition-view').hidden &&
        $('copyLink').onclick === copyFromPreview;
      const operation = session.copy(owner, () => writeLink(link, current));
      copyNotice();
      const result = await operation;
      if (session !== getSession()) return;
      if (result === 'blocked') return;
      // The same outing may now be open in the guest view.
      if (!current()) {
        earlierNotice =
          result === 'copied'
            ? 'Earlier link copied. Check before pasting.'
            : 'Earlier copy failed. Copy the link you want to send.';
        copyNotice();
        // Feedback stays with this organizer in the editor or a new sharing dialog.
        return;
      }
      if (result === 'busy') {
        copyNotice('Another copy is in progress. Try again in a moment.');
        return;
      }
      if (result === 'copied') {
        copyNotice('Link copied. Check the outing after pasting.');
      } else {
        copyNotice('Copy the selected link, then check the outing after pasting.');
        show('manual', true);
        $('url').value = link;
        $('url').focus();
        $('url').select();
      }
    };
    copyNotice();
  }
  click('editInvite', editPlan);
  click('received', () => viewEdition());
  function retire() {
    earlierNotice = '';
    $('copyLink').onclick = null;
    resetManual();
    copyNotice();
  }
  return { showCodes, buddyScan, copyNotice, resetManual, retire, openGuest: () => viewEdition() };
}
