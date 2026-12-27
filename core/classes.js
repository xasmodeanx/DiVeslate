// DS-REQ-080/081/082. Calendar events, provider status and permitted bookings are independent evidence.
globalThis.DiveClasses = (() => {
  'use strict';
  const format = 'diveslate-classes-1';
  const zone = 'America/Denver';
  const rejected = () => {
    throw RangeError('Unsupported class snapshot. Check its sources, time zone and access.');
  };
  const matches = (a, b) =>
    a.type === b.type &&
    ((!a.courseRef && !b.courseRef) ||
      Boolean(a.courseRef && b.courseRef && a.courseRef === b.courseRef));
  const roles = ['listed', 'instructor', 'assistant', 'staff', 'participant', 'unconfirmed'];
  const status = [
    'open',
    'closed',
    'cancelled',
    'canceled',
    'sold out',
    'confirmed',
    'full',
    'waitlist',
    'on hold',
    'unknown',
  ];
  const canceled = (s) => /^cancelled|^canceled/i.test(s || '');
  const day = (s) =>
    typeof s === 'string' &&
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s;
  const clock = (s) => typeof s === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s);
  const validText = (s, max = 80) =>
    typeof s === 'string' && s.length <= max && !/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(s);
  const known = (source, keys) =>
    source && typeof source === 'object' && Object.keys(source).every((key) => keys.includes(key));
  const instant = (s) =>
    typeof s === 'string' &&
    /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:Z|[-+]\d\d:\d\d)$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    day(s.slice(0, 10)) &&
    clock(s.slice(11, 16));
  const localFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  function stamp(date) {
    const parts = Object.fromEntries(
      localFormatter.formatToParts(new Date(date)).map((p) => [p.type, p.value]),
    );
    return [parts.year, parts.month, parts.day].join('-') + 'T' + parts.hour + ':' + parts.minute;
  }
  const local = (s) => instant(s) && stamp(s) === s.slice(0, 16);
  const count = (n) => Number.isInteger(n) && n >= 0 && n <= 9999;
  const optionalRef = (r) =>
    !Object.hasOwn(r, 'courseRef') || (validText(r.courseRef) && /^[a-zA-Z0-9_-]+$/.test(r.courseRef));
  /** Validate the complete snapshot up front. Withheld or conflicting records carry no names. */
  function validate(snapshot) {
    if (
      snapshot?.format !== format ||
      snapshot.timeZone !== zone ||
      !instant(snapshot.checkedAt) ||
      !known(snapshot, ['format', 'timeZone', 'checkedAt', 'events', 'courses', 'portal']) ||
      (snapshot.portal !== undefined && snapshot.portal !== 'https://diventures.ds360.biz/instructor') ||
      !Array.isArray(snapshot.events) ||
      !Array.isArray(snapshot.courses) ||
      snapshot.events.length > 5000 ||
      snapshot.courses.length > 5000
    )
      rejected();
    const events = snapshot.events;
    for (const e of events) {
      if (
        !known(e, [
          'type',
          'part',
          'start',
          'end',
          'role',
          'rsvp',
          'eventStatus',
          'source',
          'courseRef',
        ]) ||
        !validText(e.type) ||
        !e.type.trim() ||
        !validText(e.part) ||
        !optionalRef(e) ||
        !local(e.start) ||
        !local(e.end) ||
        Date.parse(e.end) <= Date.parse(e.start) ||
        !roles.includes(e.role) ||
        !['accepted', 'needsAction', 'tentative', 'declined', 'unknown'].includes(e.rsvp) ||
        !['confirmed', 'cancelled', 'canceled', 'tentative', 'unknown'].includes(e.eventStatus) ||
        !['Google Calendar', 'DS360', 'Diventures schedule', 'Calendar export'].includes(e.source)
      )
        rejected();
    }
    for (const c of snapshot.courses) {
      const keys = ['type', 'first', 'last', 'at', 'source', 'match', 'courseRef'];
      if (
        !c ||
        c.source !== 'DS360' ||
        !validText(c.type) ||
        !c.type.trim() ||
        !day(c.first) ||
        !day(c.last) ||
        c.last < c.first ||
        !clock(c.at) ||
        !optionalRef(c) ||
        !['aligned', 'staff differs', 'ambiguous', 'denied', 'unavailable'].includes(c.match)
      )
        rejected();
      if (c.match !== 'aligned') {
        if (!known(c, keys)) rejected();
        continue;
      }
      if (
        !known(
          c,
          keys.concat(['role', 'access', 'status', 'runStatus', 'booked', 'space', 'available', 'names']),
        ) ||
        !roles.includes(c.role) ||
        typeof c.status !== 'string' ||
        !status.includes(c.status.toLowerCase()) ||
        ![undefined, 'canceled', 'confirmed', 'unconfirmed'].includes(c.runStatus) ||
        ![undefined, 'allowed', 'denied', 'unavailable'].includes(c.access) ||
        ![c.booked, c.available, c.space].every((n) => n == null || count(n)) ||
        !Array.isArray(c.names) ||
        !c.names.every((x) => validText(x, 64) && x.trim() && !/[@\d<>]/.test(x)) ||
        c.names.length > (c.booked ?? 0)
      )
        rejected();
      if (
        c.access !== 'allowed' &&
        (c.names.length || c.booked != null || c.available != null || c.space != null)
      )
        rejected();
      if (c.names.length) {
        const assigned = events.filter(
          (e) => matches(e, c) && e.start.slice(0, 16) === c.first + 'T' + c.at,
        );
        if (
          assigned.length !== 1 ||
          !['listed', 'instructor', 'assistant', 'staff'].includes(assigned[0].role) ||
          c.role === 'participant' ||
          canceled(assigned[0].eventStatus) ||
          assigned[0].rsvp === 'declined' ||
          c.access !== 'allowed' ||
          canceled(c.status) ||
          canceled(c.runStatus)
        )
          rejected();
      }
    }
    return snapshot;
  }
  /** Match a course only when its first meeting, staff alignment and last date are unambiguous. */
  function session(e, snapshot) {
    const date = e.start.slice(0, 10);
    const courses = snapshot.courses.filter(
      (c) =>
        matches(e, c) &&
        date >= c.first &&
        date <= c.last &&
        (c.first !== c.last || e.courseRef || c.at === e.start.slice(11, 16)),
    );
    const course = courses.length === 1 ? courses[0] : null;
    const related = course
      ? snapshot.events.filter(
          (row) =>
            matches(row, course) &&
            row.start.slice(0, 10) >= course.first &&
            row.start.slice(0, 10) <= course.last,
        )
      : [];
    const starters = course
      ? related.filter((row) => row.start.slice(0, 16) === course.first + 'T' + course.at)
      : [];
    const aligned =
      course?.match === 'aligned' &&
      starters.length === 1 &&
      related.some((row) => row.start.slice(0, 10) === course.last) &&
      (e.courseRef || (date === course.first && e.start === starters[0].start));
    const denied = course?.match === 'denied' || course?.access === 'denied';
    // Roster access governs enrollment details. The provider's role and
    // cancellation evidence stand on their own when the course is aligned.
    const provider = aligned ? course.status : null;
    const staff = aligned ? course.role : 'unconfirmed';
    const roles = [...new Set([e.role, staff])].filter((r) => r !== 'unconfirmed');
    if (!roles.length) roles.push('unconfirmed');
    const roleConflict = roles.includes('participant') && roles.length > 1;
    const role = roleConflict
      ? 'unconfirmed'
      : staff !== 'unconfirmed' && staff !== 'listed'
        ? staff
        : roles[0];
    const canceledEntry = canceled(e.eventStatus);
    const canceledCourse = canceled(provider) || (aligned && canceled(course.runStatus));
    const conflict =
      (canceledEntry && aligned && course.runStatus === 'confirmed') ||
      (canceledCourse && e.eventStatus === 'confirmed') ||
      (aligned && course.runStatus === 'confirmed' && canceled(provider));
    const eligible =
      aligned &&
      !denied &&
      !canceledEntry &&
      !canceledCourse &&
      staff !== 'participant' &&
      !canceled(starters[0].eventStatus) &&
      starters[0].rsvp !== 'declined' &&
      e.rsvp !== 'declined' &&
      ['listed', 'instructor', 'assistant', 'staff'].includes(e.role) &&
      course.access === 'allowed';
    const mismatch =
      eligible &&
      course.space != null &&
      (course.booked > course.space ||
        course.available > course.space ||
        (course.booked != null &&
          course.available != null &&
          course.space - course.available !== course.booked));
    const booked = eligible && !mismatch ? (course.booked ?? null) : null;
    const state = conflict
      ? 'Sources disagree'
      : canceledCourse
        ? 'Course canceled'
        : canceledEntry
          ? 'Calendar event canceled'
          : aligned && course.runStatus === 'confirmed'
            ? 'Course confirmed'
            : 'Class status unconfirmed';
    const basis = denied
      ? 'Roster access denied'
      : courses.length > 1
        ? 'Several possible courses'
        : course?.match === 'staff differs'
          ? 'Staff listing differs'
          : !aligned
            ? 'Course match unverified'
            : mismatch
              ? 'Capacity and roster disagree'
              : !eligible
                ? 'Roster withheld'
                : 'Matched course';
    return {
      event: e,
      date,
      state,
      roles,
      role,
      roleConflict,
      canceled: canceledEntry || canceledCourse,
      availableForJump: e.rsvp !== 'declined' && !canceledEntry && !canceledCourse && !conflict,
      basis,
      provider,
      decision: aligned ? (course.runStatus ?? 'unconfirmed') : null,
      staff,
      booked,
      space: eligible ? course.space : null,
      names: booked > 0 ? course.names.slice() : [],
      checkedAt: snapshot.checkedAt,
      caution:
        !aligned || mismatch || conflict || roleConflict || denied || canceledEntry || canceledCourse,
    };
  }
  function agenda(snapshot) {
    validate(snapshot);
    return snapshot.events
      .map((e) => session(e, snapshot))
      .sort((a, b) => Date.parse(a.event.start) - Date.parse(b.event.start));
  }
  /** Snapshots replace atomically. Permit identical retries, reject older and conflicting equal-time reads. */
  function replace(current, next, now = Date.now()) {
    validate(next);
    const updated = Date.parse(next.checkedAt),
      prior = current ? Date.parse(current.checkedAt) : -Infinity;
    if (
      updated > now + 5 * 60000 ||
      updated < prior ||
      (updated === prior && JSON.stringify(current) !== JSON.stringify(next))
    )
      throw RangeError(
        'This snapshot is older, conflicts with the current copy or has a future check time.',
      );
    return updated === prior ? current : next;
  }
  /** A public illustration only. No classes or names from a provider. */
  function sample() {
    return {
      format,
      timeZone: zone,
      checkedAt: '2030-03-01T16:00:00Z',
      events: [
        ['06', '18', 'Workshop', 'listed'],
        ['08', '16', 'Equipment lab', 'participant'],
        ['18', '17', 'Pool skills', 'listed'],
      ].map(([d, h, type, role]) => {
        const at = '2030-03-' + d + 'T',
          offset = d === '18' ? '-06:00' : '-07:00';
        return {
          type,
          start: at + h + ':00:00' + offset,
          end: at + (+h + 2) + ':00:00' + offset,
          part: 'Sample',
          role,
          rsvp: 'tentative',
          eventStatus: 'confirmed',
          source: 'Google Calendar',
        };
      }),
      courses: [
        {
          type: 'Workshop',
          first: '2030-03-06',
          last: '2030-03-06',
          at: '18:00',
          source: 'DS360',
          match: 'aligned',
          booked: 2,
          names: ['Example guest'],
          space: 6,
          available: 4,
          status: 'Open',
          role: 'unconfirmed',
          access: 'allowed',
        },
      ],
    };
  }
  return Object.freeze({ zone, format, validate, session, agenda, replace, stamp, sample });
})();
if (typeof module !== 'undefined') module.exports = globalThis.DiveClasses;
