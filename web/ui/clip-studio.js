// DS-REQ-003/032/034. Private, local question cues for a single, explicitly chosen teaching clip.
(() => {
  'use strict';
  if (!DS.privateMode) return;
  const { el, box, text, btn, tool, field, select, icon, callout } = DS;
  const { cards, selectLesson } = DiveLessons;
  const format = 'diveslate-cues-1';
  const formatTime = (n) =>
    Math.floor(n / 60) +
    ':' +
    String(Math.floor(n % 60)).padStart(2, '0') +
    '.' +
    (Math.floor(n * 10 + 0.0001) % 10);
  /** Compare the complete media source, one bounded block at a time, so a large clip stays off the JS heap. */
  async function fingerprint(file, current) {
    const step = 8 * 1024 * 1024;
    const blocks = [];
    for (let at = 0; at < file.size; at += step) {
      if (!current()) return null;
      const bytes = await file.slice(at, at + step).arrayBuffer();
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
      blocks.push(Array.from(hash, (v) => v.toString(16).padStart(2, '0')).join(''));
    }
    return current() ? { bytes: file.size, blocks } : null;
  }
  function studio(root) {
    let ticket = 0,
      source = null,
      staged = null,
      preview = '',
      cues = [],
      editing = -1,
      id = null,
      busy = false;
    const video = el('video', {
      controls: '',
      playsinline: '',
      preload: 'metadata',
      hidden: true,
      'aria-label': 'Private video preview',
    });
    const pick = el('input', {
      type: 'file',
      accept: 'video/mp4,video/webm,video/quicktime,video/x-m4v',
      onchange: choose,
    });
    const files = el('input', {
      type: 'file',
      accept: '.diveslate-cues',
      onchange: restore,
      hidden: true,
    });
    const placeholder = box('clip-placeholder', icon('video', 36), text('Choose a clip to preview'));
    const name = el('p', { class: 'footnote' });
    const status = el('p', { role: 'status', class: 'footnote' });
    const stamp = btn(
      'Use this moment',
      () => {
        video.pause();
        at.value = (Math.floor(video.currentTime * 10) / 10).toFixed(1);
        prompt.focus();
      },
      'watch',
      'button',
    );
    const at = el('input', {
      type: 'number',
      min: 0,
      step: '.1',
      inputmode: 'decimal',
      value: '0',
      name: 'cue-time',
    });
    const prompt = el('textarea', {
      rows: 3,
      maxlength: 280,
      placeholder: 'What do you notice just before the diver turns?',
    });
    const topic = select(
      Object.entries(cards).map(([key, [title]]) => [key, title]),
      'depth-band',
    );
    const list = box('cue-list');
    const add = btn('Add question', insert, 'plus', 'button primary');
    const cancel = btn(
      'Stop editing',
      () => {
        clearEditor();
        ready();
        prompt.focus();
      },
      'x',
      'plain-button',
    );
    cancel.hidden = true;
    const start = btn('Open classroom tab', project, 'projector', 'button primary');
    const save = btn('Save private cues', download, 'file-down');
    const load = btn('Load cues', () => files.click(), 'file-up');
    const clear = btn(
      'Remove clip',
      () => {
        reset();
        status.textContent = 'Clip and questions removed.';
      },
      'trash-2',
      'plain-button',
    );
    const error = el('p', { class: 'invalid', role: 'alert' });
    const actions = box('actions', add, cancel);
    const send = box('actions', start, save, load, files);
    const draft = el('p', { class: 'footnote', role: 'status' });
    const pending = () => editing >= 0 || !!prompt.value.trim();
    prompt.addEventListener('input', ready);
    root.append(
      box(
        'lesson-layout',
        box(
          'lesson-setup',
          el('h2', {}, 'Choose a teaching clip'),
          field(
            'Video file',
            pick,
            'Pick an MP4 or WebM your browser can play. The whole clip, including its audio, must be cleared for this class.',
          ),
          box('clip-preview', placeholder, video),
          name,
          box('lab-row', stamp, clear),
          status,
        ),
        box(
          'demo-pad lesson-prefs',
          el('h2', {}, 'Pause for a question'),
          field(
            'Time in seconds',
            at,
            'Pause the preview and use its current time, or enter a time to the nearest tenth.',
          ),
          field('Question for the class', prompt),
          field('Related experiment', topic),
          actions,
          error,
        ),
      ),
      box(
        'demo-pad',
        el('h2', {}, 'Teaching cues'),
        list,
        draft,
        send,
        callout(
          'For this device',
          'Keep the workspace tab open and locked while teaching. Save cues before class if you want them later. A cue file contains the questions and video fingerprints in plain text. Keep it private and select the same video when you load it.',
        ),
      ),
    );
    function ready() {
      const available = !!source && Number.isFinite(video.duration) && video.duration > 0;
      stamp.disabled = add.disabled = at.disabled = prompt.disabled = topic.disabled = !available || busy;
      const updating = pending();
      start.disabled = save.disabled = !available || !cues.length || busy || updating;
      load.disabled = !available || busy || updating;
      cancel.hidden = !updating;
      if (updating) cancel.replaceChildren(icon('x'), editing >= 0 ? 'Stop editing' : 'Discard draft');
      const message = updating
        ? editing >= 0
          ? 'Update the question or stop editing before saving or teaching.'
          : 'Add the question or discard the draft before saving or teaching.'
        : '';
      if (draft.textContent !== message) draft.textContent = message;
      clear.disabled = !source && !staged;
      list.inert = busy || updating;
    }
    function clearEditor() {
      editing = -1;
      prompt.value = '';
      at.value = '0';
      add.replaceChildren(icon('plus'), 'Add question');
      cancel.hidden = true;
      error.textContent = '';
    }
    function render() {
      list.replaceChildren();
      if (!cues.length)
        list.append(el('p', { class: 'muted' }, 'Add a question at a moment you want the class to see.'));
      for (const [i, cue] of cues.entries()) {
        const jump = btn(
          formatTime(cue.second),
          () => {
            video.pause();
            video.currentTime = cue.second;
          },
          'play',
          'cue-jump',
        );
        jump.setAttribute('aria-label', 'Show clip at ' + formatTime(cue.second));
        const edit = tool('Edit question ' + (i + 1), 'pen-line', () => {
          editing = i;
          at.value = String(cue.second);
          prompt.value = cue.prompt;
          topic.value = cue.demo;
          cancel.hidden = false;
          add.replaceChildren(icon('check'), 'Update question');
          ready();
          prompt.focus();
        });
        const remove = tool('Remove question ' + (i + 1), 'trash-2', () => {
          cues.splice(i, 1);
          clearEditor();
          render();
          add.focus();
        });
        list.append(
          box(
            'clip-cue',
            jump,
            box('cue-question', el('strong', {}, cue.prompt), text(cards[cue.demo][0], 'small muted')),
            box('actions', edit, remove),
          ),
        );
      }
      ready();
    }
    function reset(keepPick = false) {
      ++ticket;
      busy = false;
      source = staged = id = null;
      cues = [];
      clearEditor();
      DS.releaseVideo(video, preview);
      preview = '';
      placeholder.hidden = false;
      if (!keepPick) pick.value = '';
      files.value = '';
      name.textContent = status.textContent = '';
      render();
    }
    function choose() {
      const file = pick.files?.[0];
      if (!file) return;
      reset(true);
      const token = ticket;
      if (!file.size || !/^video\/(mp4|webm|quicktime|x-m4v)$/.test(file.type)) {
        pick.value = '';
        status.textContent = 'Choose a playable MP4 or WebM file.';
        return;
      }
      staged = file;
      ready();
      status.textContent = 'Opening the local preview…';
      video.onloadedmetadata = () => {
        if (token !== ticket) return;
        if (!Number.isFinite(video.duration) || video.duration <= 0) {
          fault();
          return;
        }
        source = file;
        staged = null;
        video.hidden = false;
        placeholder.hidden = true;
        name.textContent = file.name + ' · ' + formatTime(video.duration);
        at.max = String(Math.floor(video.duration * 10) / 10);
        status.textContent =
          'Private preview. Each cue can play up to ten seconds leading into the question.';
        ready();
      };
      function fault() {
        if (token !== ticket) return;
        reset();
        status.textContent =
          'This clip could not open. Try a compatible export you’re allowed to teach from.';
      }
      video.onerror = fault;
      preview = URL.createObjectURL(file);
      video.src = preview;
    }
    function insert() {
      const second = at.valueAsNumber,
        question = prompt.value.trim();
      error.textContent = status.textContent = '';
      if (
        !Number.isFinite(second) ||
        second < 0 ||
        second >= video.duration ||
        at.validity.stepMismatch
      ) {
        error.textContent = 'Pick a time inside the clip, to the nearest tenth of a second.';
        at.focus();
        return;
      }
      if (!question) {
        error.textContent = 'Add a question the class can read.';
        prompt.focus();
        return;
      }
      if (cues.length >= 80 && editing < 0) {
        error.textContent = 'Choose up to 80 questions in this clip.';
        return;
      }
      if (cues.some((c, i) => i !== editing && c.second === second)) {
        error.textContent =
          'A question already uses this moment. Choose another time or edit that question.';
        return;
      }
      const cue = { second, prompt: question, demo: topic.value };
      if (editing >= 0) cues[editing] = cue;
      else cues.push(cue);
      cues.sort((a, b) => a.second - b.second);
      clearEditor();
      render();
      status.textContent = 'Question saved in this preview at ' + formatTime(second) + '.';
    }
    async function identify(operation) {
      if (!source || busy || pending()) return;
      const token = ticket;
      busy = true;
      ready();
      const active = () => ticket === token && !!DS.vault;
      status.textContent = 'Checking this clip locally…';
      try {
        const digest = id || (await fingerprint(source, active));
        if (!active() || !digest) return;
        id = digest;
        await operation(digest, active);
      } catch {
        if (active())
          status.textContent =
            'Couldn’t verify this clip and cue file. Your current questions are unchanged.';
      } finally {
        if (active()) {
          busy = false;
          ready();
        }
      }
    }
    function download() {
      identify((digest) => {
        const encoded = JSON.stringify({ format, ...digest, cues });
        const url = URL.createObjectURL(new Blob([encoded], { type: 'application/json' }));
        const a = el('a', { href: url, download: 'private-questions.diveslate-cues' });
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 15000);
        status.textContent =
          'Private cue file prepared. Keep this file and its original clip together, outside public folders.';
      });
    }
    function restore() {
      const file = files.files?.[0];
      files.value = '';
      if (!file) return;
      identify(async (digest, active) => {
        if (file.size > 1024 * 1024) throw Error('Too large');
        const data = JSON.parse(await file.text());
        if (!active()) return;
        if (
          data.format !== format ||
          digest.bytes !== data.bytes ||
          JSON.stringify(data.blocks) !== JSON.stringify(digest.blocks)
        ) {
          status.textContent =
            'These cues belong to a different clip. Your current questions are unchanged.';
          return;
        }
        const verified = selectLesson({ kind: 'clip', media: preview, cues: data.cues });
        if (
          verified.cues.some(
            (c) =>
              c.second >= video.duration || Math.abs(c.second * 10 - Math.round(c.second * 10)) > 1e-5,
          )
        )
          throw Error('Cue out of range');
        cues = verified.cues;
        clearEditor();
        render();
        status.textContent = 'Loaded ' + cues.length + ' verified questions for this clip.';
      });
    }
    function project() {
      if (!source || busy || pending() || !cues.length) return;
      video.pause();
      // Only the chosen media blob is shared. Drop File properties including path, name and modification date.
      const media = new Blob([source], { type: source.type });
      try {
        if (!DS.project({ kind: 'clip', cues, units: DS.units }, media))
          error.textContent =
            'Classroom tab blocked. Your preview is still private. Allow a new tab and try again.';
      } catch {
        error.textContent = 'Couldn’t open this teaching clip. Check your selection and try again.';
      }
    }
    render();
    return { pause: () => video.pause(), dispose: reset, pending };
  }
  DS.clipStudio = studio;
})();
