// DS-REQ-002/003/050/080. Offline owner boundary. The hosted dashboard never offers a data or key input.
(() => {
  'use strict';
  const { el, box, text, icon, btn, link, asset, heading, section, callout, privateMode: owner } = DS;
  const format = 'diveslate-vault-1';
  const secret = document.getElementById('sealed');
  const role = document.documentElement.dataset.mode;
  let current = null,
    attempt = 0,
    timer = 0,
    lastActivity = 0,
    lockChannel;
  const timeout = 15 * 60 * 1000;
  Object.defineProperty(DS, 'vault', { get: () => current });

  /** Read at most the matching uncompressed limit enforced by the packager. */
  async function unzip(bytes) {
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    const parts = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 256 * 1024 * 1024) {
          await reader.cancel();
          throw Error('Too large');
        }
        parts.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    return JSON.parse(await new Blob(parts).text());
  }
  const bytes = (s) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
  /** Import only a 256-bit key or derive one from a local passphrase. No network or storage requests. */
  async function decrypt(packet, passphrase, keyFile) {
    if (
      !owner ||
      !window.crypto?.subtle ||
      !secret ||
      packet.format !== format ||
      packet.iv.length !== 16
    )
      throw Error('No offline vault');
    const crypto = window.crypto.subtle;
    let key;
    if (packet.salt) {
      if (!passphrase || packet.rounds !== 600000 || [...passphrase].length > 1024)
        throw Error('Unsupported key');
      const base = await crypto.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, [
        'deriveKey',
      ]);
      key = await crypto.deriveKey(
        { name: 'PBKDF2', salt: bytes(packet.salt), iterations: packet.rounds, hash: 'SHA-256' },
        base,
        { name: 'AES-GCM', length: 256 },
        false,
        ['decrypt'],
      );
    } else {
      if (keyFile?.size !== 32) throw Error('Invalid key');
      const raw = new Uint8Array(await keyFile.arrayBuffer());
      try {
        key = await crypto.importKey('raw', raw, { name: 'AES-GCM' }, false, ['decrypt']);
      } finally {
        raw.fill(0);
      }
    }
    const data = await crypto.decrypt(
      { name: 'AES-GCM', iv: bytes(packet.iv), additionalData: new TextEncoder().encode(format) },
      key,
      bytes(packet.payload),
    );
    return checkWorkspace(await unzip(data));
  }
  function alive(event) {
    if (event && current && Date.now() - lastActivity >= timeout) {
      lock();
      return;
    }
    lastActivity = Date.now();
    if (current && !timer)
      timer = window.setInterval(() => {
        if (Date.now() - lastActivity >= timeout) lock();
      }, 15000);
  }
  /** A one-way signal contains no data and cannot grant access. Some file origins are isolated per tab. */
  function lockOthers() {
    try {
      lockChannel?.postMessage('lock');
    } catch {
      /* Manual lock remains local. */
    }
  }
  function lock() {
    clearOwner();
    lockOthers();
  }
  function clearOwner() {
    if (!owner) return;
    ++attempt;
    current = null;
    clearInterval(timer);
    timer = 0;
    document.body.classList.add('locked');
    // History updates can be refused on local files. They never gate clearing the private view.
    try {
      history.replaceState(null, '', location.pathname + '#private');
    } catch {
      /* Keep the current fragment. */
    }
    document.dispatchEvent(new Event('diveslate-lock'));
  }
  /** Single-flight access. Late reads, interrupted input and invalid replacements cannot reactivate a prior view. */
  function locked(root) {
    const id = ++attempt;
    document.body.classList.add('locked');
    document.title = 'Locked · DiveSlate';
    const frame = box('lock-box');
    root.replaceChildren(frame);
    const title = el('h1', { tabindex: -1 }, 'Private workspace');
    frame.append(
      el('img', { src: asset('mark.svg'), width: 55, height: 55, alt: '' }),
      text('DiveSlate · Offline', 'eyebrow'),
      title,
    );
    if (
      !owner ||
      !secret ||
      !window.isSecureContext ||
      !window.crypto?.subtle ||
      !globalThis.DecompressionStream
    ) {
      frame.append(
        callout(
          'Open the original local file',
          'Use a current browser that supports local files, Web Crypto and gzip. This edition cannot be unlocked on a website.',
          'warn',
        ),
      );
      return;
    }
    const packet = JSON.parse(secret.textContent);
    const pass = Boolean(packet.salt);
    const entry = pass
      ? el('input', {
          type: 'password',
          autocomplete: 'off',
          placeholder: 'Private passphrase',
          // 1,024 Unicode code points can take 2,048 UTF-16 units. Allow one
          // extra code point so a longer paste cannot silently use its prefix.
          maxlength: 2050,
        })
      : el('input', { type: 'file', accept: '.key', id: 'unlock-file', class: 'key-input' });
    const status = el('p', { role: 'status', class: 'lock-status' });
    const button = el(
      'button',
      { type: 'submit', class: 'button primary' },
      icon('lock-keyhole', 18),
      pass ? 'Unlock' : 'Choose key file',
    );
    const maxWait = 90000;
    let pending = 0;
    DS.onLeave(() => clearTimeout(pending));
    const choose = async () => {
      if (button.disabled || entry.disabled || id !== attempt) return;
      const file = entry.files?.[0];
      if (!pass && !file) {
        entry.click();
        return;
      }
      const value = pass ? entry.value : '';
      entry.value = '';
      entry.disabled = button.disabled = true;
      status.textContent = 'Checking this workspace…';
      const started = Date.now();
      const active = () => id === attempt && frame.isConnected;
      function expire() {
        if (!active()) return;
        clearOwner();
        document.querySelector('.lock-status')?.replaceChildren('Unlock timed out. Please try again.');
      }
      pending = setTimeout(expire, maxWait);
      try {
        const bundle = await decrypt(packet, value, file);
        if (!active()) return;
        const age = Date.now() - started;
        if (age < 0 || age >= maxWait) {
          expire();
          return;
        }
        current = bundle;
        alive();
        document.body.classList.remove('locked');
        document.dispatchEvent(new Event('diveslate-open'));
      } catch {
        if (!active()) return;
        status.textContent = pass
          ? 'Couldn’t unlock. Check the passphrase and this file.'
          : 'Couldn’t unlock. Choose the matching DiveSlate.key file.';
        entry.disabled = button.disabled = false;
        if (pass) entry.focus();
        else button.focus();
      } finally {
        clearTimeout(pending);
      }
    };
    if (!pass) {
      entry.tabIndex = -1;
      entry.setAttribute('aria-label', 'Key file');
      entry.onchange = choose;
    }
    frame.append(
      el(
        'p',
        {},
        pass
          ? 'Enter your passphrase to open this copy.'
          : 'Choose DiveSlate.key to open this copy. Keep the key separate when you transfer your workspace.',
      ),
      el(
        'form',
        {
          class: 'stack',
          onsubmit: (e) => {
            e.preventDefault();
            choose();
          },
        },
        pass ? DS.field('Passphrase', entry) : entry,
        button,
        status,
      ),
      el(
        'small',
        {},
        'This tab locks after 15 idle minutes. Lock or close every private tab before sharing a device.',
      ),
    );
  }
  if (role === 'owner') {
    DS.guard = (root) => {
      if (current && owner) return false;
      locked(root);
      return true;
    };
    DS.lock = lock;
    DS.lockOthers = lockOthers;
    if (owner) {
      try {
        lockChannel = new BroadcastChannel('diveslate-owner-lock-v1');
        lockChannel.onmessage = (e) => {
          if (e.data === 'lock') clearOwner();
        };
      } catch {
        /* Local files may lack a shared origin. */
      }
    }
    for (const type of ['pointerdown', 'keydown', 'input'])
      window.addEventListener(type, alive, { capture: true, passive: true });
    window.addEventListener('pagehide', () => {
      // A disappearing document must not start any more image work, even for a local logo.
      ++attempt;
      current = null;
      clearInterval(timer);
      timer = 0;
      document.body.classList.add('locked');
      for (const d of document.querySelectorAll('dialog[open]')) d.close();
      DS.clear();
      document.getElementById('notice').replaceChildren();
      document.getElementById('content').replaceChildren();
    });
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) clearOwner();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && current && Date.now() - lastActivity >= timeout) lock();
    });
  }
  function help(root) {
    root.append(
      heading(
        'Owner access',
        'Private workspace',
        'Keep your training library, class roster and personal dives on your own device.',
      ),
      box(
        'offline-guide',
        box(
          'panel stack',
          box('symbol', icon('folder-lock', 25)),
          el('h2', {}, 'Open your offline copy'),
          el(
            'p',
            {},
            'Open DiveSlate.html from your files, then choose its matching DiveSlate.key. On a phone, you can also use the passphrase edition.',
          ),
          callout(
            'This is the public dashboard',
            'There is no account sign-in here. Your archive, lessons and key stay out of the public site.',
          ),
          el(
            'a',
            {
              class: 'more',
              href: 'https://github.com/xasmodeanx/DiVeslate/blob/main/docs/WORKSPACE.md',
              target: '_blank',
              rel: 'noopener noreferrer',
            },
            'Set up or refresh a workspace',
            icon('external-link', 16),
          ),
        ),
        box(
          'panel stack',
          box('symbol', icon('shield-check', 25)),
          el('h2', {}, 'Try the public examples'),
          el('p', {}, 'Use a sample dive or an original lesson without opening your personal material.'),
          box(
            'actions',
            link('Sample replay', '#replay', 'chart-spline'),
            link('Teach a lesson', '#teach', 'presentation'),
          ),
        ),
      ),
    );
  }
  function personal(root) {
    const { history, schedule, library, decks } = current;
    const tile = (name, shape, summary, dest) =>
      el(
        'a',
        { class: 'panel personal-tile', href: dest },
        box('name-line', box('symbol', icon(shape, 24)), icon('arrow-up-right')),
        el('h2', {}, name),
        el('p', {}, summary),
      );
    root.append(
      heading(
        'Local files only',
        'Your workspace',
        'These records are private. Start a separate class presentation before sharing a screen.',
        btn('Lock now', lock, 'lock-keyhole'),
      ),
      box(
        'owner-grid',
        tile(
          'Dive replay',
          'chart-spline',
          history
            ? history.dives.length +
                ' logged dives · ' +
                DS.fmt(
                  history.dives.reduce((n, d) => n + d.rows.length, 0),
                  0,
                ) +
                ' samples'
            : 'No logbook imported',
          '#replay',
        ),
        tile(
          'Class schedule',
          'calendar-days',
          schedule
            ? schedule.events.length + ' calendar entries · Snapshot only'
            : 'No schedule imported',
          '#schedule',
        ),
        tile(
          'SSI Oracle',
          'book-open-text',
          library ? library.documents.length + ' indexed sources' : 'No permitted reference files yet',
          '#reference',
        ),
        tile(
          'Teach a lesson',
          'presentation',
          decks?.decks?.length
            ? decks.decks.length + ' local decks plus the sample'
            : 'Original classroom examples',
          '#teach',
        ),
      ),
      el(
        'section',
        { class: 'group' },
        section('Planning & teaching'),
        box(
          'actions',
          link('Toolbox', '#tools', 'calculator'),
          link('Profile lab', '#lab', 'activity'),
          link('Classroom', '#classroom', 'graduation-cap'),
        ),
      ),
    );
  }
  DS.register(
    'private',
    owner ? 'Workspace' : 'Private workspace',
    owner ? 'shield-check' : 'lock-keyhole',
    owner ? personal : help,
  );
})();
