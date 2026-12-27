// DS-REQ-030/031/034. Classroom and the dedicated lesson view mount the same demonstrations.
(() => {
  'use strict';
  const { el, box, text, icon, select, heading, link, asset } = DS;
  const { experiments, mount } = DS.experiments;
  const cards = [...experiments.values()];
  const posters = Object.freeze([
    'basin',
    'boyle',
    'buoyancy',
    'color-path',
    'dalton',
    'depth-band',
    'ears',
    'frames',
    'henry',
    'lane',
    'regulator',
    'shell-view',
    'sky-window',
    'temperature',
    'trim',
  ]);
  const sources = {
    regulator: [
      'DAN · How regulators deliver a breath',
      'https://dan.org/alert-diver/article/breathe-in-breathe-out/',
    ],
    ears: [
      'DAN · Equalization guidelines',
      'https://dan.org/safety-prevention/diver-safety/divers-blog/ear-equalization-guidelines-for-scuba-divers/',
    ],
    dalton: ['DAN · Breathing gases', 'https://dan.org/alert-diver/article/breathing-gases/'],
    henry: ['ZH-L16 model notes', 'https://wrobell.dcmod.org/decotengu/_modules/decotengu/model.html'],
    'sky-window': [
      'University of Arizona · Snell’s window',
      'https://wp.optics.arizona.edu/oscoutreach/snells-window/',
    ],
    'shell-view': [
      'OpenStax · Apparent depth',
      'https://openstax.org/books/university-physics-volume-3/pages/2-3-images-formed-by-refraction',
    ],
    'color-path': [
      'NASA · Absorption in pure water (PDF)',
      'https://oceandata.sci.gsfc.nasa.gov/files/resources/docs/technical/volivch1err1.pdf#page=3',
    ],
    trim: [
      'Lautrup · Buoyancy and balance (PDF)',
      'https://cns.gatech.edu/~predrag/GTcourses/PHYS-4421-04/lautrup/book/buoyancy.pdf',
    ],
  };
  function index(root) {
    root.append(
      heading(
        'Interactive lessons',
        'Classroom',
        'Start with a prediction. Change one thing, rotate the model and let the class explain what happened.',
        link('Teach a lesson', '#teach', 'presentation'),
      ),
    );
    const list = box('demo-gallery');
    const choice = select(
      [['', 'All subjects'], ...[...new Set(cards.map((c) => c.tag))].map((tag) => [tag, tag])],
      '',
      render,
      { 'aria-label': 'Filter experiments' },
    );
    const count = text('', 'muted small');
    root.append(box('filters', choice, count), list);
    function render() {
      const visible = cards.filter((c) => !choice.value || c.tag === choice.value);
      count.textContent = visible.length + ' experiment' + (visible.length === 1 ? '' : 's');
      list.replaceChildren(
        ...visible.map((c) => {
          const cover = box('demo-thumbnail', icon(c.shape, 54));
          const pictures = typeof DiveLessons !== 'undefined' && DiveLessons.predictions;
          const src = pictures && asset('demo-' + c.id + (pictures[c.id] ? '-start' : '') + '.webp');
          if (src && posters.includes(c.id)) {
            const img = el('img', { src, alt: '', loading: 'lazy', decoding: 'async' });
            img.onerror = () => img.remove();
            cover.append(img);
          }
          cover.append(text(c.tag, 'badge'), box('play-symbol', icon('play', 17)));
          return el(
            'a',
            { href: '#classroom/' + c.id, class: 'demo-card' },
            cover,
            box(
              'demo-card-info',
              box('lab-row', el('h2', {}, c.title), icon('arrow-up-right', 18)),
              el('p', {}, c.description),
            ),
          );
        }),
      );
    }
    render();
  }
  function open(root, [id, ...extra]) {
    const spec = experiments.get(id);
    if (extra.length || (id && !spec)) {
      root.append(
        heading(
          'Classroom',
          'Experiment unavailable',
          'This activity didn’t load or the link is out of date. Reload this page or choose an available experiment.',
          link('All experiments', '#classroom', 'arrow-left'),
        ),
      );
      return;
    }
    if (!spec) {
      index(root);
      return;
    }
    const host = box('experiment-host');
    const next = select(
      cards.map((c) => [c.id, c.title]),
      id,
      (value) => {
        location.hash = 'classroom/' + value;
      },
      { 'aria-label': 'Choose an experiment' },
    );
    root.append(
      box(
        'tool-back experiment-picker',
        link('All experiments', '#classroom', 'arrow-left', 'more'),
        next,
      ),
      heading(spec.tag, spec.title, spec.description),
      host,
    );
    const done = mount(host, id);
    DS.onLeave(done);
    const [name, href] = sources[id] || [
      'Model notes',
      'https://github.com/xasmodeanx/DiVeslate/blob/main/docs/MODEL.md',
    ];
    root.append(
      box(
        'group actions',
        link('Teach a lesson', '#teach/' + id, 'presentation'),
        document.documentElement.dataset.mode !== 'public'
          ? text(name, 'small muted')
          : el(
              'a',
              { class: 'more', href, target: '_blank', rel: 'noopener noreferrer' },
              name,
              icon('external-link', 16),
            ),
      ),
    );
  }
  DS.register(
    'classroom',
    'Classroom',
    'graduation-cap',
    open,
    'Interactive 3D experiments for a class',
    ['demos', 'demonstrations', 'class demos', 'illustrations'],
  );
  const subjects = {
    regulator: [
      'regulators',
      'first stage',
      'second stage',
      'gear',
      'explode',
      'breathing',
      'how a regulator works',
    ],
    boyle: ['gas laws', 'Boyle', 'volume', 'compression', 'air spaces'],
    buoyancy: ['Archimedes', 'displacement', 'lift', 'neutral buoyancy'],
    henry: ['Henry', 'dissolved gas', 'offgassing', 'off gas', 'tissues'],
    dalton: [
      'Dalton',
      'oxygen partial pressure',
      'ppO2 demo',
      'MOD demo',
      'maximum operating depth demo',
    ],
    temperature: ['Charles', 'Gay Lussac', 'gas laws', 'heat'],
    ears: [
      'ear',
      'equalization',
      'equalisation',
      'equalize',
      'equalise',
      'ear drum',
      'middle ear',
      'ears',
    ],
    frames: ['platform', 'perspective'],
    lane: ['pool', 'pool length', 'distance'],
    basin: ['reservoir', 'water level', 'shoreline'],
    'depth-band': ['depth', 'log', 'profile', 'depth band'],
    'sky-window': ['optics', 'Snell', 'window', 'refraction', 'reflection', 'critical angle', 'horizon'],
    'shell-view': ['optics', 'shell', 'pearl', 'apparent depth', 'refraction', 'light path'],
    'color-path': [
      'color',
      'colour',
      'absorption',
      'wavelength',
      'dive light',
      'torch',
      'red light',
      'green light',
      'blue light',
    ],
    trim: ['trim', 'balance', 'pitch', 'center of gravity', 'buoyancy', 'weight distribution', 'torque'],
  };
  for (const spec of cards)
    DS.commands.push({
      href: '#classroom/' + spec.id,
      label: spec.title,
      shape: spec.shape,
      subtitle: spec.description,
      tags: subjects[spec.id],
    });
})();
