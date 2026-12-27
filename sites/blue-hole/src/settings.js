// JB-183–186. Settings last for this document. One display preference,
// independent of the units on entered quantities and outgoing invitations.
const CoveSettings = (() => {
  'use strict';
  const metric = () => document.getElementById('display-units').value === 'SI';
  const length = (feet, digits = 2, asMetric = metric()) =>
    (feet * (asMetric ? 0.3048 : 1)).toFixed(digits) + (asMetric ? ' m' : ' ft');

  // User actions call the owning controller. An explicit choice survives navigation.
  function mount($, onUnits, onPro, hasDraft = () => false) {
    const units = $('display-units');
    const theme = $('theme');
    const pro = $('pro');
    const create = $('start-plan');
    const settings = $('settings');
    // Keep draft links safe for ordinary navigation, keyboard activation and link context menus.
    for (const link of settings?.querySelectorAll?.('.ds-home') || []) {
      const label = link.textContent;
      function destination() {
        const keep = hasDraft();
        link.target = keep ? '_blank' : '_self';
        link.rel = 'noopener noreferrer';
        link.textContent = label + (keep ? ' · new tab' : '');
      }
      settings.addEventListener('toggle', destination);
      link.addEventListener('click', destination);
      link.addEventListener('contextmenu', destination);
    }
    let chosen = false;
    let enabled = false;
    function display(system, explicit = true) {
      if (!explicit && chosen) return;
      chosen = explicit;
      if (explicit) globalThis.DiveDisplay?.save(system);
      units.value = system;
      units.setAttribute('aria-checked', system === 'SI');
      onUnits();
    }
    units.onclick = () => display(metric() ? 'US' : 'SI');
    // DS-REQ-005. Night and low-glare red keep both palettes dark.
    theme.onclick = () => {
      const red = document.documentElement.classList.toggle('low-glare');
      theme.setAttribute('aria-checked', String(red));
    };
    pro.onclick = () => {
      enabled = !enabled;
      pro.textContent = enabled ? 'Disable Pro Mode' : 'Enable Pro Mode';
      pro.setAttribute('aria-pressed', enabled);
      if (create) create.textContent = enabled ? 'Edit my plan' : 'Create a plan';
      onPro(enabled);
    };
    // Pro is a choice in the current guide, never a flag read from a URL.
    // A received outing opens in guest mode using the sender's units by default.
    function welcome() {
      if (!create) return;
      create.hidden = false;
      create.onclick = () => {
        if (!$('welcome').open || $('visit').hidden || !$('arrival').hidden || !$('link-error').hidden)
          return;
        $('welcome').close();
        if (!enabled) pro.click();
        else onPro(true);
      };
      if ($('arrival').hidden && globalThis.DiveDisplay?.read() === 'SI') display('SI', false);
    }
    // The previous reader's explicit choice belongs to that visit. A new
    // invitation may set the initial display without replacing the saved choice.
    function newVisit() {
      chosen = false;
      display(globalThis.DiveDisplay?.read() || 'US', false);
    }
    return {
      display,
      welcome,
      newVisit,
      get pro() {
        return enabled;
      },
    };
  }

  /** Home with an edit in progress. Only fixed public destinations leave this tab. */
  function leaveDraft(host, el, received) {
    el('p', 'Keep this tab open to keep your draft. These links open in a new tab.', host);
    if (received)
      el('p', 'To revisit the outing you received, open the link in the original message.', host);
    const links = el('div', '', host, 'slate-destinations');
    for (const [name, hash] of [
      ['Dashboard', 'home'],
      ['All dive sites', 'sites'],
      ['Dive toolbox', 'tools'],
      ['Profile lab', 'lab'],
      ['Classroom', 'classroom'],
      ['Dive replay', 'replay'],
    ]) {
      const link = el('a', name, links, 'ds-home');
      link.href = '../../#' + hash;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
  }
  function about(host, el) {
    siteAbout(host, el, metric, length);
    const link = el('a', 'DiveSlate source & licenses', host);
    link.href = 'https://github.com/xasmodeanx/DiVeslate';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  /** The site and plan share one document and one menu. Bind each control once. */
  function controls($) {
    const all = (sel) => Array.from(document.querySelectorAll(sel));
    const click = (id, fn) => $(id).addEventListener('click', fn);
    const show = (id, visible) => ($(id).hidden = !visible);
    function el(tag, text, parent, cls = '') {
      const node = document.createElement(tag);
      node.className = cls;
      node.textContent = text;
      parent.append(node);
      return node;
    }
    function icon(node, key) {
      // Only statically bundled paths enter the SVG.
      node.innerHTML =
        '<svg class="glyph" aria-hidden="true" viewBox="0 0 24 24">' + shapes[key] + '</svg>';
    }
    all('[data-i]').forEach((n) => icon(n, n.dataset.i));
    const settings = $('settings');
    function closeSettings() {
      settings.open = false;
    }
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#settings') || e.target.closest('#pro')) closeSettings();
    });
    settings.onkeydown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSettings();
        settings.querySelector('summary').focus();
      }
    };
    function fill(id, options) {
      options.forEach((v) => $(id).add(new Option(v, v)));
    }
    function check(parent, key, label, checked = false) {
      const row = el('label', '', $(parent), 'check');
      const box = el('input', '', row);
      box.type = 'checkbox';
      box.id = key;
      box.checked = checked;
      row.append(label);
      return box;
    }
    return { all, click, show, el, icon, settings, closeSettings, fill, check };
  }
  return { mount, controls, metric, length, about, leaveDraft };
})();
