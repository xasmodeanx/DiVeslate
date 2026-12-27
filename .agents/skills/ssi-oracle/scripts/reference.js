// DS-REQ-040/041/042/043. Shared local search. Results are evidence for a reader, never a training ruling.
globalThis.DiveReference = (() => {
  'use strict';
  const format = 'diveslate-library-2';
  const excludedStates = new Set([
    'pending',
    'missing',
    'restricted',
    'superseded',
    'not approved for Codex search',
    'no readable text',
  ]);
  const ignored = new Set(
    'a an the do does for in of the are can and is it if in what when who about by how this should according to my with at i we that be was on as required would any have need'.split(
      ' ',
    ),
  );
  const norm = (text) => text.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '');
  const tokenize = (text) => norm(text).match(/[\p{L}\p{N}]+(?:[.,]\d+)?/gu) || [];
  const keyword = (word) =>
    word.length > 4 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word;
  const keywords = (text) =>
    new Set(
      tokenize(text)
        .filter((k) => !ignored.has(k))
        .map(keyword),
    );
  const rejected = () => {
    throw Error('Refresh the private library from the reviewed source inventory.');
  };
  const string = (value) => typeof value === 'string' && value.trim().length > 0;
  const day = (value) =>
    string(value) &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value;
  const descriptor = (doc) => ({
    id: doc.id,
    program: doc.program,
    kind: doc.kind,
    title: doc.title,
    edition: doc.edition,
    state: doc.state,
  });
  /** Input is the complete, integrity-checked collection. The CLI additionally rechecks originals and permissions. */
  function validate(data) {
    if (
      !data ||
      data.format !== format ||
      !Array.isArray(data.documents) ||
      !Array.isArray(data.excluded) ||
      !Number.isSafeInteger(data.missingPrograms) ||
      data.missingPrograms < 0 ||
      !data.excluded.every((d) => d && Object.keys(d).length === 1 && excludedStates.has(d.state)) ||
      !Array.isArray(data.programs) ||
      !data.programs.every(string) ||
      !day(data.reviewed) ||
      !day(data.reviewBy) ||
      data.reviewBy < data.reviewed ||
      typeof data.scopeChecked !== 'boolean' ||
      !/^[a-f0-9]{64}$/.test(data.revision)
    )
      rejected();
    const ids = new Set();
    for (const doc of data.documents) {
      if (
        !doc ||
        !Object.values(descriptor(doc)).every(string) ||
        !data.programs.includes(doc.program) ||
        ids.has(doc.id) ||
        !/^[a-z][a-z0-9-]{0,55}$/.test(doc.id)
      )
        rejected();
      ids.add(doc.id);
    }
    for (const doc of data.documents) {
      if (
        doc.state !== 'current' ||
        !Array.isArray(doc.parts) ||
        !doc.parts.length ||
        !Array.isArray(doc.gaps) ||
        !doc.gaps.every(string) ||
        !doc.parts.every(
          (p) =>
            p &&
            string(p.locator) &&
            string(p.text) &&
            p.text.length <= 3000 &&
            Array.from(p.text).length <= 1500,
        )
      )
        rejected();
    }
    return data;
  }
  /** Report permitted descriptors only. Exclusions keep a reason and no source identity. */
  function status(data, today = new Date()) {
    validate(data);
    const now = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, '0'),
      String(today.getDate()).padStart(2, '0'),
    ].join('-');
    const flags = [];
    if (!data.scopeChecked) flags.push('Course coverage unconfirmed');
    if (!data.documents.length) flags.push('No eligible text');
    if (data.excluded.some((d) => d.state !== 'superseded'))
      flags.push('Some expected materials are unavailable');
    if (data.documents.some((d) => d.gaps.length)) flags.push('Some pages have no searchable text');
    if (!data.documents.some((d) => d.kind === 'standards')) flags.push('No current standards indexed');
    const expired = now > data.reviewBy || now < data.reviewed;
    if (expired) flags.push('Source review needed');
    const repeated = new Set();
    const titles = new Set();
    for (const d of data.documents) {
      const key = norm([d.program, d.kind, d.title].join(' '));
      if (titles.has(key)) repeated.add(d.title);
      titles.add(key);
    }
    if (repeated.size) flags.push('Compare parallel editions of ' + Array.from(repeated).join(', '));
    if (data.missingPrograms) flags.push('Programs without readable material · ' + data.missingPrograms);
    return {
      revision: data.revision,
      reviewed: data.reviewed,
      reviewBy: data.reviewBy,
      scopeChecked: data.scopeChecked,
      programs: data.programs,
      expired,
      flags,
      documents: data.documents.map((d) => ({
        ...descriptor(d),
        passages: d.parts.length,
        gaps: d.gaps,
      })),
      excluded: data.excluded.map((d) => ({ state: d.state })),
    };
  }
  function citation(doc, index) {
    return {
      id: doc.id,
      program: doc.program,
      kind: doc.kind,
      title: doc.title,
      edition: doc.edition,
      number: index + 1,
      locator: doc.parts[index].locator,
    };
  }
  /** Supply limited, plain-text evidence centered on a hit. Explicit read retrieves the entire numbered passage. */
  function snippet(text, terms) {
    const tokens = Array.from(text.matchAll(/[\p{L}\p{N}]+(?:[.,]\d+)?/gu));
    const match = tokens.find((token) => terms.has(keyword(norm(token[0]))));
    const start = Math.max(0, (match?.index || 0) - 120);
    return (start ? '…' : '') + text.slice(start, start + 460) + (text.length > start + 460 ? '…' : '');
  }
  /** Rank body and section matches. Include at least one per matching source before repeats. */
  function search(data, query, { offset = 0, limit = 12, documentId = null, revision = null } = {}) {
    const overview = status(data);
    if (
      overview.expired ||
      (revision && revision !== overview.revision) ||
      !Number.isInteger(offset) ||
      offset < 0 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 40 ||
      !string(query) ||
      query.length > 500 ||
      (documentId && !data.documents.some((d) => d.id === documentId))
    )
      rejected();
    const terms = keywords(query);
    const phrase = norm(query.trim());
    const raw = [];
    const frequencies = new Map();
    let total = 0;
    for (const doc of data.documents) {
      if (documentId && doc.id !== documentId) continue;
      const meta = keywords([doc.program, doc.kind, doc.title].join(' '));
      for (const [i, passage] of doc.parts.entries()) {
        total++;
        const words = keywords(passage.text);
        const section = /^Line \d+ · (.+)$/.exec(passage.locator)?.[1] || '';
        const context = keywords(section.replace(/ · passage \d+$/, ''));
        const found = [...terms].filter((t) => words.has(t) || context.has(t));
        if (!found.length) continue;
        for (const term of found) frequencies.set(term, (frequencies.get(term) || 0) + 1);
        const nearby = [...terms].filter((t) => !words.has(t) && meta.has(t)).length;
        const inBody = found.filter((t) => words.has(t)).length;
        // On equivalent terms favor core course sources and the section's instructions over headings.
        const authority = doc.kind === 'standards' ? 1.2 : doc.kind === 'other' ? -0.8 : 0;
        const heading = Boolean(section && /^#{1,6}\s/.test(passage.text));
        const proximity = found.some((t) => context.has(t)) && !heading ? 1 : 0;
        const exact = norm(passage.text).includes(phrase) || norm(section).includes(phrase);
        raw.push({
          doc,
          i,
          found,
          extra: authority + nearby * 0.3 + inBody + proximity + (exact ? 3 : 0) - (heading ? 0.6 : 0),
        });
      }
    }
    for (const entry of raw)
      entry.score =
        entry.extra +
        entry.found.reduce((n, k) => n + 1 + Math.log((1 + total) / (1 + frequencies.get(k))), 0);
    raw.sort((a, b) => b.score - a.score || a.doc.id.localeCompare(b.doc.id) || a.i - b.i);
    const first = [],
      rest = [],
      matches = new Map();
    for (const hit of raw) {
      const id = hit.doc.id;
      (matches.has(id) ? rest : first).push(hit);
      matches.set(id, (matches.get(id) || 0) + 1);
    }
    const hits = first
      .concat(rest)
      .slice(offset, offset + limit)
      .map(({ doc, i, found }) => ({
        ...citation(doc, i),
        matches: found,
        excerpt: snippet(doc.parts[i].text, terms),
      }));
    return {
      revision: overview.revision,
      flags: overview.flags,
      matchedDocuments: Object.fromEntries(matches),
      total: raw.length,
      offset,
      next: raw.length > offset + limit ? offset + limit : null,
      hits,
    };
  }
  /** Require the exact revision and source identity for a follow-up. No implicit switch between editions. */
  function read(data, id, number, revision) {
    const overview = status(data);
    if (overview.expired || revision !== data.revision) rejected();
    const doc = data.documents.find((d) => d.id === id);
    if (!doc || !Number.isInteger(number) || number < 1 || number > doc.parts.length) rejected();
    return {
      revision,
      flags: overview.flags,
      ...citation(doc, number - 1),
      text: doc.parts[number - 1].text,
      previous: number === 1 ? null : number - 1,
      next: number === doc.parts.length ? null : number + 1,
    };
  }
  return Object.freeze({ format, validate, search, status, read });
})();
if (typeof module !== 'undefined') module.exports = globalThis.DiveReference;
