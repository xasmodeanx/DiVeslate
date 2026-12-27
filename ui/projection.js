// DS-REQ-003/032/033. Open a separate, offline classroom document constructed from a closed module list.
(() => {
  'use strict';
  if (!DS.privateMode) return;
  const modules = [
    'illustrations',
    'vendor/three.min.js',
    'vendor/OrbitControls.js',
    'config.js',
    'ui/glyphs.js',
    'ui/components.js',
    'core/gas.js',
    'core/profile.js',
    'core/estimates.js',
    'core/nitrogen.js',
    'core/exposure.js',
    'core/intervals.js',
    'core/planning.js',
    'core/toolbox.js',
    'ui/fields.js',
    'core/camera.js',
    'ui/scene.js',
    'ui/experiments.js',
    'ui/teaching-kit.js',
    'ui/regulator-model.js',
    'ui/regulator.js',
    'ui/gas-experiments.js',
    'ui/dissolved-gas.js',
    'ui/buoyancy.js',
    'ui/ears.js',
    'ui/pool-models.js',
    'ui/depth-band.js',
    'ui/water-scale.js',
    'core/optics.js',
    'core/trim.js',
    'ui/activities.js',
    'ui/refraction.js',
    'ui/shell-view.js',
    'ui/color-path.js',
    'ui/trim.js',
    'core/lessons.js',
    'ui/clip-player.js',
    'ui/lesson-player.js',
  ];
  /** Keep the sealed data, app router, owner controls and all current views out of the classroom document. */
  function documentFor(model) {
    const lesson = DiveLessons.selectLesson(model);
    const encoded = JSON.stringify(lesson)
      .replace(/</g, '\\u003c')
      .replace(/>/g, '\\u003e')
      .replace(/&/g, '\\u0026');
    const policy = document.head.querySelector('meta[http-equiv="Content-Security-Policy"]');
    if (!policy || !policy.content.includes("connect-src 'none'")) throw Error('Missing offline policy');
    const sources = new Map(
      [...document.body.querySelectorAll('script[data-bundled]')].map((n) => [n.dataset.module, n]),
    );
    const parts = modules.map((name) => {
      const script = sources.get(name);
      if (!script || script.src || !script.textContent) throw Error('Class script unavailable');
      return script.outerHTML;
    });
    return new Blob(
      [
        '<!doctype html><html lang="en" data-mode="presentation"><head><meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">',
        '<meta name="referrer" content="no-referrer">',
        policy.outerHTML,
        '<title>DiveSlate · Classroom</title>',
        ...[...document.head.querySelectorAll('style[data-sheet]')]
          .filter((s) =>
            ['dive.css', 'site.css', 'tools.css', 'lab.css', 'classroom.css', 'lecture.css'].includes(
              s.dataset.sheet,
            ),
          )
          .map((s) => s.outerHTML),
        '</head><body><script type="application/json" id="class-material">',
        encoded,
        '</script>',
        ...parts,
        '</body></html>',
      ],
      { type: 'text/html;charset=utf-8' },
    );
  }
  /** A file-scoped object URL cannot be played from an opaque presentation tab.
   * Offer only a blank message port across the opaque boundary. The selected document has
   * a one-use ticket. Deliver the anonymous Blob through its private port only after it echoes it. */
  function sendClip(classroom, media, ticket) {
    let pending = true;
    const live = new Set();
    function finish() {
      pending = false;
      clearInterval(interval);
      clearTimeout(timeout);
      for (const port of live) port.close();
      live.clear();
      media = null;
    }
    function offer() {
      if (classroom.closed) {
        finish();
        return;
      }
      const { port1, port2 } = new MessageChannel();
      live.add(port1);
      port1.onmessage = (event) => {
        if (!pending || event.data !== ticket) return;
        port1.postMessage(media);
        finish();
      };
      // Opaque URLs have no usable targetOrigin. The offer carries no data or ticket.
      classroom.postMessage('diveslate-clip-port-1', '*', [port2]);
    }
    const interval = setInterval(offer, 140);
    const timeout = setTimeout(finish, 15000);
  }
  /** Check for a blank tab during the click. A block preserves the private setup and never starts a class. */
  function open(model, media = null) {
    if (!DS.vault || location.protocol !== 'file:') throw Error('Unlock the workspace first.');
    if (model.kind === 'clip' && (!(media instanceof Blob) || media instanceof File))
      throw Error('Expected anonymous clip');
    const ticket = media ? 'blob:class-' + crypto.randomUUID() : null;
    const file = documentFor(media ? { ...model, media: ticket } : model);
    const url = URL.createObjectURL(file);
    let classroom = null;
    try {
      classroom = window.open('about:blank', '_blank');
      if (!classroom || classroom.closed) return false;
      classroom.opener = null;
      if (classroom.opener) {
        classroom.close();
        return false;
      }
      // Only after the opener is detached can the audience see any material.
      DS.lock();
      if (DS.vault || !document.body.classList.contains('locked')) throw Error('Lock required');
      classroom.location.replace(url);
      if (media) sendClip(classroom, media, ticket);
      document
        .querySelector('.lock-status')
        ?.replaceChildren('Workspace locked. Share only the Classroom tab.');
      return true;
    } catch {
      classroom?.close();
      document
        .querySelector('.lock-status')
        ?.replaceChildren(
          'The classroom tab could not open. Check your browser and retry from a private screen.',
        );
      throw Error('Classroom unavailable');
    } finally {
      // Revoke the opening capability. The new document is self-contained.
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
  }
  DS.project = open;
})();
