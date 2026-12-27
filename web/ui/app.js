// DS-REQ-001/002/004/022. Routing owns focus and lifetime. No itinerary or owner input enters history.
(() => {
  'use strict';
  const { el, box, btn, tool, text, icon, asset, link, privateMode: owner } = DS;
  const root = document.getElementById('content');
  const rail = document.getElementById('rail');
  const top = document.getElementById('top');
  const foot = document.getElementById('foot');
  const menu = document.getElementById('menu');
  const find = document.getElementById('find');
  const dock = document.getElementById('dock');
  const home = owner ? 'private' : 'home';
  const groups = owner
    ? [
        ['Workspace', ['private', 'replay', 'schedule', 'reference']],
        ['Teaching', ['teach', 'classroom']],
        ['Planning', ['tools', 'lab']],
      ]
    : [
        ['Explore', ['home', 'sites', 'tools', 'lab']],
        ['Teach', ['classroom', 'teach']],
        ['Personal', ['replay', 'schedule', 'reference']],
      ];
  const brand = () =>
    el(
      'a',
      { class: 'brand', href: '#' + home, 'aria-label': 'DiveSlate home' },
      el('img', { src: asset('mark.svg'), width: 39, height: 39, alt: '' }),
      text(['Dive', text('Slate')]),
    );
  function navLink(key) {
    const row = DS.labels.get(key);
    if (!row) return null;
    return el(
      'a',
      { class: 'nav-link', href: '#' + key, 'data-dest': key },
      icon(row.shape),
      text(row.label),
    );
  }
  function menuBody() {
    return el(
      'nav',
      { 'aria-label': 'Main navigation' },
      groups.map(
        ([label, keys]) =>
          keys.some((k) => DS.pages.has(k)) &&
          box('nav-group', text(label, 'nav-title'), keys.map(navLink)),
      ),
    );
  }
  function privacy() {
    if (owner) return btn('Lock workspace', DS.lock, 'lock-keyhole', 'private-link');
    return el(
      'a',
      { class: 'private-link', href: '#private', 'data-dest': 'private' },
      icon(owner ? 'shield-check' : 'lock-keyhole', 19),
      text(owner ? 'Offline workspace' : 'Private workspace'),
      icon('chevron-right', 16),
    );
  }
  function help() {
    const source = owner
      ? null
      : el(
          'a',
          {
            href: 'https://github.com/xasmodeanx/DiVeslate',
            target: '_blank',
            rel: 'noopener noreferrer',
            class: 'more',
          },
          'Source & licenses',
          icon('external-link', 16),
        );
    DS.message(
      'About DiveSlate',
      box(
        'stack',
        el(
          'p',
          {},
          'Use the guides to get oriented and discuss a plan with your group. Terrain blends observations and illustrations. Conditions and access can change.',
        ),
        DS.callout(
          'For study and discussion',
          'Use your training, an appropriate dive computer and qualified guidance for real dives. Technical profiles and changes in altitude need independent review.',
          'warn',
        ),
        el(
          'p',
          {},
          owner
            ? 'This file runs locally. Protect it and its contents like the originals. Close it before handing someone your device.'
            : 'This dashboard is public. Personal records and course files stay in a separate offline workspace.',
        ),
        source,
      ),
    );
  }
  const segment = (unit, label) =>
    el(
      'button',
      {
        type: 'button',
        'aria-pressed': String(unit === DS.units),
        'data-unit': unit,
        onclick: () => DS.setUnits(unit),
      },
      label,
    );
  const picker = box('unit-picker', segment('US', 'Imperial'), segment('SI', 'Metric'));
  picker.setAttribute('role', 'group');
  picker.setAttribute('aria-label', 'Display units');
  document.addEventListener('diveunits', () => {
    for (const b of picker.children) b.setAttribute('aria-pressed', String(b.dataset.unit === DS.units));
  });
  const crumbs = el('div', { class: 'crumb' });
  rail.replaceChildren(
    brand(),
    menuBody(),
    box('rail-end', privacy(), btn('Help & about', help, 'circle-help', 'about')),
  );
  menu.replaceChildren(
    box(
      'dialog-heading',
      brand(),
      tool('Close navigation', 'x', () => menu.close()),
    ),
    menuBody(),
    privacy(),
    btn(
      'Help & about',
      () => {
        menu.close();
        help();
      },
      'circle-help',
      'about',
    ),
  );
  const openMenu = () => menu.showModal();
  menu.addEventListener('click', (e) => {
    if (e.target.closest('a')) menu.close();
  });
  top.replaceChildren(
    box('mobile-logo', brand()),
    crumbs,
    box(
      'top-controls',
      el(
        'button',
        { class: 'find-button', type: 'button', onclick: openFinder, 'aria-label': 'Search DiveSlate' },
        icon('search', 18),
        text('Search'),
        el('kbd', {}, '/'),
      ),
      picker,
      tool('All pages', 'menu', openMenu, { class: 'icon-button mobile-menu' }),
    ),
  );
  dock.replaceChildren(
    ...(owner ? ['private', 'replay', 'schedule', 'teach'] : ['home', 'sites', 'tools', 'classroom'])
      .filter((key) => DS.pages.has(key))
      .map((key) => {
        const nav = navLink(key);
        nav.lastChild.textContent =
          {
            home: 'Home',
            sites: 'Sites',
            tools: 'Tools',
            private: 'Home',
            replay: 'Dives',
            schedule: 'Classes',
            teach: 'Teach',
          }[key] || DS.labels.get(key).label;
        return nav;
      }),
    btn('More', openMenu, 'menu', 'nav-link'),
  );
  foot.replaceChildren(
    text(owner ? 'Private · This device only' : 'DiveSlate · Planning & education'),
    btn('About & limits', help, 'info', 'plain-button'),
  );
  /** Search a catalog of public commands only. Never index or announce owner records. */
  function clearFinder() {
    const input = find.querySelector('input');
    if (input) input.value = '';
    find.replaceChildren();
  }
  // A queued close from an older dialog cannot erase a newly opened search.
  find.addEventListener('close', () => {
    if (!find.open) clearFinder();
  });
  document.addEventListener('diveslate-lock', clearFinder);
  window.addEventListener('pagehide', clearFinder);
  function openFinder() {
    const results = box('search-results');
    const input = el('input', {
      type: 'search',
      'aria-label': 'Search',
      placeholder: 'Find a site, tool or lesson…',
      autocomplete: 'off',
      spellcheck: 'false',
      autocorrect: 'off',
      autocapitalize: 'none',
    });
    function update() {
      const options = DS.findCommands(input.value);
      results.replaceChildren(
        ...options.map((c) => {
          const attrs = {
            class: 'command',
            onclick: () => {
              find.close();
              c.action?.();
            },
          };
          return el(
            c.action ? 'button' : 'a',
            c.action ? { ...attrs, type: 'button' } : { ...attrs, href: c.href },
            icon(c.shape),
            box('', el('strong', {}, c.label), c.subtitle && el('small', {}, c.subtitle)),
            icon('arrow-up-right', 16),
          );
        }),
      );
      if (!options.length)
        results.append(el('p', { role: 'status', class: 'muted' }, 'No matches. Try another word.'));
    }
    input.oninput = update;
    input.onkeydown = (e) => {
      if (e.isComposing) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        find.close();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        results.querySelector('a,button')?.click();
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        results.querySelector('a,button')?.focus();
      }
    };
    find.replaceChildren(
      box(
        'dialog-heading',
        box('search-input', icon('search'), input),
        tool('Close search', 'x', () => find.close()),
      ),
      results,
    );
    update();
    find.showModal();
    input.focus();
  }
  document.addEventListener('keydown', (event) => {
    if (
      document.body.classList.contains('locked') ||
      event.defaultPrevented ||
      event.altKey ||
      event.isComposing ||
      document.querySelector('dialog[open]') ||
      document.body.classList.contains('presenting')
    )
      return;
    if (event.target.closest?.('input,select,textarea,[contenteditable=true]')) return;
    if (event.key === '/' || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k')) {
      event.preventDefault();
      openFinder();
    }
  });
  /** Resolve only known routes. Closing a lesson also ends the presentation before private content can mount. */
  function route() {
    if (DS.guard && !DS.vault) {
      for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
      DS.clear();
      document.getElementById('notice').replaceChildren();
      document.body.classList.remove('presenting');
      if (DS.guard(root)) return;
    }
    if (location.hash === '#content') {
      root.focus();
      history.replaceState(null, '', location.pathname + location.search + (root.dataset.path || ''));
      return;
    }
    const [key, ...tail] = (location.hash.slice(1) || home).split('/');
    const path = DS.pages.has(key) ? key : home;
    if (!DS.pages.has(path)) {
      root.replaceChildren(
        DS.callout(
          'Workspace unavailable',
          'Open your original DiveSlate file from this device.',
          'warn',
        ),
      );
      return;
    }
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
    DS.clear();
    document.body.classList.remove('presenting');
    root.replaceChildren();
    root.dataset.path = '#' + path + (path === key && tail.length ? '/' + tail.join('/') : '');
    root.dataset.view = path;
    for (const n of document.querySelectorAll('[data-dest]')) {
      if (n.dataset.dest === path) n.setAttribute('aria-current', 'page');
      else n.removeAttribute('aria-current');
    }
    const { label, shape } = DS.labels.get(path);
    document.title = label + ' · DiveSlate';
    crumbs.replaceChildren(icon(shape, 21), text(label));
    try {
      // Check the loaded calculation contract here too. A previous editor
      // can bypass the guards in the current input and result views.
      const study = key === 'lab' || (key === 'tools' && tail[0] === 'ndl');
      if (study && (typeof DivePlanning === 'undefined' || DivePlanning?.intervalVersion !== 1)) {
        const road = key === 'lab' && tail[0] === 'road';
        root.append(
          box(
            'stack',
            DS.heading(
              'Model study',
              road ? 'Road study' : key === 'lab' ? 'Profile lab' : 'No-stop study',
              'This page needs the shared calculation engine.',
            ),
            DS.callout(
              road ? 'No route comparison' : 'No result',
              'The interval check is unavailable. Reload this edition before studying a profile.',
              'warn',
            ),
            box('actions', link('Toolbox', '#tools', 'calculator')),
          ),
        );
      } else DS.pages.get(path)(root, path === key ? tail : []);
    } catch {
      DS.clear();
      root.replaceChildren(
        DS.callout('This view couldn’t open', 'Try reloading the page. No result is available.', 'warn'),
        link('Back to home', '#' + home, 'arrow-left'),
      );
    }
    window.scrollTo(0, 0);
    if (eventCount++ > 0) (root.querySelector('h1[tabindex]') || root).focus({ preventScroll: true });
  }
  let eventCount = 0;
  window.addEventListener('hashchange', route);
  document.addEventListener('diveslate-open', route);
  document.addEventListener('diveslate-lock', route);
  document.querySelector('.skip').onclick = (e) => {
    e.preventDefault();
    root.focus();
  };
  window.addEventListener('pagehide', () => {
    globalThis.speechSynthesis?.cancel();
    document.querySelectorAll('video,audio').forEach((node) => node.pause());
  });
  route();
})();
