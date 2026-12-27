// DS-REQ-004/005/022. DOM builders accept text by default, including all owner data.
globalThis.DS = (() => {
  'use strict';
  const privateMode = document.documentElement.dataset.mode === 'owner' && location.protocol === 'file:';
  const publicMode = document.documentElement.dataset.mode === 'public';
  const pages = new Map();
  const labels = new Map();
  const commands = [];
  const disposers = [];
  let units = publicMode ? DiveDisplay.read() : 'US';

  /** Construct one native element. Only code provides attribute names, event functions or destinations. */
  function el(tag, options = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(options)) {
      if (value === null || value === undefined) continue;
      if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
      else if (key === 'class') node.className = value;
      else if (key === 'value' || key === 'checked' || key === 'disabled' || key === 'hidden')
        node[key] = value;
      else node.setAttribute(key, value);
    }
    node.append(...children.flat(Infinity).filter((x) => x != null && x !== false));
    return node;
  }

  /** Create a decorative icon exclusively from bundled Lucide shapes. */
  function icon(name, size = 20) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const attrs = {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 1.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
      class: 'glyph',
    };
    for (const [key, value] of Object.entries(attrs)) svg.setAttribute(key, value);
    svg.innerHTML = Object.hasOwn(DiveGlyphs, name) ? DiveGlyphs[name] : DiveGlyphs['circle-dot'];
    return svg;
  }

  /** Only build-listed dashboard artwork and renderer scripts can load by URL. */
  function publicAsset(path) {
    const keys = globalThis.DiveAssetVersions;
    if (!publicMode || !keys || !Object.hasOwn(keys, path)) return null;
    if (!/^(?:assets\/[a-z0-9-]+\.(?:svg|webp)|vendor\/(?:three\.min|OrbitControls)\.js)$/.test(path))
      return null;
    const key = keys[path];
    return typeof key === 'string' && /^[a-f0-9]{16}$/.test(key) ? path + '?ds=' + key : null;
  }

  /** Public assets use relative URLs on Pages. The private file resolves only embedded resources. */
  function asset(name) {
    if (!/^[a-z0-9-]+\.(svg|webp)$/.test(name)) throw Error('Unknown asset');
    return !publicMode ? globalThis.DiveArtwork?.[name] || '' : publicAsset('assets/' + name);
  }
  const box = (cls, ...items) => el('div', { class: cls }, ...items);
  const text = (value, cls = '') => el('span', { class: cls }, value);
  const btn = (label, action, shape, cls = 'button') =>
    el('button', { class: cls, type: 'button', onclick: action }, shape && icon(shape), label);
  const link = (label, href, shape, cls = 'button') =>
    el('a', { class: cls, href }, shape && icon(shape), label);
  const tool = (name, shape, action, extra = {}) =>
    el(
      'button',
      {
        type: 'button',
        class: 'icon-button',
        title: name,
        'aria-label': name,
        onclick: action,
        ...extra,
      },
      icon(shape),
    );
  const badge = (label, shape, cls = '') => text([shape && icon(shape, 15), label], 'badge ' + cls);
  const section = (title, extra) => box('section-title', el('h2', {}, title), extra);
  const heading = (eyebrow, title, desc, action) =>
    el(
      'header',
      { class: 'heading' },
      box(
        'heading-text',
        eyebrow && text(eyebrow, 'eyebrow'),
        el('h1', { tabindex: -1 }, title),
        desc && el('p', {}, desc),
      ),
      action,
    );
  const callout = (title, body, kind = 'info') =>
    box(
      'callout ' + kind,
      icon(kind === 'warn' ? 'circle-alert' : 'info', 20),
      box('callout-text', el('strong', {}, title), el('p', {}, body)),
    );
  const field = (label, input, note) =>
    el('label', { class: 'field' }, text(label), input, note && el('small', {}, note));
  const select = (items, current, action, attrs = {}) => {
    const node = el(
      'select',
      { onchange: (e) => action?.(e.target.value), ...attrs },
      items.map(([value, label]) => el('option', { value }, label)),
    );
    if (current != null) node.value = current;
    return node;
  };
  /** Number formatted in the interface locale. Missing/invalid values have no numeric fallback. */
  const fmt = (value, digits = 1) =>
    Number.isFinite(value) ? value.toLocaleString('en-US', { maximumFractionDigits: digits }) : '—';
  const depth = (m, digits = 1) =>
    Number.isFinite(m)
      ? fmt(units === 'SI' ? m : m / 0.3048, digits) + (units === 'SI' ? ' m' : ' ft')
      : '—';
  const temp = (c, digits = 1) =>
    Number.isFinite(c)
      ? fmt(units === 'SI' ? c : c * 1.8 + 32, digits) + (units === 'SI' ? ' °C' : ' °F')
      : '—';
  const pressure = (bar, digits = 0) =>
    Number.isFinite(bar)
      ? fmt(units === 'SI' ? bar : bar / 0.06894757293168, digits) + (units === 'SI' ? ' bar' : ' psi')
      : '—';

  /** Treat typography as equivalent in local labels (ppO₂, ppO2, Bühlmann).
   * Restricted source search has its own indexing and citation rules. */
  const normalize = (value) =>
    String(value ?? '')
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  function match(query) {
    const phrase = normalize(query),
      keys = phrase.split(' ');
    return (...fields) => {
      const values = fields.map(normalize);
      const compact = values.map((v) => v.replaceAll(' ', ''));
      return keys.every((word) => compact.some((v) => v.includes(word)));
    };
  }
  function findCommands(value) {
    const query = normalize(value),
      matches = match(query);
    if (!query) return commands;
    const results = [];
    for (const c of commands) {
      const title = normalize(c.label);
      const key = normalize(c.href?.split('/').at(-1));
      const tags = c.tags || [];
      if (!matches(title, key, c.subtitle, ...tags)) continue;
      const rank =
        title === query
          ? 0
          : key === query || tags.some((t) => normalize(t) === query)
            ? 1
            : title.startsWith(query)
              ? 2
              : matches(title)
                ? 3
                : 4;
      results.push({ rank, c });
    }
    return results.sort((a, b) => a.rank - b.rank).map((row) => row.c);
  }
  /** Register a route and searchable title. All paths are authored locally. */
  function register(path, label, shape, view, subtitle = '', tags = []) {
    if (pages.has(path)) throw Error('Duplicate route ' + path);
    pages.set(path, view);
    labels.set(path, { label, shape });
    commands.push({ label, shape, href: '#' + path, subtitle, tags });
  }
  if (publicMode)
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) setUnits(DiveDisplay.read());
    });
  function setUnits(next) {
    if (!['US', 'SI'].includes(next) || next === units) return;
    units = next;
    if (publicMode) DiveDisplay.save(next);
    document.dispatchEvent(new CustomEvent('diveunits', { detail: next }));
  }
  /** Assign page lifetimes to observers, global listeners and WebGL resources. */
  function onLeave(dispose) {
    disposers.push(dispose);
  }
  function clear() {
    while (disposers.length) {
      const fn = disposers.pop();
      try {
        fn();
      } catch {
        /* Continue clearing the rest of the view. */
      }
    }
    try {
      globalThis.speechSynthesis?.cancel();
    } catch {
      /* Audio support cannot block clearing a view. */
    }
  }
  function listen(target, event, fn, options) {
    target.addEventListener(event, fn, options);
    onLeave(() => target.removeEventListener(event, fn, options));
  }
  /** Watch the local review day even when a document is already open. A
   * suspended tab must recheck when shown. Callers also check on each action. */
  function watchReview(current, withdraw) {
    let timer,
      stopped = false;
    function stop() {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('pageshow', check);
      window.removeEventListener('focus', check);
    }
    function check() {
      if (stopped) return false;
      clearTimeout(timer);
      const now = new Date();
      let valid = false;
      try {
        valid = current(now);
      } catch {
        /* A failed review closes the view. */
      }
      if (!valid) {
        stop();
        withdraw();
        return false;
      }
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      timer = setTimeout(check, Math.max(1, midnight - now));
      return true;
    }
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    window.addEventListener('focus', check);
    check();
    return { stop, check };
  }
  function message(title, body, extra) {
    const dialog = document.getElementById('notice');
    const close = tool('Close', 'x', () => dialog.close());
    dialog.replaceChildren(
      box('dialog-heading', el('h2', { id: 'notice-title' }, title), close),
      body,
      extra || '',
    );
    dialog.showModal();
    close.focus();
  }
  /** Use physical values on the thumb. Keys step through discrete observations, including coincident events. */
  function steps(slider, count, current, move) {
    slider.addEventListener('keydown', (event) => {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      const page = Math.max(1, Math.round((count - 1) / 10));
      const offsets = {
        ArrowRight: 1,
        ArrowUp: 1,
        ArrowLeft: -1,
        ArrowDown: -1,
        PageUp: page,
        PageDown: -page,
        Home: -count,
        End: count,
      };
      if (!Object.hasOwn(offsets, event.key)) return;
      event.preventDefault();
      // A preset can sit between ticks. The next key should reach the
      // adjacent tick in that direction without skipping it.
      const delta = offsets[event.key];
      const at = delta > 0 ? Math.floor(current()) : Math.ceil(current());
      move(Math.min(count - 1, Math.max(0, at + delta)));
    });
  }
  return {
    el,
    box,
    text,
    icon,
    asset,
    publicAsset,
    btn,
    link,
    tool,
    badge,
    section,
    heading,
    callout,
    field,
    select,
    fmt,
    depth,
    temp,
    pressure,
    register,
    pages,
    commands,
    labels,
    clear,
    onLeave,
    listen,
    watchReview,
    message,
    steps,
    privateMode,
    match,
    findCommands,
    get units() {
      return units;
    },
    get metric() {
      return units === 'SI';
    },
    setUnits,
  };
})();
