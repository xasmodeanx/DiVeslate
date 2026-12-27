// DS-REQ-003/030–034. One audience surface. Showing a supplement never changes the current slide.
(() => {
  'use strict';
  const { el, box, btn, tool, text, icon, asset, select, callout } = DS;
  const { cards, samples, selectLesson, inDate } = DiveLessons;
  const separate = document.documentElement.dataset.mode === 'presentation';
  /** Static illustrations and original discussion slides use only supplied strings and bundled artwork. */
  function slide(id, eyebrow, title, prompt, answer = false) {
    // A cached lesson definition may predate the distinction between
    // question and answer pictures. Keep the question usable in that case.
    const initial = !answer && DiveLessons.predictions?.[id];
    const alt = initial || cards[id]?.[3];
    const src =
      DiveLessons.predictions && alt && asset('demo-' + id + (initial ? '-start' : '') + '.webp');
    const figure = box('slide-art');
    const unavailable = () => figure.replaceChildren(text('Illustration unavailable', 'muted'));
    if (src) {
      const img = el('img', { alt, onerror: unavailable, src });
      figure.append(img);
    } else unavailable();
    return box(
      'original-slide',
      box('slide-copy', text(eyebrow, 'eyebrow'), el('h2', {}, title), el('p', {}, prompt)),
      figure,
    );
  }
  /** A private presentation always ends on an inert screen. A public one returns to the lesson chooser. */
  function neutral(failed = false) {
    document.title = 'DiveSlate · Classroom';
    document.body.classList.remove('presenting');
    document.body.replaceChildren(
      box(
        'class-ended',
        icon(failed ? 'circle-alert' : 'presentation', 44),
        el('h1', {}, failed ? 'Lesson unavailable' : 'Lesson ended'),
        el('p', {}, 'Stop sharing before you close this tab.'),
      ),
    );
  }
  function play(input, trigger) {
    const model = selectLesson(input);
    if (!separate && model.kind !== 'sample') throw Error('Use the isolated classroom tab.');
    const count = model.kind === 'clip' ? model.cues.length : model.links.length;
    const noun = model.kind === 'clip' ? 'Cue' : 'Slide';
    let index = model.start || 0,
      ended = false,
      dispose = null,
      opener = null,
      mode = '',
      pending = 0,
      paused = false;
    let source = null,
      pointer = null,
      review = null;
    const stage = box('project-screen');
    const material = box('project-material');
    const extra = box('project-extra');
    extra.hidden = true;
    const curtain = box(
      'curtain',
      icon('waves', 52),
      el('p', {}, 'Class paused'),
      btn('Resume lesson', toggleBreak, 'play', 'button primary'),
    );
    curtain.hidden = true;
    const progress = el('span', { 'aria-live': 'polite', 'aria-atomic': 'true', class: 'slide-counter' });
    const title = text('DiveSlate', 'lecture-heading');
    const close = btn('End lesson', () => end(), 'x', 'plain-button end-class');
    const full = tool('Enter full screen', 'maximize', fullscreen);
    const rest = tool('Pause class', 'pause', toggleBreak);
    const back = btn('Back to slide', resume, 'arrow-left', 'button primary');
    const status = text('', 'lecture-status');
    status.setAttribute('role', 'status');
    const prev = tool('Previous ' + noun.toLowerCase(), 'chevron-left', () => step(-1));
    const next = tool('Next ' + noun.toLowerCase(), 'chevron-right', () => step(1));
    const paging = box('slide-navigation', prev, progress, next);
    const openIllustration = btn('Illustration', (e) => supplement('picture', e.currentTarget), 'image');
    const openDemo = btn(
      'Experiment',
      (e) => supplement('experiment', e.currentTarget),
      'boxes',
      'button primary',
    );
    const topic = select(
      Object.entries(cards).map(([id, [name]]) => [id, name]),
      '',
      changeTopic,
      { 'aria-label': 'Illustration or experiment' },
    );
    const panel = box('project-actions', topic, openIllustration, openDemo);
    const header = box(
      'lecture-top',
      box('project-title', icon('graduation-cap'), title),
      back,
      box('lecture-right', status, rest, full, close),
    );
    back.hidden = true;
    const footer = box('lecture-bottom', paging, panel);
    stage.append(material, extra);
    const shell = el(
      'dialog',
      { class: 'lecture', 'aria-label': 'Class presentation' },
      header,
      stage,
      footer,
      curtain,
    );
    const interactive = (target) =>
      target.closest?.('button,input,select,video,a,textarea,canvas,[contenteditable]');
    document.body.append(shell);
    document.body.classList.add('presenting');
    shell.showModal();
    if (!document.documentElement.requestFullscreen) full.hidden = true;
    if (model.kind === 'clip') source = DS.clipPlayer(material, model);
    function permitted() {
      return model.kind !== 'pages' || inDate(model.until);
    }
    function refresh() {
      if (!permitted()) {
        end(true);
        return;
      }
      status.textContent = '';
      title.textContent =
        model.kind === 'sample'
          ? samples[model.id].title
          : model.kind === 'clip'
            ? 'Class clip'
            : 'Classroom';
      progress.textContent = noun + ' ' + (index + 1) + ' of ' + count;
      prev.disabled = index === 0;
      next.disabled = index === count - 1;
      const token = ++pending;
      if (model.kind === 'sample') {
        const [id, t, p] = samples[model.id].pages[index];
        material.replaceChildren(slide(id, 'Think it through', t, p));
      } else if (model.kind === 'pages') {
        const img = el('img', {
          class: 'project-page',
          alt: 'Slide ' + (index + 1) + ' of ' + count,
          draggable: 'false',
        });
        const loading = text('Opening slide…', 'muted');
        material.replaceChildren(loading);
        img.onload = () => {
          if (!ended && token === pending) material.replaceChildren(img);
        };
        img.onerror = () => {
          if (!ended && token === pending)
            material.replaceChildren(
              callout('Slide unavailable', 'Return to a readable slide or end this lesson.', 'warn'),
            );
        };
        img.src = 'data:image/jpeg;base64,' + model.pages[index];
      } else source.show(index);
      topic.value = model.kind === 'clip' ? model.cues[index].demo : model.links[index];
      stage.scrollTop = 0;
    }
    function changeTopic(id) {
      if (model.kind === 'clip') model.cues[index].demo = id;
      else model.links[index] = id;
    }
    function step(delta) {
      if (paused || mode || ended || index + delta < 0 || index + delta >= count || !delta) return;
      index += delta;
      refresh();
      if (document.activeElement === document.body || document.activeElement?.disabled)
        (next.disabled ? prev : next).focus({ preventScroll: true });
    }
    function clearExtra() {
      const release = dispose;
      dispose = null;
      try {
        release?.();
      } catch {
        // Return to the slide or finish withdrawal without projecting a cleanup error.
      } finally {
        extra.replaceChildren();
      }
    }
    function supplement(kind, from) {
      if (!permitted()) {
        end(true);
        return;
      }
      if (paused || ended || mode) return;
      opener = from;
      mode = kind;
      source?.pause();
      globalThis.speechSynthesis?.cancel();
      material.hidden = footer.hidden = true;
      extra.hidden = back.hidden = false;
      stage.classList.add('with-extra');
      back.replaceChildren(icon('arrow-left'), 'Back to ' + noun.toLowerCase() + ' ' + (index + 1));
      const id = topic.value;
      const [name, t, p] = cards[id];
      title.textContent = name;
      try {
        if (mode === 'picture') extra.replaceChildren(slide(id, name, t, p, true));
        else dispose = DS.experiments.mount(extra, id);
      } catch {
        clearExtra();
        extra.replaceChildren(
          callout('Supplement unavailable', 'Use the back button to continue the lesson.', 'warn'),
        );
      }
      stage.scrollTop = 0;
      back.focus();
    }
    function resume() {
      if (!permitted()) return end(true);
      if (ended || paused || !mode) return;
      clearExtra();
      mode = '';
      back.hidden = extra.hidden = true;
      footer.hidden = material.hidden = false;
      stage.classList.remove('with-extra');
      title.textContent =
        model.kind === 'sample'
          ? samples[model.id].title
          : model.kind === 'clip'
            ? 'Class clip'
            : 'Classroom';
      stage.scrollTop = 0;
      opener?.focus({ preventScroll: true });
      opener = null;
    }
    function toggleBreak() {
      if (!permitted()) return end(true);
      if (ended) return;
      paused = !paused;
      dispose?.suspend?.(paused);
      if (paused) {
        source?.pause();
        globalThis.speechSynthesis?.cancel();
        header.inert = stage.inert = footer.inert = true;
        curtain.hidden = false;
        curtain.querySelector('button').focus();
      } else {
        header.inert = stage.inert = footer.inert = false;
        curtain.hidden = true;
        (mode ? back : rest).focus();
      }
    }
    async function fullscreen() {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch {
        status.textContent = 'Full screen unavailable';
      }
    }
    function fullChanged() {
      const active = !!document.fullscreenElement;
      const label = active ? 'Leave full screen' : 'Enter full screen';
      full.title = label;
      full.setAttribute('aria-label', label);
      full.replaceChildren(icon(active ? 'minimize' : 'maximize'));
    }
    function end(failed = false) {
      if (ended) return;
      ended = true;
      pending++;
      // Withdraw displayed content first. The browser may have lost a graphics
      // or media resource by the time the review deadline is reached.
      if (separate) neutral(failed);
      else {
        shell.remove();
        document.body.classList.remove('presenting');
      }
      document.removeEventListener('fullscreenchange', fullChanged);
      window.removeEventListener('pagehide', leaving);
      review?.stop();
      clearExtra();
      try {
        source?.dispose();
      } catch {
        // A failed media shutdown must not hold up the remaining cleanup.
      }
      globalThis.speechSynthesis?.cancel();
      if (document.fullscreenElement === document.documentElement)
        document.exitFullscreen().catch(() => {});
      if (!separate) trigger?.focus();
    }
    const leaving = () => end();
    window.addEventListener('pagehide', leaving);
    document.addEventListener('fullscreenchange', fullChanged);
    shell.oncancel = (e) => {
      e.preventDefault();
      if (paused) toggleBreak();
      else if (mode) resume();
      else end();
    };
    shell.onkeydown = (e) => {
      if (
        e.defaultPrevented ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.isComposing ||
        e.target.closest('input,select,textarea,video,canvas')
      )
        return;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (paused) toggleBreak();
        else if (mode) resume();
        else end();
        return;
      }
      if (mode || paused) return;
      const delta = {
        ArrowLeft: -1,
        PageUp: -1,
        ArrowRight: 1,
        PageDown: 1,
        Home: -index,
        End: count - 1 - index,
      }[e.key];
      if (!Number.isFinite(delta)) return;
      e.preventDefault();
      step(delta);
    };
    material.onpointerdown = (e) => {
      pointer = e.isPrimary && !interactive(e.target) ? [e.clientX, e.clientY, e.pointerId] : null;
    };
    material.onpointercancel = () => {
      pointer = null;
    };
    material.onpointerup = (e) => {
      if (!pointer || pointer[2] !== e.pointerId) return;
      const x = e.clientX - pointer[0],
        y = e.clientY - pointer[1];
      pointer = null;
      if (Math.abs(x) > 55 && Math.abs(x) > 2 * Math.abs(y)) step(x < 0 ? 1 : -1);
    };
    if (model.kind === 'pages') review = DS.watchReview(permitted, () => end(true));
    if (!ended) refresh();
    if (!ended) (next.disabled ? openDemo : next).focus({ preventScroll: true });
    return end;
  }
  /** Claim a one-time clip without retaining any source window or file handle. */
  function receiveClip(selected) {
    const waiting = box('class-ended', icon('video', 40), text('Opening the selected clip…'));
    document.body.append(waiting);
    let done = false;
    const ports = new Set();
    function stop() {
      done = true;
      window.removeEventListener('message', accept);
      window.removeEventListener('pagehide', stop);
      for (const p of ports) p.close();
      ports.clear();
      clearTimeout(timeout);
      waiting.remove();
    }
    function accept(event) {
      if (
        done ||
        event.data !== 'diveslate-clip-port-1' ||
        event.ports.length !== 1 ||
        !['null', 'file://'].includes(event.origin)
      )
        return;
      const port = event.ports[0];
      ports.add(port);
      port.onmessage = (message) => {
        const file = message.data;
        if (
          done ||
          !(file instanceof Blob) ||
          file instanceof File ||
          !/^video\/(mp4|webm|x-m4v|quicktime)$/.test(file.type)
        )
          return;
        stop();
        let url;
        try {
          url = URL.createObjectURL(file);
          play({ ...selected, media: url });
        } catch {
          neutral(true);
          // No player took ownership of the anonymous video.
          if (url) URL.revokeObjectURL(url);
        }
      };
      port.postMessage(selected.media);
    }
    const timeout = setTimeout(() => {
      stop();
      neutral(true);
    }, 16000);
    window.addEventListener('message', accept);
    window.addEventListener('pagehide', stop);
  }
  DS.present = { play, slide };
  if (separate) {
    try {
      if (window.opener || location.protocol !== 'blob:') throw Error('Unsupported context.');
      URL.revokeObjectURL(location.href.split('#')[0]);
      const packet = document.getElementById('class-material');
      const selected = JSON.parse(packet.textContent);
      packet.remove();
      DS.setUnits(selected.units);
      if (selected.kind === 'clip') receiveClip(selectLesson(selected));
      else play(selected);
    } catch {
      neutral(true);
    }
  }
})();
