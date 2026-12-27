// DS-REQ-001/010/011/013/014. The catalog selects a guide. Only that guide can read its invitation.
(() => {
  'use strict';
  const { el, box, text, icon, btn, field, section, heading, fmt, asset, register, privateMode } = DS;
  const catalog = DiveCatalog;
  const oldPaths = {
    diveplanner: 'juniper',
    'diveplanner-blueholenm': 'blue-hole',
    'diveplanner-trinidadco': 'trinidad',
  };
  const path = (site) => 'sites/' + site.id + '/';
  const more = (label, href) => el('a', { href, class: 'more' }, label, icon('arrow-right', 17));

  /** Convert a known, absolute outing link to this host's path without sending its fragment to a server. */
  function localInvite(raw) {
    const invalid = 'Paste a complete invitation link from DiveSlate or a supported site guide.';
    let url;
    try {
      url = new URL(raw.trim());
    } catch {
      throw Error(invalid);
    }
    if (
      url.username ||
      url.password ||
      url.hash.length > 4800 ||
      !/^#invite=(?:[123]|bh1)\.[A-Za-z0-9_-]+\.[a-z0-9]{1,7}$/.test(url.hash)
    )
      throw Error(invalid);
    const source = url.pathname.replace(/index\.html$/, '').replace(/\/?$/, '/');
    let site;
    if (url.origin === location.origin)
      site = catalog.find((s) => source === new URL(path(s), location.href).pathname);
    if (!site && url.origin === 'https://xasmodeanx.github.io') {
      const match = /^\/(?:DiVeslate\/sites\/([a-z0-9-]+)|([a-z0-9-]+))\/$/.exec(source);
      if (match) site = catalog.find((s) => s.id === (match[1] || oldPaths[match[2]]));
    }
    if (!site) throw Error(invalid);
    return path(site) + url.hash;
  }

  /** Provide a manual recovery path when an app hands the guest plain text. No link history is stored here. */
  function invitation() {
    const dialog = document.getElementById('notice');
    const input = el('input', {
      type: 'url',
      required: true,
      autocomplete: 'off',
      autocorrect: 'off',
      autocapitalize: 'none',
      spellcheck: 'false',
      placeholder: 'https://…#invite=…',
      maxlength: 5600,
    });
    const error = el('p', { class: 'invalid', role: 'alert' });
    const form = el(
      'form',
      {
        class: 'stack',
        onsubmit: (event) => {
          event.preventDefault();
          try {
            const href = localInvite(input.value);
            input.value = '';
            dialog.close();
            location.assign(href);
          } catch (problem) {
            error.textContent = problem.message;
          }
        },
      },
      field('Invitation link', input),
      error,
      el(
        'p',
        { class: 'muted' },
        'The site guide checks the plan before it opens. Keep links with buddy details within your group.',
      ),
      el(
        'button',
        { type: 'submit', class: 'button primary' },
        'Open invitation',
        icon('arrow-right', 17),
      ),
    );
    DS.message('Join an outing', form);
    dialog.addEventListener(
      'close',
      () => {
        input.value = '';
        form.remove();
      },
      { once: true },
    );
    input.focus();
  }

  /** Catalog cards keep the illustration, place and reference elevation together. */
  function card(site, extended = false) {
    const altitude = el('span', {}, icon('mountain', 15), text(''));
    function refresh() {
      altitude.lastChild.textContent =
        (DS.metric ? fmt(site.altitudeFt * 0.3048, 0) + ' m' : fmt(site.altitudeFt, 0) + ' ft') +
        ' elevation';
    }
    DS.listen(document, 'diveunits', refresh);
    refresh();
    return el(
      'a',
      { href: path(site), class: 'site-card' },
      box(
        'cover',
        el('img', { src: asset(site.cover), alt: '', width: 1100, height: 512, decoding: 'async' }),
        text([icon('box', 14), '3D'], 'cover-tag'),
      ),
      box(
        'site-copy',
        box('place', icon('map-pin', 14), site.location),
        box('name-line', el(extended ? 'h2' : 'h3', {}, site.name), icon('arrow-up-right', 20)),
        extended && el('p', { class: 'description' }, site.intro),
        box('details', altitude, text([icon('waves', 15), site.kind])),
      ),
    );
  }
  function quick(label, subtitle, shape, href, tint = '') {
    return el(
      'a',
      { href, class: 'quick ' + tint },
      box('symbol', icon(shape, 23)),
      box('quick-copy', el('strong', {}, label), el('small', {}, subtitle)),
      icon('chevron-right', 18),
    );
  }
  const shortcuts = () =>
    box(
      'quick-grid',
      quick('Nitrox & MOD', 'Oxygen limits', 'cylinder', '#tools/mod'),
      quick('SAC & RMV', 'Gas consumption', 'gauge', '#tools/sac', 'aqua'),
      quick('Weight check', 'Starting ballast', 'weight', '#tools/weight', 'amber'),
      quick('No-stop limits', 'Profile study', 'timer', '#tools/ndl', 'iris'),
    );

  function dashboard(root) {
    root.append(
      el(
        'section',
        { class: 'hero', 'aria-label': 'Dive planner' },
        el('img', { src: asset('descent.webp'), alt: '', class: 'hero-image', fetchpriority: 'high' }),
        box(
          'hero-copy',
          text([icon('compass', 18), 'Dive planner'], 'eyebrow'),
          el('h1', { tabindex: -1 }, 'Where are we diving?'),
          el('p', {}, 'Explore a site in 3D, plan your dive and share the outing with your team.'),
          box(
            'actions',
            el('a', { href: '#sites', class: 'button primary' }, 'Plan a dive', icon('arrow-right', 18)),
            btn('Open invitation', invitation, 'link', 'button glass'),
          ),
        ),
      ),
      el(
        'section',
        { class: 'group' },
        section('Dive sites', more('View all sites', '#sites')),
        box(
          'site-grid',
          catalog.slice(0, 3).map((s) => card(s)),
        ),
      ),
      el(
        'section',
        { class: 'group' },
        section('Quick tools', more('Open toolbox', '#tools')),
        shortcuts(),
      ),
      el(
        'section',
        { class: 'group' },
        section('In the classroom', more('All experiments', '#classroom')),
        box(
          'feature-grid',
          quick(
            'Inside a regulator',
            'Separate the stages and follow a breath.',
            'boxes',
            '#classroom/regulator',
            'amber',
          ),
          quick('Boyle’s law', 'Take an air pocket down with you.', 'flask-conical', '#classroom/boyle'),
          quick(
            'Teach a lesson',
            'Step through a deck and pause to experiment.',
            'presentation',
            '#teach',
            'iris',
          ),
        ),
      ),
    );
  }
  function sites(root) {
    const list = box(
      'site-grid catalog',
      catalog.map((s) => card(s, true)),
    );
    const count = el('span', { role: 'status', class: 'muted' });
    const query = el('input', {
      type: 'search',
      placeholder: 'Search by site, city or landmark',
      autocomplete: 'off',
      'aria-label': 'Find a dive site',
    });
    const types = DS.select(
      [['', 'All water types'], ...Array.from(new Set(catalog.map((s) => s.kind))).map((k) => [k, k])],
      '',
      update,
      { 'aria-label': 'Water type' },
    );
    const clear = () => {
      query.value = '';
      types.value = '';
      update();
      query.focus();
    };
    const empty = box(
      'empty',
      el('h2', {}, 'No matching sites'),
      btn('Clear filters', clear, 'rotate-ccw'),
    );
    function update() {
      let matches = 0;
      const matchesSite = DS.match(query.value);
      catalog.forEach((site, i) => {
        const show =
          (!types.value || site.kind === types.value) &&
          matchesSite(site.name, site.location, site.kind, site.landmark, site.intro);
        list.children[i].hidden = !show;
        if (show) matches++;
      });
      count.textContent = matches + ' site' + (matches === 1 ? '' : 's');
      empty.hidden = matches !== 0;
    }
    query.oninput = update;
    update();
    root.append(
      heading(
        'Dive planner',
        'Choose a dive site',
        'Take a guided tour, explore in 3D or create a plan for your group.',
        btn('Open invitation', invitation, 'link'),
      ),
      box('filters', box('search-input', icon('search', 19), query), types, count),
      list,
      empty,
      box(
        'split-panel',
        box('symbol', icon('share-2')),
        box(
          '',
          el('h2', {}, 'Organizing an outing?'),
          el(
            'p',
            {},
            'Open a site and choose Create a plan. Review the guest copy before you send it. If anything changes, send your group a new link.',
          ),
        ),
      ),
      el(
        'p',
        { class: 'muted footnote' },
        'Covers are illustrations. Elevations and underwater features are references for learning. Check current conditions, access and the actual plan with your guide.',
      ),
    );
  }
  if (!privateMode) {
    register('home', 'Dashboard', 'layout-dashboard', dashboard);
    register('sites', 'Dive sites', 'map', sites, '3D guides and group plans');
    for (const s of catalog)
      DS.commands.push({ label: s.name, subtitle: s.location, shape: 'map-pin', href: path(s) });
    DS.commands.push({
      label: 'Open invitation',
      shape: 'link',
      subtitle: 'Join a shared outing',
      action: invitation,
    });
  }
})();
