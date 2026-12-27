// DS-REQ-080/081/082. All course facts and people in this file are invented.
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../web/core/classes.js');
const sample = () => C.sample();

test('separate calendar RSVP, assignment, enrollment, access and running decision', () => {
  const s = sample();
  const [a, b, c] = C.agenda(s);
  assert.deepEqual(
    [a.event.rsvp, a.event.role, a.provider, a.booked, a.state],
    ['tentative', 'listed', 'Open', 2, 'Class status unconfirmed'],
  );
  assert.deepEqual(a.names, ['Example guest']);
  assert.equal(b.event.role, 'participant');
  assert.equal(b.booked, null);
  assert.equal(c.booked, null);
  Object.assign(s.courses[0], { booked: 0, available: 6, names: [] });
  const f = C.agenda(s)[0];
  assert.equal(f.booked, 0);
  assert.equal(f.state, 'Class status unconfirmed');
  s.courses[0].runStatus = 'confirmed';
  assert.equal(C.agenda(s)[0].state, 'Course confirmed');
});

test('cancellations and conflicts withhold names and decisions', () => {
  const s = sample();
  s.courses[0].runStatus = 'canceled';
  assert.throws(() => C.agenda(s));
  s.courses[0].names = [];
  let entry = C.agenda(s)[0];
  assert.equal(entry.state, 'Sources disagree');
  assert.equal(entry.booked, null);
  s.events[0].eventStatus = 'cancelled';
  assert.equal(C.agenda(s)[0].state, 'Course canceled');
  s.courses[0].runStatus = 'confirmed';
  assert.equal(C.agenda(s)[0].state, 'Sources disagree');
  s.courses[0].runStatus = 'unconfirmed';
  assert.equal(C.agenda(s)[0].state, 'Calendar event canceled');
});

test('staff change or denied access cannot carry roster fields', () => {
  for (const match of ['staff differs', 'denied', 'unavailable', 'ambiguous']) {
    const s = sample();
    const c = s.courses[0];
    c.match = match;
    assert.throws(() => C.validate(s));
    for (const key of ['access', 'booked', 'names', 'role', 'status', 'space', 'available'])
      delete c[key];
    const row = C.agenda(s)[0];
    assert.equal(row.booked, null);
    assert.deepEqual(row.names, []);
    if (match === 'staff differs') assert.equal(row.basis, 'Staff listing differs');
  }
  for (const patch of [{ role: 'participant' }, { rsvp: 'declined' }, { eventStatus: 'cancelled' }]) {
    const s = sample();
    Object.assign(s.events[0], patch);
    assert.throws(() => C.validate(s));
  }
  for (const patch of [
    { access: 'denied' },
    { access: undefined },
    { access: 'unavailable' },
    { role: 'participant' },
    { notes: 'unwanted extra' },
  ]) {
    const s = sample();
    Object.assign(s.courses[0], patch);
    assert.throws(() => C.validate(s));
  }
});

test('a denied roster hides enrollment, preserving a separately verified assignment', () => {
  for (const access of ['denied', 'unavailable', undefined]) {
    const s = sample();
    const c = s.courses[0];
    for (const key of ['booked', 'space', 'available']) delete c[key];
    Object.assign(c, { names: [], access, role: 'instructor' });
    s.events[0].role = 'unconfirmed';
    const row = C.agenda(s)[0];
    assert.deepEqual(row.roles, ['instructor']);
    assert.equal(row.staff, 'instructor');
    assert.equal(row.role, 'instructor');
    assert.equal(row.booked, null);
    assert.equal(row.space, null);
    assert.deepEqual(row.names, []);
    s.events[0].role = 'participant';
    const conflict = C.agenda(s)[0];
    assert.equal(conflict.roleConflict, true);
    assert.equal(conflict.role, 'unconfirmed');
  }
});

test('an instructor in a provider listing still needs an eligible calendar assignment for labels', () => {
  const s = sample();
  s.events[0].role = 'unconfirmed';
  s.courses[0].role = 'instructor';
  assert.throws(() => C.validate(s));
  s.courses[0].names = [];
  const row = C.agenda(s)[0];
  assert.equal(row.role, 'instructor');
  assert.deepEqual(row.names, []);
  assert.equal(row.booked, null);
});

