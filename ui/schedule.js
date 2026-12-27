// DS-REQ-080/081/082. Read only, local calendar. An instructor listing is distinct from an RSVP and attendance.
(() => {
  'use strict';
  const {
    el,
    text,
    box,
    icon,
    tool,
    btn,
    link,
    heading,
    callout,
    select,
    badge,
    privateMode: owner,
  } = DS;
  const C = DiveClasses;
  const dayFormat = (iso, format) =>
    new Date(iso).toLocaleString('en-US', { timeZone: C.zone, ...format });
  const clock = (iso) => dayFormat(iso, { hour: 'numeric', minute: '2-digit' });
  const roleLabel = {
    listed: 'Listed to teach',
    instructor: 'Instructor',
    assistant: 'Assistant',
    participant: 'Participant',
    staff: 'Staff',
    unconfirmed: 'Role unconfirmed',
  };
  const rsvpLabel = {
    accepted: 'Accepted',
    tentative: 'Tentative',
    declined: 'Declined',
    needsAction: 'Awaiting reply',
    unknown: 'No response recorded',
  };
  const helpers = {
    open: 'Registration open',
    closed: 'Registration closed',
    full: 'Course full',
    'sold out': 'Sold out',
    waitlist: 'Waitlist',
    confirmed: 'Listed as confirmed',
    'on hold': 'On hold',
    cancelled: 'Canceled',
    canceled: 'Canceled',
    unknown: 'No status',
  };
  const statusText = (r) =>
    r.booked == null
      ? 'Bookings unknown'
      : r.booked + ' booked' + (r.space != null ? ' / ' + r.space + ' places' : '');
  const fact = (label, value) => box('agenda-fact', el('small', {}, label), el('strong', {}, value));

  /** All identity labels are one disclosure away and are removed when hidden or when the page changes. */
  function sessionCard(record, sample) {
    const e = record.event;
    const date = box(
      'agenda-day',
      el('small', {}, dayFormat(e.start, { weekday: 'short' })),
      el('b', {}, record.date.slice(-2)),
    );
    const data = box(
      'agenda-info',
      box(
        'agenda-name',
        el('h3', {}, e.type + (e.part ? ' · ' + e.part : '')),
        badge(
          record.roleConflict ? 'Roles differ' : roleLabel[record.role],
          record.role === 'unconfirmed' ? 'circle-help' : 'users-round',
          record.role === 'unconfirmed' ? 'warn' : '',
        ),
      ),
      text([icon('clock', 15), clock(e.start) + ' – ' + clock(e.end) + ' MT'], 'agenda-time'),
      box(
        'agenda-facts',
        fact(sample ? 'Example calendar' : e.source, rsvpLabel[e.rsvp] + ' RSVP'),
        fact(sample ? 'Example roster' : 'DS360', statusText(record)),
        fact('Class decision', record.state),
      ),
    );
    const details = el('details', { class: 'evidence' });
    const summary = el('summary', {}, 'Sources & roster');
    details.append(summary);
    details.ontoggle = () => {
      details.querySelector('.agenda-evidence')?.remove();
      if (!details.open) return;
      const roster = box(
        'agenda-evidence',
        el(
          'p',
          {},
          (sample ? 'Example calendar' : e.source) +
            ' · ' +
            roleLabel[e.role] +
            ' · Event ' +
            e.eventStatus +
            '. Your response is separate from the course decision.',
        ),
        el(
          'p',
          {},
          (sample ? 'Example provider' : 'DS360') +
            ' · ' +
            record.basis +
            '. ' +
            (record.provider
              ? (helpers[record.provider.toLowerCase()] || 'Status unavailable') +
                '. ' +
                'Course decision ' +
                record.decision +
                '. ' +
                roleLabel[record.staff] +
                ' in provider listing.'
              : ''),
        ),
        el(
          'p',
          {},
          record.booked === 0
            ? 'No places booked at the last check. This does not mean the class is canceled.'
            : record.booked === null
              ? 'Enrollment unavailable. Verify this session with the provider.'
              : statusText(record) +
                '. Booking labels may cover more than one seat. Attendance is unknown.',
        ),
      );
      if (record.booked > 0 && record.names.length) {
        const labels = el('ul', { class: 'booking-labels', hidden: true });
        const show = btn(
          'Show booking labels',
          () => {
            const active = labels.hidden;
            labels.hidden = !active;
            labels.replaceChildren(...(active ? record.names.map((n) => el('li', {}, n)) : []));
            show.setAttribute('aria-expanded', String(active));
            show.replaceChildren(
              icon(active ? 'eye-off' : 'eye'),
              active ? 'Hide booking labels' : 'Show booking labels',
            );
          },
          'eye',
        );
        show.setAttribute('aria-expanded', 'false');
        roster.append(show, labels);
      }
      details.append(roster);
    };
    data.append(details);
    return el('article', { class: 'agenda-card' + (record.caution ? ' verify' : '') }, date, data);
  }

  const temporary = new WeakSet();
  function mount(root, initial, sample) {
    let snapshot = initial,
      rows = initial ? C.agenda(initial) : [],
      generation = 0,
      selectedDay = '',
      selectedMonth = '',
      alive = true;
    const status = el('p', { role: 'status', class: 'small muted' });
    const container = box('agenda-layout');
    const panel = box('agenda-calendar panel');
    const cards = box('agenda-cards');
    const content = box('agenda-content');
    const controls = box('filters');
    const source = box('snapshot-info');
    const rsvpFilter = select(
      [
        ['all', 'All roles'],
        ['teach', 'Teaching & staff'],
        ['participant', 'Participating'],
        ['unconfirmed', 'Role unclear'],
      ],
      'all',
      () => {
        selectedDay = '';
        draw();
      },
      { 'aria-label': 'Filter class roles' },
    );
    const today = () => (sample ? '2030-03-01T00:00' : C.stamp(Date.now()));
    const current = () => today().slice(0, 10);
    const file = el('input', {
      type: 'file',
      accept: '.json,application/json',
      id: 'new-snapshot',
      hidden: true,
    });
    const update = btn('Load newer snapshot', () => file.click(), 'folder-open');
    const openProvider = el(
      'a',
      {
        class: 'button',
        href: 'https://diventures.ds360.biz/instructor',
        rel: 'noopener noreferrer',
        target: '_blank',
      },
      'Open DS360',
      icon('external-link', 16),
    );
    const filtered = () =>
      rows.filter((r) => {
        const filter = rsvpFilter.value;
        if (filter === 'unconfirmed') return r.role === 'unconfirmed';
        return (
          filter === 'all' ||
          (filter === 'teach'
            ? r.roles.some((role) => ['listed', 'instructor', 'assistant', 'staff'].includes(role))
            : r.roles.includes(filter))
        );
      });
    const nextClass = (entries = filtered()) =>
      entries.find(
        (r) =>
          (sample ? r.event.end.slice(0, 16) > today() : Date.parse(r.event.end) > Date.now()) &&
          r.availableForJump,
      );
    function first() {
      selectedDay = '';
      selectedMonth = (nextClass()?.date || current()).slice(0, 7);
    }
    function shifted(n) {
      const d = new Date(selectedMonth + '-01T12:00:00Z');
      d.setUTCMonth(d.getUTCMonth() + n);
      selectedMonth = d.toISOString().slice(0, 7);
      selectedDay = '';
      draw();
    }
    function monthName(date) {
      return dayFormat(date + '-01T12:00:00Z', { month: 'long', year: 'numeric' });
    }
    function calendar(entries) {
      const date = new Date(selectedMonth + '-01T12:00:00Z');
      const offset = date.getUTCDay();
      const monthDays = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
      const grid = box(
        'month-days',
        ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => text(d, 'week-name')),
      );
      for (let s = 0; s < offset; s++) grid.append(text(''));
      for (let n = 1; n <= monthDays; n++) {
        const iso = selectedMonth + '-' + String(n).padStart(2, '0');
        const matches = entries.filter((r) => r.date === iso);
        const canceled = matches.filter((r) => r.canceled).length;
        const opts = {
          type: 'button',
          class:
            'calendar-date' +
            (matches.length ? ' scheduled' : '') +
            (canceled ? ' has-cancellation' : ''),
          'aria-label':
            dayFormat(iso + 'T12:00:00Z', { month: 'long', day: 'numeric' }) +
            ', ' +
            matches.length +
            (matches.length === 1 ? ' session' : ' sessions') +
            (canceled ? ', ' + canceled + ' with a cancellation' : ''),
          'aria-pressed': String(iso === selectedDay),
          disabled: matches.length === 0,
          onclick: () => {
            selectedDay = selectedDay === iso ? '' : iso;
            draw();
            panel.querySelector('[data-day="' + iso + '"]')?.focus({ preventScroll: true });
          },
          'data-day': iso,
        };
        if (iso === current()) opts['aria-current'] = 'date';
        grid.append(el('button', opts, String(n)));
      }
      const changeMonth = (n) => {
        shifted(n);
        panel
          .querySelector(n < 0 ? '.month-bar button:first-child' : '.month-bar button:last-child')
          ?.focus({ preventScroll: true });
      };
      const month = box(
        'month-bar',
        tool('Previous month', 'chevron-left', () => changeMonth(-1)),
        el('h2', {}, monthName(selectedMonth)),
        tool('Next month', 'chevron-right', () => changeMonth(1)),
      );
      const next = nextClass(entries);
      panel.replaceChildren(
        month,
        grid,
        box(
          'calendar-key',
          text('Calendar entries', 'date-dot'),
          entries.some((r) => r.canceled && r.date.startsWith(selectedMonth)) &&
            text('Cancellation', 'date-dot has-cancellation'),
          btn(
            'Today',
            () => {
              selectedMonth = current().slice(0, 7);
              selectedDay = '';
              draw();
            },
            null,
            'plain-button',
          ),
        ),
      );
      if (next) {
        const jump = btn(
          'Next session',
          () => {
            const fresh = nextClass();
            if (fresh) {
              selectedDay = fresh.date;
              selectedMonth = fresh.date.slice(0, 7);
            }
            const heading = draw(fresh) || cards.querySelector('h2');
            heading.tabIndex = -1;
            heading.focus({ preventScroll: true });
            heading.scrollIntoView({ block: 'center' });
          },
          'calendar-clock',
          'button',
        );
        panel.append(
          box(
            'next-class',
            jump,
            el('strong', {}, next.event.type),
            text(
              dayFormat(next.event.start, { month: 'short', day: 'numeric', year: 'numeric' }) +
                ' · ' +
                clock(next.event.start) +
                ' MT',
            ),
          ),
        );
      }
    }
    function draw(target) {
      const entries = filtered();
      calendar(entries);
      const matches = entries.filter((r) => r.date.startsWith(selectedDay || selectedMonth));
      const count = matches.length + ' session' + (matches.length === 1 ? '' : 's');
      const title = selectedDay
        ? dayFormat(selectedDay + 'T12:00:00Z', { weekday: 'long', month: 'short', day: 'numeric' })
        : monthName(selectedMonth);
      cards.replaceChildren(box('section-title', el('h2', {}, title), text(count, 'muted small')));
      if (selectedDay)
        cards.append(
          btn(
            'Show whole month',
            () => {
              selectedDay = '';
              draw();
            },
            'rotate-ccw',
            'plain-button',
          ),
        );
      if (!matches.length)
        cards.append(
          callout(
            'No matching sessions',
            'Try another month or role. A snapshot can miss later changes.',
          ),
        );
      let heading;
      for (const row of matches) {
        const card = sessionCard(row, sample);
        cards.append(card);
        if (row === target) heading = card.querySelector('h3');
      }
      status.textContent = count + ' · ' + title;
      if (snapshot) {
        const date = dayFormat(snapshot.checkedAt, {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        });
        const age = Math.floor((Date.now() - Date.parse(snapshot.checkedAt)) / 86400000);
        const origin = sample
          ? 'Fictional snapshot'
          : temporary.has(snapshot)
            ? 'Temporary until lock · Checked'
            : 'Snapshot checked';
        source.replaceChildren(
          icon('clock-3', 18),
          text(
            origin +
              ' · ' +
              date +
              ' MT. ' +
              (sample
                ? 'These example classes are for preview only.'
                : (age > 0 ? age + ' day' + (age === 1 ? '' : 's') + ' old. ' : '') +
                  'Check the provider for changes before you leave.'),
          ),
        );
      }
      return heading;
    }

    file.onchange = async () => {
      const selected = file.files?.[0];
      file.value = '';
      if (!selected) return;
      const id = ++generation;
      status.textContent = 'Checking this snapshot…';
      try {
        if (selected.size > 2_000_000) throw Error('Too large');
        const parsed = JSON.parse(await selected.text());
        if (!alive || id !== generation) return;
        const result = C.replace(snapshot, parsed);
        const upcoming = C.agenda(result);
        if (!alive || id !== generation) return;
        if (result === snapshot) {
          status.textContent = 'This snapshot is already active.';
          return;
        }
        DS.lockOthers();
        temporary.add(result);
        if (!snapshot || !upcoming.some((r) => r.date.startsWith(selectedMonth))) selectedMonth = '';
        snapshot = result;
        content.querySelector(':scope > .callout')?.remove();
        rows = upcoming;
        DS.vault.schedule = result;
        if (!selectedMonth) first();
        if (selectedDay && !rows.some((r) => r.date === selectedDay)) selectedDay = '';
        draw();
        status.textContent =
          'Active in this tab until you lock. Rebuild the offline file to keep this change.';
      } catch {
        if (alive && id === generation)
          status.textContent =
            'Couldn’t load this snapshot. Check its date, format and access. Your earlier view is unchanged.';
      }
    };
    controls.append(rsvpFilter);
    if (!sample) controls.append(update, file, openProvider);
    container.append(panel, cards);
    content.append(source, controls, status, container);
    if (!initial)
      content.prepend(
        callout(
          'No local calendar snapshot',
          'Load an authorized class snapshot or rebuild this workspace. There is no live account connection.',
        ),
      );
    first();
    draw();
    root.append(content);
    DS.listen(document, 'visibilitychange', () => {
      if (document.hidden) {
        for (const list of cards.querySelectorAll('.booking-labels')) list.replaceChildren();
        for (const panel of cards.querySelectorAll('details[open]')) panel.open = false;
      }
    });
    DS.onLeave(() => {
      alive = false;
      ++generation;
      file.onchange = null;
      cards.replaceChildren();
    });
  }

  function calendarPage(root) {
    root.append(
      heading(
        owner ? 'Private workspace' : 'Preview',
        'Class schedule',
        owner
          ? 'Review your teaching and participation in Mountain time. A booking does not confirm a class will run.'
          : 'Preview a fictional month. Your calendar and booking details stay in your offline workspace.',
        !owner && link('Private workspace', '#private', 'lock-keyhole'),
      ),
    );
    mount(root, owner ? DS.vault.schedule : C.sample(), !owner);
  }
  DS.register(
    'schedule',
    'Class schedule',
    'calendar-days',
    calendarPage,
    'Classes, assignments and enrollment',
    ['roster', 'DS360', 'calendar'],
  );
})();
