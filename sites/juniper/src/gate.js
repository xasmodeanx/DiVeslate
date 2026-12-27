// Keep the static guide available even when a core script never arrives.
const gate = document.getElementById('enter');
gate.disabled = true;
document.getElementById('load-label').textContent = 'Opening the guide…';
setTimeout(() => {
  if (!document.body.classList.contains('interactive')) {
    gate.disabled = false;
    document.getElementById('load-label').textContent = 'Open the guide';
  }
}, 4000);

// DS-REQ-011/012/013. A reader can inspect the outing before downloading scene data.
// Start on the first map or story request. One in-flight attempt serves repeated input.
// A change of intent retires a delayed tour without discarding the shared map.
function deferTerrain(start, chooseMap) {
  // DS-REQ-011/013. A fresh invitation first resets to Plan. Only an explicit
  // Explore submission changes that choice before the native dialog closes.
  if (chooseMap) {
    document.getElementById('destinations').addEventListener('submit', (event) => {
      if (
        event.submitter === gate &&
        !event.defaultPrevented &&
        !gate.disabled &&
        document.getElementById('welcome').open
      )
        chooseMap();
    });
  }
  let flight = null;
  let intent = 0;
  let settled = false;
  function open() {
    if (!flight) {
      flight = Promise.resolve(start()).finally(() => {
        settled = true;
      });
    }
    return flight;
  }
  function cancel() {
    ++intent;
  }
  function whenReady(continueVisit) {
    const owner = ++intent;
    if (settled) return continueVisit();
    open().then(() => {
      if (
        intent === owner &&
        !document.getElementById('welcome').open &&
        document.body.dataset.mode === 'explore'
      )
        continueVisit();
    });
  }
  document.addEventListener(
    'click',
    (event) => {
      if (
        event.target.closest('#open-world,#walk,#adventure-tab,#next,#dive') ||
        (!chooseMap && event.target.closest('#enter'))
      )
        open();
      if (event.target.closest('#site-header button,#settings,#visit,#home,#book,#pins,#stops,#actions'))
        cancel();
    },
    true,
  );
  window.addEventListener('hashchange', cancel);
  window.addEventListener('pagehide', cancel);
  document.getElementById('welcome').addEventListener('close', () => {
    if (!document.getElementById('welcome').open && document.body.dataset.mode === 'explore') open();
  });
  return { open, cancel, whenReady };
}
