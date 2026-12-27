// DS-REQ-032/034. Cue playback uses a media blob chosen for this class and no file-system locator.
(() => {
  'use strict';
  const { el, box, text, btn, icon } = DS;
  const clock = (n) =>
    Math.floor(n / 60) +
    ':' +
    String(Math.floor(n % 60)).padStart(2, '0') +
    '.' +
    (Math.floor(n * 10) % 10);
  /** The preview and the classroom own separate URLs. Withdraw each one
   * even when a decoder can no longer reset the media element. */
  function releaseVideo(video, url) {
    video.onerror = video.onended = video.onloadedmetadata = null;
    video.hidden = true;
    video.removeAttribute('src');
    if (url) URL.revokeObjectURL(url);
    try {
      video.pause();
      video.load();
    } catch {
      video.muted = true;
    }
  }
  /** Pause exactly on the selected teaching cue after an optional lead-in. */
  function clipPlayer(container, model) {
    const video = el('video', {
      playsinline: '',
      preload: 'metadata',
      disablepictureinpicture: '',
      disableremoteplayback: '',
      'aria-label': 'Selected classroom clip',
      src: model.media,
    });
    const label = text('', 'eyebrow'),
      prompt = el('h2', {}),
      status = el('p', { role: 'status' });
    const play = btn('Play lead-in', toggle, 'play');
    const go = btn('Show cue', () => seek(cue.second), 'focus', 'plain-button');
    const sound = btn(
      'Turn sound on',
      () => {
        video.muted = !video.muted;
        sound.replaceChildren(
          icon(video.muted ? 'volume-x' : 'volume-2'),
          video.muted ? 'Turn sound on' : 'Mute',
        );
      },
      'volume-x',
      'plain-button',
    );
    video.muted = true;
    container.append(
      box(
        'lecture-clip',
        video,
        box('clip-copy', label, prompt, box('actions', play, go, sound), status),
      ),
    );
    let cue = model.cues[0],
      index = 0,
      revision = 0,
      playing = false,
      nextFrame = 0,
      closed = false;
    function ready() {
      return video.readyState >= 1 && Number.isFinite(video.duration) && cue.second <= video.duration;
    }
    function stopClock() {
      ++revision;
      playing = false;
      if (nextFrame) cancelAnimationFrame(nextFrame);
      nextFrame = 0;
    }
    function pause() {
      stopClock();
      video.pause();
      play.replaceChildren(icon('play'), 'Play lead-in');
    }
    function fault() {
      if (closed) return;
      pause();
      video.hidden = true;
      play.disabled = go.disabled = true;
      status.textContent =
        'The clip is unavailable here. You can still discuss the question or open the experiment.';
    }
    function seek(second) {
      pause();
      if (!ready()) return;
      video.currentTime = second;
      status.textContent = 'Paused at ' + clock(second);
    }
    function frame() {
      if (!playing || closed) return;
      if (video.currentTime >= cue.second || video.ended) {
        seek(cue.second);
        return;
      }
      nextFrame = requestAnimationFrame(frame);
    }
    async function toggle() {
      if (playing) {
        pause();
        status.textContent = 'Paused. Use “Show cue” to return to the question.';
        return;
      }
      if (!ready()) return;
      const id = ++revision;
      const start = Math.max(0, cue.second - 10, index ? model.cues[index - 1].second : 0);
      video.currentTime = start;
      playing = true;
      status.textContent = '';
      play.replaceChildren(icon('pause'), 'Pause');
      try {
        await video.play();
        if (id === revision) frame();
      } catch {
        if (id === revision) {
          pause();
          status.textContent = 'This browser could not play the clip. Try another format.';
        }
      }
    }
    function show(page) {
      index = page;
      cue = model.cues[page];
      pause();
      label.textContent = 'Cue at ' + clock(cue.second);
      prompt.textContent = cue.prompt;
      play.disabled = !cue.second || !ready();
      go.disabled = !ready();
      if (video.readyState >= 1 && !ready()) fault();
      else if (ready()) {
        video.hidden = false;
        seek(cue.second);
      } else status.textContent = 'Opening the selected clip…';
    }
    video.onloadedmetadata = () => {
      if (!closed) show(index);
    };
    video.onerror = fault;
    video.onended = () => {
      if (!closed) seek(cue.second);
    };
    return {
      show,
      pause,
      dispose() {
        if (closed) return;
        closed = true;
        stopClock();
        releaseVideo(video, model.media);
      },
    };
  }
  DS.releaseVideo = releaseVideo;
  DS.clipPlayer = clipPlayer;
})();