test('course reference and exact blocks disambiguate identically titled classes', () => {
  const s = sample(),
    first = s.events[0],
    c = s.courses[0];
  first.courseRef = c.courseRef = 'alpha';
  s.events.push({ ...first, courseRef: 'beta' });
  s.courses.push({ ...c, courseRef: 'beta', booked: 0, available: 6, names: [] });
  assert.deepEqual(
    C.agenda(s)
      .slice(0, 2)
      .map((row) => row.booked),
    [2, 0],
  );
  s.courses.push({ ...c });
  const duplicate = C.agenda(s)[0];
  assert.equal(duplicate.basis, 'Several possible courses');
  assert.equal(duplicate.booked, null);
  s.courses.pop();
  s.events.push({ ...first });
  assert.throws(() => C.validate(s));
});
test('do not infer a course from a shared title or first day alone', () => {
  const s = sample(),
    c = s.courses[0];
  c.last = '2030-03-08';
  assert.equal(C.agenda(s)[0].booked, null);
  s.events[1].type = s.events[0].type;
  s.events[1].role = 'listed';
  assert.equal(C.agenda(s)[1].booked, null);
  s.events[1].courseRef = s.events[0].courseRef = c.courseRef = 'sample';
  assert.equal(C.agenda(s)[1].booked, 2);
  s.events[1].rsvp = 'declined';
  assert.equal(C.agenda(s)[1].booked, null);
});
test('counter conflicts, unverified roster, inconsistent labels and excessive lengths', () => {
  const s = sample(),
    c = s.courses[0];
  c.space = 4;
  assert.equal(C.agenda(s)[0].booked, null);
  c.space = 6;
  c.available = 2;
  assert.equal(C.agenda(s)[0].basis, 'Capacity and roster disagree');
  for (const label of ['mail@example.com', '012345', '<label>', ' ', 'a'.repeat(65), '\u202e', '']) {
    c.names = [label];
    assert.throws(() => C.validate(s));
  }
  c.names = [];
  c.booked = 0;
  c.access = 'denied';
  assert.throws(() => C.validate(s));
});
test('dates use Mountain time including daylight changes and year boundaries', () => {
  assert.equal(C.stamp('2030-01-01T03:00:00Z'), '2029-12-31T20:00');
  assert.equal(C.stamp('2030-03-10T08:59:00Z'), '2030-03-10T01:59');
  assert.equal(C.stamp('2030-03-10T09:00:00Z'), '2030-03-10T03:00');
  for (const start of [
    '2030-02-30T15:00:00-07:00',
    '2030-03-06T18:00:00-06:00',
    '2030-03-06T18:00',
    '2030-03-06T20:05:00-07:00',
  ]) {
    const s = sample();
    s.events[0].start = start;
    assert.throws(() => C.validate(s));
  }
});
test('no older, future or equal-time conflicting update can replace current evidence', () => {
  const s = sample();
  const now = Date.parse(s.checkedAt);
  assert.equal(C.replace(null, s, now), s);
  assert.equal(C.replace(s, structuredClone(s), now), s);
  for (const offset of [-1, 0, 301]) {
    const n = sample();
    n.events = [];
    n.courses = [];
    n.checkedAt = new Date(now + 1000 * offset).toISOString().replace('.000', '');
    assert.throws(() => C.replace(s, n, now));
  }
  const empty = { ...s, events: [], courses: [], checkedAt: '2030-03-01T16:01:00Z' };
  assert.equal(C.replace(s, empty, now + 60000), empty);
});

test('roster permission cannot suppress an aligned cancellation or promote a contradictory course', () => {
  for (const access of ['denied', 'unavailable', 'allowed', undefined]) {
    const s = sample();
    const c = s.courses[0];
    for (const key of ['booked', 'space', 'available']) delete c[key];
    Object.assign(c, { names: [], access, status: 'Canceled', runStatus: 'confirmed' });
    for (const eventStatus of ['confirmed', 'cancelled']) {
      s.events[0].eventStatus = eventStatus;
      for (const run of ['confirmed', 'unconfirmed', undefined]) {
        c.runStatus = run;
        const row = C.agenda(s)[0];
        const conflict = run === 'confirmed' || eventStatus === 'confirmed';
        assert.equal(
          row.state,
          conflict ? 'Sources disagree' : 'Course canceled',
          access + ' ' + eventStatus + ' ' + run,
        );
        assert.equal(row.provider, 'Canceled');
        assert.equal(row.availableForJump, false);
        assert.deepEqual(row.names, []);
        assert.equal(row.booked, null);
      }
    }
    s.events[0].eventStatus = 'confirmed';
    c.status = 'Open';
    c.runStatus = 'confirmed';
    const active = C.agenda(s)[0];
    assert.equal(active.state, 'Course confirmed');
    assert.equal(active.availableForJump, true);
    assert.equal(active.booked, null);
    s.events[0].rsvp = 'declined';
    assert.equal(C.agenda(s)[0].availableForJump, false);
  }
});
