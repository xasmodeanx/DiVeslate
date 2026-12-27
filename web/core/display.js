// DS-REQ-004/021/022. Only a public unit preference can persist across guides.
// Exercise records, invitations, organizer mode and private displays stay out.
globalThis.DiveDisplay = (() => {
  'use strict';
  const key = 'diveslate.units';
  const allowed = () =>
    /^https?:$/.test(location.protocol) &&
    (document.documentElement.dataset.mode === 'public' || !!document.documentElement.dataset.site);
  function read() {
    try {
      if (allowed() && localStorage.getItem(key) === 'SI') return 'SI';
    } catch {
      /* Allow a tab-local choice when storage is restricted. */
    }
    return 'US';
  }
  function save(units) {
    try {
      if (allowed() && ['US', 'SI'].includes(units)) localStorage.setItem(key, units);
    } catch {
      /* The current display still works. */
    }
  }
  return Object.freeze({ read, save });
})();
