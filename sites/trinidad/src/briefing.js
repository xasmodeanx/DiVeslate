// DS-REQ-015. Original guide prompts. Only a site's example or an accepted
// edition supplies the text. No form, participant, message or roster lookup.
const SiteBriefing = (() => {
  'use strict';

  const say = (value) => ['say', 'Say', value];
  const check = (value) => ['think', 'Check', value];
  const reference = (value) => ['plan', 'For you', value];

  function source(config, e, origin) {
    const type =
      e === config.site.standard
        ? 'Example dive'
        : origin === 'received'
          ? 'Received proposal'
          : 'Organizer proposal';
    return [config.site.name, type, e.date && config.when(e)].filter(Boolean).join(' · ');
  }

  // Reuse the guest's precision rules. Speak the written source first where
  // rounding is involved. The pressure difference can be less than one unit.
  function quantities(e, outing) {
    const values = outing.guestValues(e.profile, e.system, e.swim);
    for (const key of Object.keys(values)) {
      if (values[key].startsWith('≈')) {
        values[key] = e.profile[key].join(' ') + ' (' + values[key] + ')';
      }
    }
    return values;
  }

  /** Spoken time uses the same origin as the clock. Keep subsecond precision
   *  if an untimed proposal supplies a duration with up to six decimal places. */
  function spokenTime(value) {
    const minutes = Math.floor(Number(value));
    const fraction = String(value).split('.')[1] || '0';
    const seconds = Number((Number('0.' + fraction) * 60).toFixed(6));
    return [
      minutes && minutes + (minutes === 1 ? ' minute' : ' minutes'),
      seconds && seconds + (seconds === 1 ? ' second' : ' seconds'),
    ]
      .filter(Boolean)
      .join(' and ');
  }

  /** The itinerary owns elapsed time, including a potentially asymmetric return. */
  function turnaround(e, itinerary) {
    if (!e.swim) return null;
    const { stages } = itinerary.describe(e.swim);
    const turn = itinerary.turnIndex ?? 3;
    const hold = stages.findIndex((s) => s.kind === 'hold');
    const schedule = itinerary.schedule(e.swim, e.system, undefined, null, spokenTime);
    const stop = hold < 0 ? null : schedule[hold].depth;
    return {
      spoken: spokenTime(stages[turn].min),
      at: schedule[turn].elapsed,
      stage: stages[turn].name,
      stop,
    };
  }

  function debrief(config) {
    return [
      [
        'Account for everyone',
        check(
          'Match everyone on shore to your original list. If a diver is missing or needs help, activate the emergency plan now.',
        ),
        say('Please check in with me before you head to your gear. How are you and your buddy feeling?'),
        check('Give each person room to answer privately. Follow up on concerns right away.'),
      ],
      [
        'What actually happened?',
        say('Where did you decide to turn? What helped you stay in touch with your buddy?'),
        say('Was there a moment when the dive felt different from what you expected?'),
        reference(
          'The heading identifies the planning copy. Use your own computer and gauges for actual depth, time and gas.',
        ),
      ],
      [
        'Before we leave',
        say('What would you change next time? Let’s compare notes before we pack up.'),
        check(config.departure),
        check(
          'Ask about onward travel, including higher roads, camping and flying. Review the actual dives and any concerns before leaving.',
        ),
      ],
    ];
  }

  function deck(config, e, post) {
    if (post) return debrief(config);
    const { site, outing, itinerary } = config;
    const example = e === site.standard;
    const copy = example ? 'example' : 'proposal';
    const turn = turnaround(e, itinerary);
    const v = quantities(e, outing);
    const spokenDepth = outing.spokenDepth?.(e.profile.depth, e.system) || v.depth;
    const bounds = [
      v.depth && 'maximum depth ' + v.depth,
      v.duration && 'total time ' + v.duration,
      v.oxygen && 'oxygen ' + v.oxygen,
    ].filter(Boolean);
    const complete = bounds.length === 3 && v.start && v.turn && v.reserve;
    const first = example
      ? 'Let’s practice with an example. Imagine we’re at ' +
        site.name +
        '. We’ll use sample dive limits and gas pressures. The site rules still apply.'
      : 'Let’s look at the proposal for ' + site.name + '. We still need to agree on a plan together.';
    const cards = [
      [
        'Find your buddy',
        say(first),
        say('Who are you diving with? What would you like to get out of the dive?'),
        check(
          'Introduce the lead and the person at the back. Count everyone by name and buddy pair. Ask about experience, comfort and recent dives.',
        ),
        check(
          'Ask about earlier dives and travel afterward, including higher roads, campsites and flights. Review the highest point on the route before choosing whether or when to dive.',
        ),
        reference(
          e.meet
            ? 'Meeting place on this copy · ' + e.meet
            : 'Confirm a meeting point and how to reach the water.',
        ),
      ],
      [
        'Trace the route',
        say(config.approach(e.goal)),
        say(
          'Let’s trace a route from our entry to a possible turn point. Show me the way back and another place we could get out.',
        ),
        check(
          'Walk the entry and both exits together. Check access, weather, water temperature and how far you can actually see.',
        ),
        reference(
          'Focus · ' +
            outing.goalLabel(e.goal) +
            '. The scene is an illustration. Verify the route here.',
        ),
      ],
      ...config.conditions(e, { say, check }),
      [
        'Depth, time and mix',
        say(
          bounds.length === 3
            ? 'In this ' +
                copy +
                ', the maximum depth is ' +
                spokenDepth +
                '. The mix is ' +
                v.oxygen +
                ' oxygen. Total time is ' +
                spokenTime(e.profile.duration[0]) +
                '.'
            : bounds.length
              ? 'The ' + copy + ' lists ' + bounds.join(', ') + '.'
              : 'We still need to choose a maximum depth, total time and gas mix.',
        ),
        ...(v.depth && v.depth !== spokenDepth ? [reference('Written depth · ' + v.depth)] : []),
        ...(!complete && bounds.length
          ? [say('Some values are missing. Let’s fill in the gaps before we decide.')]
          : []),
        say(
          turn
            ? 'That time runs from the start of descent until we surface, including the proposed stop.'
            : 'We still need to budget time for travel, ascent and any stops.',
        ),
        check(
          'Have everyone verify their gas, computer settings for altitude and mix, personal limits and remaining no-stop time. Work to the most restrictive limits.',
        ),
      ],
    ];
    if (turn) {
      cards.push([
        'Follow the clock',
        say('We’d start back ' + turn.spoken + ' after we start descending.'),
        ...(turn.stop ? [say('The proposed stop on the way up is at ' + turn.stop + '.')] : []),
        check(
          'Walk through the timing and stop with the team. Confirm that the actual route, gas plan and conditions allow it.',
        ),
        reference(
          'Minutes and seconds since descent began. The return starts at ' +
            turn.at +
            ' · ' +
            turn.stage +
            '.\n' +
            outing.timeline(e.swim, e.system).join('\n'),
        ),
      ]);
    }
    const start = v.start
      ? 'The ' + copy + ' starts at ' + v.start + '.'
      : 'We need a starting pressure.';
    const pressure = v.turn
      ? 'The ' + copy + ' uses a turn pressure of ' + v.turn + '.'
      : 'We still need a turn pressure.';
    const reserve = v.reserve
      ? 'The ' + copy + ' keeps ' + v.reserve + ' in reserve.'
      : 'We still need a reserve.';
    cards.push(
      [
        'When do we turn?',
        say(
          v.start && v.turn && v.reserve
            ? 'In this ' +
                copy +
                ', we’d start at ' +
                v.start +
                ', turn at ' +
                v.turn +
                ' and keep ' +
                v.reserve +
                ' in reserve.'
            : start + ' ' + pressure + ' ' + reserve,
        ),
        ...(!turn ? [say('We still need to agree on a time to head back.')] : []),
        say(
          'Once we agree, we turn when the first diver reaches turn pressure or we reach our turn time, whichever comes first. Anyone can call the dive earlier, for any reason.',
        ),
        check(
          'Check actual starting pressures and cylinder sizes. Work out enough gas for the return, ascent and a shared-gas emergency. Confirm what reserve means for this team.',
        ),
      ],
      [
        'Show me the signals',
        say(
          'Show your buddy how you’ll ask about gas. Now show me your turn signal and how you’ll end the dive.',
        ),
        say(
          'How close do we need to be to keep each other in sight? What will you do if you lose contact?',
        ),
        check(
          'Agree on spacing, check-ins, the separation procedure and where to regroup. Rehearse the signals and the response to a gas problem.',
        ),
      ],
      [
        'If we need help',
        say(
          'Where would you bring someone out of the water? Who’s calling for help, and who’s meeting the responders?',
        ),
        check(
          'Go over the local emergency plan. Verify the location you’ll give the dispatcher, phone coverage, contacts and the access route for responders.',
        ),
        check(
          'Locate the first aid kit and emergency oxygen. Check readiness and confirm who can use them. Assign roles and resolve any gaps.',
        ),
      ],
      [
        'One last check',
        say(
          'Buddy pairs, talk me through the route, your limits and what will turn you around first. What still needs to change?',
        ),
        say('If you want to sit this one out, that’s always okay.'),
        check(
          'Resolve questions. Check gear with buddies and count the group again. Use the plan the team has verified and agreed to.',
        ),
        reference(
          (example ? 'Example only' : 'Proposal only') +
            ' · ' +
            outing.goalLabel(e.goal) +
            '\n' +
            (bounds.length ? bounds.join(' · ') : 'Depth, time and mix still open') +
            '\n' +
            (turn ? 'Turn at ' + turn.at + ' elapsed' : 'Turn time still open') +
            ' · Start ' +
            (v.start || 'open') +
            ' · Turn pressure ' +
            (v.turn || 'open') +
            ' · Reserve ' +
            (v.reserve || 'open'),
        ),
      ],
    );
    return cards;
  }

  // The anchor identifies the first fully visible word, independent of font
  // size and screen width. Retain pixels as a fallback if the text is shorter.
  function capture(article, lines, index) {
    const mark = {
      index,
      offset: article.scrollTop,
      width: article.clientWidth,
      height: article.scrollHeight,
      font: getComputedStyle(lines.firstElementChild).fontSize,
    };
    if (!mark.offset) return mark;
    const top = article.getBoundingClientRect().top;
    const text = document.createTreeWalker(lines, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let count = 0;
    for (let node = text.nextNode(); node; node = text.nextNode(), count++) {
      range.selectNodeContents(node);
      if (range.getBoundingClientRect().bottom < top) continue;
      for (const word of node.data.matchAll(/\S+/g)) {
        range.setStart(node, word.index);
        range.setEnd(node, word.index + 1);
        if (range.getBoundingClientRect().top >= top) {
          return { ...mark, count, start: word.index };
        }
      }
    }
    return mark;
  }

  function changedSize(article, lines, mark) {
    return (
      mark.width !== article.clientWidth ||
      mark.height !== article.scrollHeight ||
      mark.font !== getComputedStyle(lines.firstElementChild).fontSize
    );
  }

  function restore(article, lines, mark) {
    article.scrollTop = mark?.offset || 0;
    if (!mark?.offset || mark.start === undefined || !changedSize(article, lines, mark)) return;
    const text = document.createTreeWalker(lines, NodeFilter.SHOW_TEXT);
    let node;
    for (let i = 0; i <= mark.count; i++) {
      node = text.nextNode();
      if (!node) return;
    }
    if (node.nodeType !== Node.TEXT_NODE || mark.start >= node.length) return;
    const range = document.createRange();
    range.setStart(node, mark.start);
    range.setEnd(node, mark.start + 1);
    article.scrollTop += range.getBoundingClientRect().top - article.getBoundingClientRect().top - 6;
  }

  /** One presenter per site. Phase positions are local to the current visit
   *  and edition. The two phases never overwrite each other's place. */
  function mount($, el, config) {
    const dialog = $('cards');
    const article = dialog?.querySelector('article');
    const lines = $('cue-lines');
    const title = $('cue-heading');
    if (!dialog?.showModal || !article || !title || !lines) return null;
    const saved = new Map();
    let visit = null,
      current = null;
    const describe = (e, origin) => source(config, e, origin) + ' · ' + config.outing.goalLabel(e.goal);

    function overflow() {
      const more = article.scrollHeight - article.clientHeight - article.scrollTop >= 3;
      $('cue-more').hidden = !more;
      $('cue-next').hidden = more;
      // When the label above a passage has scrolled away, retain it beside
      // the phase. This never overlays the word the guide is reading.
      const top = article.getBoundingClientRect().top;
      const first = Array.from(lines.children).find(
        (row) => row.getBoundingClientRect().bottom > top + 2,
      );
      const tag = first?.firstElementChild;
      const role = $('cue-role');
      if (role) role.textContent = tag && tag.getBoundingClientRect().top < top ? tag.textContent : '';
    }
    function remember() {
      if (current && dialog.open) current.mark = capture(article, lines, current.index);
    }
    function reflow() {
      if (!current || !dialog.open) return;
      if (current.mark && changedSize(article, lines, current.mark)) {
        restore(article, lines, current.mark);
        remember();
      }
      overflow();
    }
    article.onscroll = () => {
      if (!current || !dialog.open) return;
      if (!current.mark || !changedSize(article, lines, current.mark)) remember();
      overflow();
    };
    if (typeof ResizeObserver === 'function') {
      const resize = new ResizeObserver(reflow);
      resize.observe(article);
      resize.observe(lines);
    } else {
      window.addEventListener('resize', reflow);
    }
    $('cue-more').onclick = () => {
      article.scrollTop += article.clientHeight * 0.8;
      overflow();
      article.focus({ preventScroll: true });
    };
    $('size-cards').onclick = () => {
      remember();
      $('size-cards').setAttribute('aria-pressed', dialog.classList.toggle('large'));
      reflow();
    };

    function paint(mark) {
      const { cards, index, phase } = current;
      const [heading, ...entries] = cards[index];
      $('cue-step').textContent = phase + ' · ' + (index + 1) + ' of ' + cards.length;
      title.textContent = heading;
      lines.replaceChildren();
      for (const [tone, label, value] of entries) {
        const line = el('p', '', lines, 'script-' + tone);
        el('strong', label, line);
        line.append(value);
      }
      $('cue-back').disabled = index === 0;
      $('cue-next').textContent = index === cards.length - 1 ? 'Finish' : 'Next';
      if (!dialog.open) dialog.showModal();
      (mark?.offset ? article : title).focus({ preventScroll: true });
      restore(article, lines, mark);
      remember();
      overflow();
    }

    function leave(finish) {
      if (current) {
        if (finish) saved.delete(current.phase);
        else {
          remember();
          saved.set(current.phase, current.mark);
        }
      }
      current = null;
      if (dialog.open) dialog.close();
      lines.replaceChildren();
      if ($('cue-role')) $('cue-role').textContent = '';
      for (const id of ['cue-step', 'cue-heading', 'cue-source']) $(id).textContent = '';
    }
    function reset() {
      leave(true);
      visit = null;
      saved.clear();
    }
    function open(e, post, origin) {
      const phase = post ? 'Post-Dive' : 'Pre-Dive';
      const label = source(config, e, origin);
      // complete() can return a new object for the same plan. Compare the
      // inputs the guide presents, without retaining names or participant data.
      const next = JSON.stringify([label, e.date, e.time, e.meet, e.goal, e.system, e.profile, e.swim]);
      if (visit !== next) reset();
      visit = next;
      const cards = deck(config, e, post);
      const prior = saved.get(phase);
      const mark = prior?.index < cards.length ? prior : null;
      current = { phase, cards, index: mark?.index || 0 };
      $('cue-source').textContent = label;
      paint(mark);
    }
    dialog.oncancel = (event) => {
      event.preventDefault();
      leave(false);
    };
    $('end-cards').onclick = () => leave(false);
    $('cue-back').onclick = () => {
      if (current?.index) {
        current.index--;
        paint();
      }
    };
    $('cue-next').onclick = () => {
      if (!current || $('cue-next').hidden) return;
      if (current.index === current.cards.length - 1) leave(true);
      else {
        current.index++;
        paint();
      }
    };
    function supports(e) {
      if (!e.swim) return true;
      return ['describe', 'schedule', 'timeline'].every(
        (key) => typeof config.itinerary?.[key] === 'function',
      );
    }
    return { open, reset, describe, supports };
  }

  /** Each editor decides whether a received plan needs another review.
   *  Keep that choice on every entry, even when reopening a paused card. */
  function connect({ $, click, active, dirty, standard, review, reader, direct = false }) {
    // An earlier reader lacks source-aware labels and must stay disabled.
    if (
      !reader ||
      !['open', 'describe', 'reset', 'supports'].every((key) => typeof reader[key] === 'function')
    )
      return null;
    function selection() {
      const current = active();
      const clean = !dirty();
      let origin = 'organizer',
        plan;
      if (direct && clean && current?.source === 'Received') {
        origin = 'received';
        plan = current.edition;
      } else if (clean && !current && !$('date').value && !$('time').value && !$('meet').value) {
        plan = standard;
      } else plan = review.complete();
      if (!plan) return null;
      if (!reader.supports(plan)) {
        review.fail(
          review.step,
          'editor-error',
          'The timed route could not load. Reload before briefing this plan.',
        );
        return null;
      }
      return { plan, origin };
    }
    for (const id of ['pre-dive', 'post-dive'])
      click(id, () => {
        const choice = selection();
        if (choice) reader.open(choice.plan, id === 'post-dive', choice.origin);
      });
    return {
      reset: reader.reset,
      label() {
        const choice = selection();
        return choice && reader.describe(choice.plan, choice.origin);
      },
    };
  }

  return { mount, deck, source, connect };
})();
if (typeof module !== 'undefined') module.exports = SiteBriefing;
