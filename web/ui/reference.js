// DS-REQ-040–043. Private companion to the Codex skill. Results remain evidence, never a generated rule.
(() => {
  'use strict';
  const { el, text, box, icon, btn, link, heading, callout, section, privateMode: owner } = DS;
  const R = DiveReference;
  const label = {
    student: 'Student',
    instructor: 'Instructor',
    standards: 'Standards',
    peg: 'PEG',
    itc: 'ITC',
    other: 'Other',
    bulletin: 'Bulletin',
  };
  const cite = (item) => item.title + ' · ' + item.program + ' · ' + item.edition + ' · ' + item.locator;
  function intro(root) {
    const setup = box(
      'panel stack ref-setup',
      box('symbol', icon('book-open-text', 25)),
      el('h2', {}, owner ? 'No approved sources loaded' : 'Ask from your owner workspace'),
      el(
        'p',
        {},
        'Prepare the documents you’re authorized to copy, index and use in Codex. Include standards, updates, instructor and student materials, PEGs and ITC.',
      ),
      el(
        'p',
        {},
        'Open Codex and start your question with ',
        el('code', {}, '$ssi-oracle'),
        '. Name the program and teaching setting.',
      ),
      callout(
        'Check before teaching',
        'Review each cited passage in its current edition. A gap or conflicting source needs follow-up.',
      ),
      !owner &&
        el(
          'a',
          {
            class: 'more',
            href: 'https://github.com/xasmodeanx/DiVeslate/blob/main/docs/WORKSPACE.md',
            rel: 'noreferrer noopener',
            target: '_blank',
          },
          'Set up a private library',
          icon('external-link', 16),
        ),
    );
    const example = box(
      'panel stack sample-citations',
      text('Fictional example', 'eyebrow'),
      el('h2', {}, 'Which flag goes on the model boat?'),
      el('p', {}, 'Choose the flag with two stripes. Both the activity sheet and the slide identify it.'),
      ...[
        ['Activity sheet', 'Page 3', 'Match the model boat to its two-striped flag.'],
        ['Workshop slides', 'Slide 8', 'The boat’s flag has two stripes.'],
      ].map(([title, page, excerpt]) =>
        box(
          'source-quote',
          el('strong', {}, title),
          text('Practice edition · ' + page, 'small muted'),
          el('p', {}, excerpt),
        ),
      ),
      el(
        'small',
        { class: 'muted' },
        'These examples illustrate citations. They contain no SSI course material.',
      ),
    );
    root.append(box('offline-guide', setup, example));
  }
  /** Always replace the previous question and hits on edit. Never put either in the URL or browser history. */
  function library(root, records) {
    const info = R.status(records);
    const inventory = el(
      'details',
      { class: 'panel source-list' },
      el(
        'summary',
        {},
        info.documents.length + ' searchable sources · ' + info.excluded.length + ' excluded',
      ),
    );
    const sources = box('sources');
    for (const item of info.documents) {
      sources.append(
        box(
          'source-entry',
          text(label[item.kind] || 'Reference', 'badge'),
          box('', el('strong', {}, item.title), el('p', {}, item.program + ' · ' + item.edition)),
          text(
            item.state === 'current'
              ? item.passages + ' passages' + (item.gaps.length ? ' · ' + item.gaps.length + ' gaps' : '')
              : item.state,
            'small muted',
          ),
        ),
      );
    }
    const omitted = new Map();
    for (const { state } of info.excluded) omitted.set(state, 1 + (omitted.get(state) || 0));
    for (const [reason, count] of omitted)
      sources.append(el('p', { class: 'small muted' }, count + ' excluded · ' + reason));
    if (omitted.size)
      sources.append(
        el(
          'p',
          { class: 'small muted' },
          'See the source inventory on your own device for details of excluded material.',
        ),
      );
    inventory.append(sources);
    root.append(
      box(
        'stack',
        text('Inventory reviewed ' + info.reviewed + ' · Review by ' + info.reviewBy, 'small muted'),
        inventory,
      ),
    );
    if (info.flags.length)
      root.append(callout('Check the source coverage', info.flags.join('. ') + '.', 'warn'));
    if (info.expired || !info.documents.length) {
      root.append(
        callout(
          'Refresh this copy',
          'Review your sources and permissions, then build a new workspace. No search is active.',
        ),
      );
      return;
    }
    const query = el('input', {
      type: 'search',
      maxlength: 500,
      autocomplete: 'off',
      spellcheck: 'false',
      placeholder: 'Search across all approved text',
      'aria-label': 'Find passages',
    });
    const results = box('ref-results');
    const summary = el('p', { class: 'muted small', role: 'status' });
    const actions = box('actions');
    const form = el(
      'form',
      {
        class: 'ref-form',
        onsubmit: (event) => {
          event.preventDefault();
          find(0);
        },
      },
      query,
      el('button', { type: 'submit', class: 'button primary' }, icon('search', 17), 'Find sources'),
    );
    let searchText = '';
    let active = true;
    let review;
    function clear() {
      results.replaceChildren();
      actions.replaceChildren();
      summary.replaceChildren();
      searchText = '';
    }
    function withdraw() {
      if (!active) return;
      active = false;
      review?.stop();
      clear();
      query.value = '';
      query.disabled = true;
      form.querySelector('button').disabled = true;
      summary.textContent = 'This copy needs a new review. No results are available.';
    }
    function render(part) {
      const current = box('passage');
      const details = el(
        'details',
        { class: 'panel reference-hit' },
        el(
          'summary',
          {},
          text(label[part.kind] || 'Reference', 'badge'),
          el('strong', {}, part.title),
          text(part.edition + ' · ' + part.locator, 'muted small'),
          text(part.excerpt, 'hit-fragment'),
        ),
        current,
      );
      function show(number, focus) {
        if (!active || !details.isConnected) return;
        let read;
        try {
          read = R.read(records, part.id, number, info.revision);
        } catch {
          withdraw();
          return;
        }
        const caption = el('strong', { tabindex: -1 }, cite(read));
        const move = (name, shape, value) =>
          el(
            'button',
            { type: 'button', class: 'button', disabled: !value, onclick: () => show(value, true) },
            icon(shape, 16),
            name,
          );
        current.replaceChildren(
          caption,
          el('p', {}, read.text),
          text(read.id + ' #' + read.number, 'mono small muted'),
          box(
            'actions',
            move('Previous', 'chevron-left', read.previous),
            move('Next', 'chevron-right', read.next),
          ),
        );
        if (focus) caption.focus();
      }
      details.ontoggle = () => {
        current.replaceChildren();
        if (details.open) show(part.number, false);
      };
      return details;
    }
    function find(offset) {
      if (!active) return;
      clear();
      searchText = query.value.trim();
      if (!searchText) {
        summary.textContent = 'Type a phrase or program detail to look for.';
        return;
      }
      try {
        const page = R.search(records, searchText, { limit: 10, offset, revision: info.revision });
        if (!page.total) {
          summary.textContent =
            'No matching text. Try a synonym or abbreviation. Missing text cannot establish a rule.';
          return;
        }
        const count = Object.keys(page.matchedDocuments).length;
        summary.textContent =
          offset +
          1 +
          '–' +
          (offset + page.hits.length) +
          ' of ' +
          page.total +
          ' matches in ' +
          count +
          ' source' +
          (count === 1 ? '' : 's') +
          '. Open each match to check its context.';
        results.replaceChildren(...page.hits.map(render));
        if (offset > 0) actions.append(btn('Previous matches', () => find(offset - 10), 'arrow-left'));
        if (page.next !== null) actions.append(btn('More matches', () => find(page.next), 'arrow-right'));
      } catch {
        withdraw();
      }
    }
    query.oninput = clear;
    root.append(
      box('stack group', section('Find passages'), form, summary, results, actions),
      callout(
        'Ask in Codex',
        'Use $ssi-oracle for a cited answer across applicable materials. This offline copy shows search matches. Confirm revisions and check the original for figures and tables.',
      ),
    );
    review = DS.watchReview((now) => !R.status(records, now).expired, withdraw);
    DS.onLeave(() => {
      active = false;
      review?.stop();
      query.value = '';
      clear();
    });
  }
  function view(root) {
    root.append(
      heading(
        owner ? 'Offline library' : 'Teaching reference',
        'SSI Oracle',
        owner
          ? 'Find the source behind a teaching point. Check its context before you use it in class.'
          : 'Check a teaching question against your own approved sources, down to the page, slide or section.',
        !owner && link('Private workspace', '#private', 'lock-keyhole'),
      ),
    );
    if (owner && DS.vault.library) library(root, DS.vault.library);
    else intro(root);
  }
  DS.register(
    'reference',
    'SSI Oracle',
    'book-open-text',
    view,
    'Cited instructor reference and source inventory',
  );
})();
