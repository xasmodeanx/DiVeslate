// The outing and the worksheet can run before the first graphics request.
(() => {
  'use strict';
  if (
    typeof createOutingSession === 'undefined' ||
    typeof shapes === 'undefined' ||
    typeof Outing === 'undefined' ||
    typeof CoveSettings === 'undefined' ||
    typeof DiveGuide === 'undefined' ||
    typeof DiveGuide.mount !== 'function'
  )
    return;
  const $ = (id) => document.getElementById(id);
  // JB-053, JB-054. Pages can serve an older document alongside a
  // newly fetched controller. Recover before consuming the fragment,
  // opening a session or touching the visitor's settings.
  const canRetry = $('welcome').open && !location.search && /^https?:$/.test(location.protocol) && navigator.onLine;
  // Only v3 invitations need the optional timing reader. Give a missing
  // file the same single retry. If it's still absent, the ordinary
  // unreadable-link message identifies the example and leaves Plan usable.
  const timedLink = location.hash.startsWith('#invite=3.');
  if (
    (canRetry && timedLink && typeof Itinerary === 'undefined') ||
    typeof Trinidad === 'undefined' ||
    typeof Site === 'undefined' || typeof Outing === 'undefined' ||
    Site.terrainEdition !== 4 || !Site.matchesTerrain(Trinidad) ||
    // The fixed swim, editor sample and explanation must agree. An
    // absent optional script can fall back, but a stale one cannot run.
    (typeof CoveProfile !== 'undefined' && !Site.matchesTerrain(CoveProfile)) ||
    (typeof showDiveReplay === 'function' && !Site.matchesTerrain(showDiveReplay)) ||
    (globalThis.CoveAtlas && !Site.matchesTerrain(CoveAtlas)) ||
    Site.id !== 'trinidad-co' || Trinidad.id !== Site.id || Outing.destination !== Site.id ||
    (typeof Itinerary !== 'undefined' && (!Site.matchesTerrain(Itinerary) || Itinerary.destination !== Site.id)) ||
    $('edition-label')?.title !== 'Trinidad 4' ||
    !$('lake-view') || !$('lake-button') || !$('lake-entry') || !$('lake-stops') || !$('map-place') ||
    !$('photo-level') ||
    !$('near-view') ||
    !$('angle-note') ||
    typeof Outing.pressureLabels !== 'function' || typeof Outing.goalLabel !== 'function'
  ) {
    if (canRetry) {
      const next = new URL(location.href);
      next.search = '?v=Trinidad4';
      location.replace(next.href);
      return;
    }
    // A repeated mismatch, an existing query or an open static guide
    // stays put. Never put the invitation in a request or a saved draft.
    $('edition-label').textContent = 'Update needed';
    const message = 'Some files are out of date. No invitation has opened. When connected, reopen the original link.';
    $('hello').hidden = true;
    $('pending').setAttribute('role', 'status');
    $('pending').textContent = message;
    $('static-guide').querySelector('p').textContent = message;
    $('loading').hidden = true;
    $('load-label').textContent = 'Open the guide';
    $('enter').disabled = false;
    if (location.search === '?v=Trinidad4') {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'outline wide';
      retry.textContent = 'Reload this page';
      retry.onclick = () => location.reload();
      $('pending').append(retry);
    }
    return;
  }
  const pool = $('pool');
  const decemberLevel = Site.level.comparison; // Feet NGVD 29. Provisional comparison in docs/TERRAIN.md.
  const {all,click,show,el,icon,settings,closeSettings,fill,check}=CoveSettings.controls($);
  function report(text) {
    if (document.body.classList.contains('full')) expand(false);
    $('status').firstElementChild.textContent = text;
    show('status', true);
  }
  $('status').querySelector('button').onclick = () => show('status', false);
  let dirty = false,
    scene = null;
  let session = createOutingSession();
  const standard = Trinidad.standard;
  let attached;
  let editorUnitsChosen = false;
  let receivedHash = '';
  let system = standard.system,
    profile = structuredClone(standard.profile),
    selected = -1;
  const editor=bindOutingEditor({
    $,getSession:()=>session,hasWork:()=>dirty,
    onLimits:()=>origin('Edited plan'),
    refreshGas:()=>{if(reviewSteps.step===2)gasSummary();},
    onChange(withdrawn){
      dirty=true;
      reviewSteps.invalidate(withdrawn);
      if(withdrawn){
        copyNotice();
        activeBanner();
      }
      presenter?.reset();
      required();
    }
  });
  const {changed,clearEditorError}=editor;
  function top() {
    document.querySelector('aside').scrollTop = 0;
    document.querySelector('main').scrollTop = 0;
    window.scrollTo(0, 0);
  }
  const preferences = CoveSettings.mount($, refreshUnits, (enabled) => {
    show('status', false);
    closeSettings();
    mode(enabled ? 'plan' : 'dossier');
    if (enabled) $('plan').querySelector('h1').focus({ preventScroll: true });
    else document.querySelector('nav [data-tab=dossier]').focus();
  },()=>dirty||session.pending);
  // The header always opens this tab’s Plan. Only the explicit switch enables editing.
  function mode(tab, proof = false) {
    if (!preferences.pro && ['plan','brief','tools'].includes(tab)) tab = 'dossier';
    const briefing = tab === 'brief' && briefingPlan();
    if (tab === 'brief' && !briefing) return;
    buddyScan?.cancel();
    restoreGuest();
    show('proof', proof);
    const editing = ['plan','brief','tools'].includes(tab);
    show('pro-actions', editing || proof);
    show('dive-tools', tab === 'tools');
    for (const button of all('#pro-actions [data-tab]'))
      button.setAttribute('aria-pressed', button.dataset.tab === tab);
    $('share').setAttribute('aria-pressed', proof);
    if (document.body.classList.contains('full')) expand(false);
    scene?.resetMeasure?.();
    drawer(false);
    options(false);
    document.body.dataset.mode = tab;
    if (tab !== 'explore') terrain.cancel();
    if (tab === 'dossier') guide.display(session.active?.edition, proof ? 'Received' : session.active?.source, proof);

    for (const id of ['explore', 'plan', 'brief', 'dossier']) show(id, tab === id);
    all('header nav button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === (editing ? 'dossier' : tab)));
    if (tab === 'plan') {
      measuredLimit();
      renderStep();
    }
    if (briefing) $('brief-source').textContent = briefing;
    updateStoryteller();
    top();
  }
  all('button[data-tab]').forEach((b) => (b.onclick = () =>
    mode(b.dataset.tab === 'dossier' && preferences.pro ? 'plan' : b.dataset.tab)));
  document.querySelector('nav').onkeydown = (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const buttons = all('header nav button').filter((button) => !button.hidden);
    const b = buttons[(buttons.indexOf(e.target) + (e.key === 'ArrowRight' ? 1 : buttons.length - 1)) % buttons.length];
    b.click();
    b.focus();
  };
  // JB-119. Each object has the same reading in the keyboard and map views.
  const finds = {
    road: [0, 'Gravel track', 'The light strip follows South Shore. High water can cut off the track. Park only where allowed.'],
    trees: [0, 'Piñon and juniper', 'Beyond the pale shore, look for dark patches of woodland on the slopes.'],
    fork: [1, 'Driftwood', 'Look for a forked branch on the gravel. The waterline shifts around it.'],
    boats: [1, 'Boat traffic', 'Wakes can reach shore. Check for boats before surfacing.'],
    flag: [1, 'Dive flag', 'Look for the red flag with a white diagonal stripe above the divers.'],
    cliff: [2, 'The point', 'Two curves in the beach meet here. When the lake is low, look for people waving on the point.'],
    rocks: [3, 'Crayfish', 'Look for long antennae extending from gaps beneath the rocks.'],
    animals: [3, 'Fish and shells', 'Small fish school above the rocks. Look for dark shells on the bottom.'],
    snag: [4, 'Sunken tree', 'A forked trunk shelters a school of fish in this illustration.'],
  };
  // JB-119, JB-176. Keep each map observation with its landmark in the guide.
  function observations(index) {
    const host = $('finds');
    host.replaceChildren();
    for (const [stop, title, text] of Object.values(finds)) {
      // The tree page already describes the trunk in its main caption.
      if (stop !== index || Site.stops[index][3] === 'snag') continue;
      el('h3', title, host);
      el('p', text, host);
    }
    if (index === 3 || index === 5)
      el('p', 'We drew this underwater scene for the story. The rocks and depths are examples.', host, 'fine');
    // JB-205. Keep the model description in the text guide. It stays
    // available before entering the view, after orbiting and without 3D.
    if (Site.stops[index][3] === 'snag') {
      el('h3', 'Looking ashore', host);
      const note = el('p', 'The tree is part of the story. Look south from the starting view above the tree toward the pale strip of gravel. When exposed, the point is on your left. Higher water can cover it.', host);
      note.id = 'shore-view-note';
      $('near-view').setAttribute('aria-describedby', note.id);
    } else $('near-view').removeAttribute('aria-describedby');
  }
  $('stage').addEventListener('discovery', ({ detail }) => {
    if (!Object.hasOwn(finds, detail)) return;
    const [, title, text] = finds[detail];
    el('p', text, modal(title));
  });
  let disposeReplay;
  function stopReplay() {
    disposeReplay?.();
    disposeReplay = null;
  }
  $('modal').addEventListener('close', () => {
    if (!$('modal').open) {
      stopReplay();
      resetManual();
      $('copy-state').textContent = '';
    }
  });
  function modal(title) {
    stopReplay();
    const box = $('modal');
    $('title').textContent = title;
    $('modal-status').textContent = '';
    $('content').replaceChildren();
    $('qr-preview').replaceChildren();
    $('copyLink').onclick = null;
    $('copy-state').textContent = '';
    show('edition-view', false);
    resetManual();
    if (!box.open) box.showModal();
    box.scrollTop = 0;
    return $('content');
  }
  click('close', () => {
    stopReplay();
    $('modal').close();
  });
  // JB-114/115. No plan or team objects enter this dialog.
  if (
    $('quick-tools') &&
    typeof showCalculators === 'function' &&
    typeof QuickEstimates !== 'undefined' &&
    typeof TeamPrep !== 'undefined' &&
    TeamPrep.ratedTank &&
    typeof DiveProfile !== 'undefined' &&
    typeof GasExample !== 'undefined'
  ) {
    show('quick-tools', true);
    click('quick-tools', () => showCalculators(modal('SAC & weights'), el, system));
    $('modal').addEventListener('close', () => {
      const tools = $('content').querySelector('.quick');
      if ($('modal').open || !tools) return;
      tools.remove();
      if (document.activeElement === document.body && !$('dive-tools').hidden) $('quick-tools').focus();
    });
  }
  function help() {
    CoveSettings.about(modal('About Trinidad Lake'), el);
  }
  // JB-161. Native buttons give the same contextual help by touch and keyboard.
  const definitions = {
    altitude: 'The lake sits high above sea level. Air pressure at the surface is lower here than it is at the coast.',
    visibility: 'Suspended silt and plankton can make it hard to see your buddy, even in daylight.',
    freshwater: 'Trinidad Lake is fresh water. With the same gear, you’ll be less buoyant here than in salt water.',
    shore: 'A shore dive starts and ends on land. The entry and exit here depend on water level, footing and access.',
    night: 'After dark, your dive light illuminates a small part of the lake at a time.',
    thermocline: 'A layer of water where the temperature drops quickly as you go deeper.',
    ndl: 'No-decompression limit. Time left at this depth on the dive computer before a direct ascent would require decompression stops.',
    inlet: 'A place where the lake reaches into the shore.',
    pullout: 'A place to stop off the main road. Check signs before parking.',
    ledge: 'A shelf in the rock wall.',
  };
  document.addEventListener('click', (event) => {
    const term = event.target.closest('button[data-term]');
    if (!term) return;
    $('term-title').textContent = term.textContent;
    $('meaning').textContent = definitions[term.dataset.term];
    $('definition').showModal();
  });
  function markTerms(node) {
    const parts = node.textContent.split(/\b(inlet|pullout|ledge|thermoclines?)\b/i);
    if (parts.length === 1) return;
    node.replaceChildren();
    parts.forEach((word, i) => {
      if (i % 2) el('button', word, node, 'term').dataset.term = word.toLowerCase().replace(/s$/, '');
      else node.append(word);
    });
  }
  click('help', help);

  // Plan edits update exactly one source quantity. A unit change redraws only.
  fill('goal', Outing.goals.slice(1, 4));
  $('goal').value = standard.goal;
  // JB-110. Keep a public route snapshot separate from all private settings.
  const editableSwim =
    typeof ProPlanner !== 'undefined' && typeof ProPlanner.workshop === 'function' && !!$('pending-swim') &&
    typeof Itinerary !== 'undefined' &&
    typeof Itinerary.timeline === 'function' &&
    typeof buildLegs === 'function' &&
    typeof CoveProfile !== 'undefined' &&
    typeof DiveProfile !== 'undefined' &&
    typeof showDiveReplay === 'function' &&
    !!DiveProfile.examplePair &&
    Array.isArray(Site.circuitExtrema) &&
    typeof Outing.timeline === 'function';
  function draftOptions(open = false) {
    if (editableSwim) return workshop?.draft(open);
  }
  // JB-072. A replay owns only its open dialog and the initial unit preference.
  if (
    typeof GasExample !== 'undefined' &&
    typeof DiveProfile !== 'undefined' &&
    typeof showDiveReplay === 'function' &&
    globalThis.CoveWater
  ) {
    show('dive-replay', true);
    if (editableSwim) {
      show('build-swim', true);
      click('build-swim', () => {
        disposeReplay = showDiveReplay(
          modal('Edit a timed swim'),
          el,
          system,
          null,
          undefined,
          draftOptions(true),
        );
      });
    }
    click('dive-replay', () => {
      disposeReplay = showDiveReplay(modal('Replay a dive'), el, system, null, undefined);
    });
  }
  // Comparison tools use separate example data.
  if (typeof GasExample !== 'undefined' && typeof showGasExamples === 'function') {
    show('gas-examples', true);
    click('gas-examples', () => {
      showGasExamples(modal('Compare cylinders'), el, system);
    });
  }
  // JB-076. Only a deliberate action in private prep can supply a team.
  const runTeam =
    !$('dive-replay').hidden && typeof TeamPrep !== 'undefined'
      ? (team) => {
          const duration = profile.duration;
          const minutes = duration && !Outing.issue({ duration }) ? Number(duration[0]) : undefined;
          disposeReplay = showDiveReplay(
            modal('Team replay'),
            el,
            system,
            team,
            minutes,
            draftOptions(!!attached),
          );
        }
      : null;
  const planner = typeof ProPlanner === 'undefined' ? null : ProPlanner.mount($, el, runTeam);
  show('limit-plot', !!planner);
  show('tank-notes', !!planner);
  function origin(label) {
    $('draft-origin').textContent = label;
  }
  origin('Starting with the example dive');
  const {inputs,validate,detach,refresh:renderProposal}=mountProposalFields({
    $,el,show,Outing,standard,planner,changed,
    read:()=>({profile,attached,system}),
    clearTiming:()=>{attached=undefined;},
    refreshGas:()=>{if(reviewSteps.step===2)gasSummary();},
    selectUnits(next){editorUnitsChosen=true;system=next;drawPlan();},
  });
  const workshop=planner&&ProPlanner.workshop?.({
    $,el,planner,inputs,site:undefined,
    itinerary:editableSwim?Itinerary:null,
    read:()=>({profile,attached,system}),changed,
    accept(candidate,swim) {
      profile=candidate;
      attached=swim;
      $('goal').value='Sunken tree';
      changed();
      stopReplay();
      $('modal').close();
      move(2);
      origin('Timed swim in your plan');
      drawPlan();
      $('build-swim').focus();
    },
    correct(key,message) {
      stopReplay();
      $('modal').close();
      fail(2,key,message);
    },
  });
  function goalLink() {
    $('route-copy').textContent = Trinidad.route[$('goal').value];
  }
  $('goal').addEventListener('change', detach);
  $('goal').addEventListener('change', goalLink);
  $('goal').addEventListener('change', validate);
  // JB-116/117. Snapshot only. Transfer is a separate, confirmed Pro edit.
  let bedPick = null;
  $('stage').addEventListener('invalidate-pick', () => {
    bedPick = null;
  });
  $('stage').addEventListener('ruler', ({ detail: d }) => {
    const box = modal('Measured legs');
    el('p', 'Illustration only. Use your own instruments and check the site with your buddy.', box, 'fine');
    const notes = el('div', '', box);
    const step = el('label', 'Distance per kick cycle (' + (d.metric ? 'm' : 'ft') + ')', box);
    const length = el('input', '', step);
    const shift = el('label', 'Add to true course (degrees)', box);
    const degrees = el('input', '', shift);
    Object.assign(length, { type: 'number', step: 'any', value: +d.stride.toFixed(5) });
    Object.assign(degrees, { type: 'number', step: 'any', min: -180, max: 180, value: d.offset });
    const apply = el('button', 'Update courses', box, 'outline');
    el(
      'p',
      'These distances and depths come from an illustrated lakebed. Read from the open circle to the solid one. Dashed lines are earlier measurements. Each leg is a separate straight span, including slope. Keep up to 24. New legs replace the oldest. Changing the lake level or tree layer clears them. The compass stays on true north.',
      box,
      'fine',
    );
    const refresh = () => {
      notes.replaceChildren();
      if (d.missed) el('p', 'Try closer to the pin.', notes);
      else if (d.p) {
        const feet = pool.valueAsNumber - Site.level.origin - d.p.y;
        el('strong', 'Last point · ' + d.point(d.p), notes);
        el('button', 'Zoom to this point', notes, 'outline wide').onclick = () => {
          $('modal').close();
          d.zoom(d.p);
        };
        // Keep transfers away from the illustrated trunk and roots.
        const rebuilt =
          flags.snag && Math.hypot(d.p.x - Site.snag.x, d.p.z - Site.snag.z) < 21 + 2.5 * Math.SQRT2;
        if (rebuilt)
          el(
            'p',
            'Choose a point away from the tree to transfer an example depth.',
            notes,
          );
        if (!rebuilt && feet >= 1) {
          const leg = d.saved.find((item) => item.b === d.p);
          bedPick = {
            feet,
            level: pool.valueAsNumber,
            snag: flags.snag,
            source: leg ? 'Leg ' + leg.number + ' end' : 'Map point',
          };
          if (preferences.pro) el('p', 'Open Plan to use this example depth. Check real depths separately.', notes, 'fine');
        }
      }
      if (!d.saved.length) el('p', 'Tap two points on the map to compare them.', notes);
      for (const item of [...d.saved].reverse()) {
        const card = el('div', '', notes, 'paper');
        el('strong', 'Leg ' + item.number + ' · ' + d.format(item.a.distanceTo(item.b)), card);
        el('p', d.point(item.a) + ' → ' + d.point(item.b), card);
        el('p', d.course(item.a, item.b), card);
        el('button', 'Remove leg ' + item.number, card, 'text').onclick = () => {
          d.remove(item);
          bedPick = null;
          if (d.p === item.b) d.p = null;
          refresh();
          apply.focus();
        };
      }
      if (d.saved.length)
        el('button', 'Clear all legs', notes, 'outline').onclick = () => {
          d.erase();
          bedPick = d.p = null;
          refresh();
          apply.focus();
        };
    };
    apply.onclick = () => {
      const stride = length.valueAsNumber;
      const factor = d.metric ? 0.3048 : 1;
      if (!(stride >= factor * 0.5 && stride <= factor * 20) || !degrees.value || !degrees.validity.valid) {
        $('modal-status').textContent =
          'Use ' +
          (d.metric ? '0.1524–6.096 m' : '0.5–20 ft') +
          ' per cycle and a correction from −180 to +180°.';
        return;
      }
      d.update(degrees.valueAsNumber, +length.defaultValue === stride ? null : stride);
      length.defaultValue = length.value;
      refresh();
      $('modal-status').textContent = 'Courses updated for these legs.';
    };
    length.defaultValue = length.value;
    bedPick = null;
    refresh();
  });
  function measuredLimit() {
    const action = $('bed-limit');
    action.hidden = !bedPick || bedPick.level !== pool.valueAsNumber || bedPick.snag !== flags.snag;
    if (!action.hidden && bedPick.feet > 60) action.hidden = true;
    if (action.hidden) return;
    const pick = bedPick;
    const value =
      system === 'SI'
        ? [String(+(pick.feet * 0.3048).toFixed(6)), 'm']
        : [String(+pick.feet.toFixed(1)), 'ft'];
    const label = Outing.display(value, Outing.unit('depth', system)) + (system === 'SI' ? ' m' : ' ft');
    action.textContent = pick.source + ' · Set depth limit to ≈' + label;
    action.onclick = () => {
      if (
        bedPick !== pick ||
        !confirm(
          'This depth is illustrative. Replace your plan depth limit with the model depth of ' +
            label +
            ' at lake level ' +
            CoveSettings.length(pick.level) +
            '?' +
            (attached ? ' This removes the timed swim.' : '') +
            ' Your invitation stays the same.',
        )
      )
        return;
      detach();
      profile.depth = value;
      origin('Model depth · ' + CoveSettings.length(pick.level) + ' lake level');
      changed();
      drawPlan();
      inputs.depth.input.focus();
    };
  }
  function drawPlan() {
    measuredLimit();
    goalLink();
    renderProposal();
  }
  click('restore-height', () => {
    origin('Edited plan');
    profile.altitude = [...standard.profile.altitude];
    changed();
    drawPlan();
  });
  click('reset', () => {
    if (
      !confirm(
        'Clear the proposed limits, cylinders and rates?',
      )
    )
      return;
    clearEditorError();
    changed();
    planner?.reset();
    attached = undefined;
    workshop?.clear();
    show('draft-swim', false);
    origin('Current plan');
    profile = { altitude: [...standard.profile.altitude] };
    drawPlan();
    required();
  });
  const activeHeading = ({ source, edition }) =>
    (source === 'Received' ? 'Invitation' : source) + (edition.time ? ' · Meet ' : ' · ') + DiveGuide.when(edition);
  const reviewSteps=mountOutingSteps({
    ui:{$,all,show,click,top},editor,
    Outing,standard,preferences,workshop,read:()=>({profile,system,attached}),validate,
    mode,activeBanner,showGuest:preview=>guide.display(preview,'Received',true),
    getSession:()=>session,getScanner:()=>buddyScan,
  });
  const {required,fail,move,renderStep,restoreGuest,gasSummary}=reviewSteps;
  const presenter = typeof SiteBriefing !== 'undefined' && typeof SiteBriefing.connect === 'function'
    && typeof createPresenter === 'function' ? SiteBriefing.connect({
      $,click,active:()=>session.active,dirty:()=>dirty,standard,review:reviewSteps,
      reader:createPresenter($,el),
    }) : null;
  function briefingPlan() {
    if (!presenter) return fail(reviewSteps.step, 'editor-error', 'Briefing cards could not load.');
    return presenter.label();
  }

  const sharing=mountOutingShare({
    $,click,show,el,Outing,standard,changed,reviewSteps,activeHeading,modal,
    getSession:()=>session,
    siteName:Trinidad.siteNameSSI,siteId:Trinidad.siteCode,
  });
  const {showCodes,buddyScan,copyNotice,resetManual}=sharing;
  click('emergency-info', () => {
    const host = modal('Emergency Information');
    el('p', 'Call 911 first. Give your actual location and the access point for responders. For a dive emergency, call DAN next.', host);
    const contacts = el('div', '', host, 'emergency-calls');
    for (const [label, number] of [
      ['Call 911', '911'],
      ['DAN · +1 919-684-9111', '+19196849111'],
      ['Park office · ' + Trinidad.parkOffice, '+1' + Trinidad.parkOffice.replaceAll('-', '')],
    ]) el('a', label, contacts, number === '911' ? 'primary' : 'outline').href = 'tel:' + number;
    el('p', 'Trinidad Lake State Park · South Shore, Las Animas County, Colorado', host);
    el('p', 'South Shore lake pin for reference · ' + Trinidad.latitude + ', ' + Trinidad.longitude, host, 'paper');
  });
  click('copyGroup', () => useProposal(session.active?.edition));
  function useProposal(group) {
    if (!group || group.status === 'Canceled' || Outing.issue(group.profile)) return;
    if (
      !confirm(
        'Replace the route, limits and timing? Check your cylinders and rates again before continuing.',
      )
    )
      return;
    if (!Outing.goals.slice(1, 4).includes(group.goal)) return fail(1, 'goal', 'Choose a dive route.');
    if (group.profile.depth && +Outing.display(group.profile.depth, 'm') > 18.288)
      return fail(1, 'goal', 'This dive is deeper than 60 ft. Choose a shallower plan.');
    origin(group === standard ? 'Copied from the example dive' : 'Copied from ' + DiveGuide.when(group));
    if (group !== standard && !editorUnitsChosen) system = group.system;
    profile = structuredClone(group.profile);
    attached = group.swim;
    workshop?.clear();
    show('draft-swim', false);
    $('goal').value = group.goal;
    drawPlan();
    changed();
  }
  // A cancellation always takes precedence over the story.
  function updateStoryteller() {
    const canceled = session.active?.edition.status === 'Canceled';
    const enabled = !canceled;
    if (canceled) {
      show('story', false);
      show('journal', false);
      guidePage();
      document.querySelector('.hero').hidden = false;
      show('places', true);
    }
    document.body.classList.toggle('with-bubbles', enabled);
    for (const node of all('.teller')) node.hidden = !enabled;
    for (const node of all('.plain-guide')) node.hidden = enabled;
    $('tour-label').textContent = enabled ? 'Adventure with Bubbles' : 'Adventure';
    show('walk', readyToEnter && canTour && !canceled && !direct);
    show('visit', readyToEnter && !canceled && !direct);
    $('adventure-tab').setAttribute('aria-label', bookmark ? 'Resume adventure' : finished ? 'Replay adventure' : 'Adventure');
    show('adventure-tab', canTour && !canceled);
    show('next', canTour && !canceled);
    const hasComputer = typeof BuddyInstrument !== 'undefined' && typeof BuddyInstrument?.freeSwim === 'function';
    show('dive', canTour && !!scene?.cinematic && !canceled && hasComputer);
    if (canceled) {
      bookmark = null;
      finished = false;
      adventure.exit();
    }
    if (!$('story').hidden) paintGuide();
    show('dive-log', enabled && !!journal);
    flags.characters = enabled && document.body.dataset.mode === 'explore';
    show('trip-open', !!journey && !!scene?.hasCrew && flags.characters);
    if (!flags.characters) journey?.exit();
    scene?.layers();
  }
  const memoryDepth = $('memory-depth');
  function rememberedLight() {
    const feet = memoryDepth.valueAsNumber;
    const label = CoveSettings.length(feet, CoveSettings.metric() ? 1 : 0);
    $('memory-feet').textContent = label;
    memoryDepth.setAttribute('aria-valuetext', label);
    $('memory-light').style.filter = 'brightness(' + Site.daylight(feet) + ')';
  }
  memoryDepth.oninput = rememberedLight;
  rememberedLight();
  const portrait = $('buddies');
  function missingPortrait() {
    show('buddies', false);
    portrait.parentElement.append(document.createTextNode(portrait.alt));
  }
  function preparePortrait() {
    if (!portrait.naturalWidth || !globalThis.CoveCels?.ready) return;
    CoveCels.logPair($('log-pair'), $('log-wink'));
  }
  const sheet = $('diver-cels');
  if (!sheet.complete) sheet.addEventListener('load', preparePortrait, { once: true });
  if (portrait.complete) {
    if (portrait.naturalWidth) preparePortrait();
    else missingPortrait();
  } else {
    portrait.onload = preparePortrait;
    portrait.onerror = missingPortrait;
  }
  // JB-057. Original public divePlan and buddy code from 9f97cca. No date,
  // current conditions or implied assignment to a visiting guide's group.
  click('standard-plan', () => useProposal(standard));
  const guide = DiveGuide.mount(Trinidad, $, el, () => Site.level.reference, preferences.display, showCodes);
  click('home', () => {
    if (session.pending) return report('Wait for the link to finish copying before reloading.');
    if (dirty) return CoveSettings.leaveDraft(modal('DiveSlate'),el,session.active?.source==='Received');
    if (session.active?.source === 'Received' && receivedHash) {
      try {
        history.replaceState(null, '', location.pathname + receivedHash);
      } catch {
        return report('Open your original link to reload this outing.');
      }
    }
    location.reload();
  });
  click('adventure-tab', () => startAdventure());
  click('open-world', openOverview);
  // Scene-only preview. Rebuild both controls on an outing change so a
  // previous guest's selection cannot override the next outing's month.
  function showWaterLayer() {
    if (!globalThis.CoveWater) return;
    const month = CoveWater.month(true),
      bands = CoveWater.thermoclines(month);
    const metric = $('display-units').value === 'SI';
    const depth = (ft) => Math.round(ft * (metric ? 0.3048 : 1));
    const temp = (ft) => CoveWater.temperature(ft, month, metric) + (metric ? '°C' : '°F');
    let line;
    if (bands.length) {
      const label = bands.length === 1 ? 'Thermocline' : 'Thermoclines';
      line = [
        label,
        ...bands.map(
          ({ top, bottom }) =>
            depth(top) +
            '–' +
            depth(bottom) +
            (metric ? ' m' : ' ft') +
            ' · ' +
            temp(top) +
            ' to ' +
            temp(bottom),
        ),
      ].join('\n');
    } else if (temp(5) !== temp(65)) {
      line = 'Gradual cooling from ' + temp(5) + ' to ' + temp(65) + '.';
    } else line = 'About ' + temp(5) + ' throughout the model.';
    for (const id of ['layer-band', 'swim-band']) {
      $(id).textContent = 'Example · ' + line;
      markTerms($(id));
    }
  }
  // JB-175, JB-179. Use the same depth inputs and display units as the dive computer.
  show('thermal', !!globalThis.CoveWater);
  click('thermal', () => {
    const host = modal('Thermocline');
    const metric = $('display-units').value === 'SI';
    const [{ top, bottom }] = CoveWater.thermoclines(6);
    const depth = (ft) => Math.round(ft * (metric ? 0.3048 : 1));
    el('p', 'A thermocline is a layer where the water cools quickly with depth. In the summer example, look for the biggest drop between ' +
      depth(top) + ' and ' + depth(bottom) + (metric ? ' metres.' : ' feet.'), host);
    const table = el('table', '', host, 'temperatures');
    el('caption', 'Example water temperature · ' + (metric ? '°C' : '°F'), table);
    const heading = table.createTHead().insertRow();
    const seasons = [3, 6, 9, 10, 0];
    el('th', metric ? 'm' : 'ft', heading).scope = 'col';
    for (const month of seasons)
      el('th', CoveWater.sample(0, month).name, heading).scope = 'col';
    const body = table.createTBody();
    for (let ft = 5; ft <= 65; ft += 10) {
      const row = body.insertRow();
      el('th', depth(ft), row).scope = 'row';
      for (const month of seasons) {
        const cell = el('td', CoveWater.temperature(ft, month, metric), row);
        if (month === 6 && (ft === top || ft === bottom)) cell.className = 'transition-band';
      }
    }
  });
  show('visibility', typeof globalThis.CoveWater?.visibility === 'function');
  click('visibility', () => CoveWater.visibility(modal('Visibility'), $('display-units').value === 'SI'));
  function seasonOptions() {
    if (!globalThis.CoveWater) return;
    const title = (month) => CoveWater.sample(0, month).name;
    const normal = title(CoveWater.month());
    for (const id of ['season', 'swim-season']) {
      const select = $(id);
      select.replaceChildren(new Option('Auto · ' + normal, ''));
      for (const month of [4, 7, 10, 11, 1]) {
        select.add(new Option(title(month - 1), month));
      }
      select.value = '';
      select.onchange = () => {
        $('season').value = $('swim-season').value = select.value;
        showWaterLayer();
        scene?.layers();
      };
    }
    showWaterLayer();
    scene?.layers();
  }
  function activeBanner() {
    updateStoryteller();
    const owner = session.active;
    guide.display(owner?.edition, owner?.source);
    $('meet-pin').hidden = owner?.edition.status === 'Canceled';
    $('adventure-tab').disabled = !canTour || owner?.edition.status === 'Canceled';
    if (night !== DiveGuide.dark(Trinidad, owner?.edition)) $('night').click();
    document.body.dataset.month = owner?.edition.date?.slice(5, 7) || '';
    seasonOptions();
    const received = owner?.source === 'Received' && owner.edition.status !== 'Canceled';
    $('edition-label').textContent = !owner ? 'Example dive' :
      owner.edition.status === 'Canceled' ? 'Canceled' : received ? 'Invitation' : 'Guest preview';
    $('meet-pin').textContent = received ? '📍 Dive site · South Shore pin ↗' : '📍 South Shore · Lake pin ↗';
    show('standard-plan', !received);
    show('received', !!owner);
    show('copyGroup', received && Object.keys(owner.edition.profile).length > 0);
    $('received').textContent = '';
    if (owner) {
      const canceled = owner.edition.status === 'Canceled';
      $('received').textContent =
        (canceled ? 'Canceled · ' : owner.source === 'Your preview' ? 'Preview · ' : '') +
        DiveGuide.when(owner.edition);
      $('received').classList.toggle('canceled', canceled);
      // A historical notice can interrupt a story far below the header.
      if (canceled && document.body.dataset.mode === 'explore') top();
    }

  }
  function leaveView() {
    const photoStudy = $('lake-view').open && $('modal').open && $('modal').contains(lakeOpener);
    leaveLake();
    if (photoStudy) $('modal').close();
    buddyScan?.cancel();
    show('proof', false);
    $('definition').close();
    adventure.exit();
    direct = null;
    if (readyToEnter) loaded(100);
    journey?.exit();
  }
  function viewpoint(raw) {
    const view = (raw === '#lake' ? { lake: true } : canTour && CoveLink.parse(raw));
    if (view) {
      leaveView();
      if (session.active?.edition.status === 'Canceled' || $('cards').open || $('modal').open) return true;
      direct = view;
      show('link-error', false);
      if (readyToEnter) loaded(100);
      if (!welcome.open) openView();
      return true;
    }
    return false;
  }
  function freshVisit(){
    // Retire pending work with its visitor. The browser's existing copy
    // may still finish, but its callbacks no longer own the next display.
    session=createOutingSession();
    receivedHash='';
    leaveView();
    if(document.body.classList.contains('full'))expand(false);
    resetOutingVisit({
      ui:{$,all,show},stopReplay,buddyScan,presenter,sharing,reviewSteps,preferences,editor,
      workshop,standard,planner,origin,drawPlan,mode,
      restoreExample(){
        attached=undefined;
        editorUnitsChosen=false;
        system=standard.system;
        profile=structuredClone(standard.profile);
      }
    });
    dirty=false;
  }
  function receive(raw,legacy){
    if(!welcome.open)welcome.showModal();
    $('welcome-title').focus({preventScroll:true});
    welcome.scrollTop=0;
    reviewLink(raw,legacy);
  }
  function reviewLink(raw, legacy) {
    const panel = $('arrival');
    panel.replaceChildren();
    $('visit').textContent='Example plan';
    show('arrival', false);
    show('hello', true);
    show('link-error', false);
    stopReplay();
    if ($('modal').open) $('modal').close();
    resetManual();
    $('copyLink').onclick = null;
    $('qr-preview').replaceChildren();
    $('content').replaceChildren();
    $('edition-text').textContent = '';
    copyNotice();
    let next;
    try {
      if (legacy) throw Error();
      next = Outing.decode(raw);
      if (next.goal === 'Shore orientation') next = { ...next, profile: {} };
    } catch {
      session.clear();
      activeBanner();
      if (!raw && !legacy) return;
      const message = 'This link didn’t open. You’re viewing the example dive.';
      if (welcome.open) {
        $('link-error').textContent = message;
        show('link-error', true);
      } else report(message);
      if (readyToEnter) loaded(100);
      return;
    }
    if (document.body.classList.contains('full')) expand(false);
    if (welcome.open) preferences.display(next.system, false);
    $('visit').textContent='Read the plan';
    receivedHash = raw;
    session.activate(next, 'Received');
    activeBanner();
    if (!welcome.open) return sharing.openGuest();
    const canceled = next.status === 'Canceled';
    el('small', DiveGuide.when(next), panel);
    if (next.host) el('div', 'From ' + next.host, panel);
    if (canceled) el('p', Outing.cancellation, panel);
    else {
      if (next.message) el('p', next.message, panel);
      el('strong', 'Meet the group', panel);
      el('div', next.meet || 'Meeting details to come', panel);
      if (next.leader) el('div', 'MySSI buddy · ' + Outing.buddyName(next), panel);
      if (next.goal !== Outing.goals[0])
        el(
          'div',
          next.goal === 'Shore orientation'
            ? next.goal
            : 'Dive goal · ' + Outing.goalLabel(next.goal),
          panel,
        );
      if (Outing.issue(next.profile)) el('p', 'Ask for a corrected proposal.', panel);
      else if (Object.keys(next.profile).length) {
        const more = el('details', '', panel);
        el('summary', 'View proposal', more);
        el('div', Outing.details(next), more, 'fine');
      }
    }
    if (!canceled) el('div', 'For changes, check your guide’s latest message.', panel, 'fine');
    panel.className = canceled ? 'notice' : 'paper';
    show('arrival', true);
    show('hello', false);
    if (readyToEnter) loaded(100);
    welcome.scrollTop = 0;
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let night = false;
  const flags = {};
  const pins = [];
  Object.assign(pool, { min: Site.level.min, max: Site.level.max, step: 0.01, value: Site.level.reference });
  function changePool(value) {
    bedPick = null;
    scene?.clearMeasure?.();
    pool.value = value;
    const elevation = pool.valueAsNumber;
    poolLabel(elevation);
    scene?.level(elevation);
    if (selected >= 0 && !$('story').hidden) describeStop();
    else if (flags.closeup) viewButton();
  }
  function poolLabel(elevation) {
    const label = CoveSettings.length(elevation);
    $('pool-note').textContent = (CoveSettings.metric() ? 'Metres' : 'Feet') + ' · NGVD 29';
    $('pool-value').textContent = label;
    pool.setAttribute('aria-valuetext', label + ' NGVD 29');
    const source = elevation === decemberLevel ? 'Dec 25, 2026' : 'Lake';
    $('pool-badge').textContent = source + ' preview · ' + label;
    show('pool-badge', elevation !== Site.level.reference);
  }
  // This selection affects the local scene only. No proposal or invitation
  // is edited. The film strip uses the same range and reset as the 3D view.
  click('levels', () => {
    const host = modal('Lake level');
    const photos = el('button', 'Compare past shorelines', host, 'outline wide');
    photos.id = 'past-shores';
    photos.setAttribute('aria-haspopup', 'dialog');
    photos.onclick = showLake;
    const panel = el('div', '', host, 'atlas shore-study');
    const label = el('label', 'Lake elevation', panel);
    label.htmlFor = 'shore-level';
    const value = el('output', '', label);
    const map = el('canvas', '', panel);
    const controls = el('div', '', panel, 'atlas-bar');
    const detail = el('div', '', panel, 'shore-detail');
    const slider = el('input', '', detail);
    slider.id = 'shore-level';
    slider.setAttribute('aria-orientation', 'vertical');
    Object.assign(slider, {
      type: 'range',
      min: pool.min,
      max: pool.max,
      step: pool.step,
      value: pool.value,
    });
    const note = el('div', '', detail);
    const caption = el('p', '', note, 'tideline');
    el('p', 'White follows the model’s waterline. Reset shows the 2017 recreation pool. The lake pin stays put.', note, 'fine');
    for (const [text, level] of [
      ['Low', Site.level.min],
      ['Reset', Site.level.reference],
      ['High', Site.level.max],
    ]) {
      const button = el('button', text, controls, 'outline');
      button.onclick = () => {
        slider.value = level;
        slider.oninput();
      };
    }
    function paint() {
      const level = slider.valueAsNumber;
      value.textContent = ' · ' + CoveSettings.length(level);
      slider.setAttribute('aria-valuetext', CoveSettings.length(level) + ' NGVD 29');
      const diff = level - Site.level.reference;
      caption.textContent = diff
        ? 'Gold marks the model’s starting shoreline. Water is ' +
          CoveSettings.length(Math.abs(diff)) +
          ' ' +
          (diff > 0 ? 'higher.' : 'lower.')
        : 'Try High or Low, or slide to change the level.';
      try {
        CoveAtlas.draw(map, level, { compare: true, wide: true, places: ['parking', 'inlet', 'bluff', 'snag'] });
      } catch {
        map.hidden = true;
        caption.textContent = 'The shoreline view is unavailable.';
      }
    }
    slider.oninput = () => {
      changePool(slider.valueAsNumber);
      paint();
    };
    paint();
  });
  pool.oninput = () => changePool(pool.valueAsNumber);
  click('pool-reset', () => changePool(Site.level.reference));
  // JB-025. Dated USACE reading, not a visit or live feed. This
  // comparison follows the existing level control, outside the planner.
  click('photo-level', () => changePool(decemberLevel));
  changePool(Site.level.reference);
  let journal, journey;
  let finished = false;
  let bookmark = null,
    direct = null,
    readyToEnter = false;
  function paintGuide() {
    const face = $('guide-face');
    face.hidden = !scene?.hasCrew;
    if (!face.hidden) scene.portrait(face, $('speaker').textContent === 'Wink');
  }
  function tell(speaker, line) {
    $('speaker').textContent = speaker;
    $('bubble-line').textContent = line;
    paintGuide();
  }
  // JB-059. Keep one branch of the guide open. Back changes the page,
  // Closing a panel preserves the camera. The house button restores the overview.
  // JB-159. Places and discoveries share one list and one return path.
  function guidePage(page = 'home', title = 'Shore guide') {
    $('explore').dataset.page = page;
    $('guide-heading').textContent = title;
    show('back', page === 'stop');
    show('shelf', page === 'journal');
    top();
  }
  function guideFocus(node) {
    if (document.body.classList.contains('reading')) node.focus({ preventScroll: true });
  }
  // JB-159, JB-171. Fresh entry and exits share the same map framing.
  // A bookmark belongs to Resume only.
  function openOverview() {
    options(false);
    explore(-1, true);
    const button = scene ? $('book') : $('guide-heading');
    if (!button.hidden) button.focus({ preventScroll: true });
  }
  function drawer(open) {
    document.body.classList.toggle('reading', open);
    $('book').setAttribute('aria-expanded', open);
    scene?.layers(); // The open guide changes the space available for landmark labels.
    if (!open) return;
    options(false);
    document.querySelector('aside').scrollTop = 0;
  }
  click('book', () => {
    if (document.body.classList.contains('reading')) return $('fold').click();
    scene?.resetMeasure?.();
    if (flags.lakeArea) {
      show('story', false);
      show('places', true);
      show('journal', false);
      document.querySelector('.hero').hidden = false;
      guidePage('home', 'Lake guide');
    } else if (!$('story').hidden && selected >= 0) describeStop();
    drawer(true);
    guideFocus($('guide-heading'));
  });
  $('measure').addEventListener('click', () => drawer(false));
  click('fold', () => {
    drawer(false);
    $('book').focus();
  });
  click('dive', () => {
    show('status', false);
    drawer(false);
    scene?.resetMeasure?.();
    startAdventure(true);
  });
  // Redraw without calling changePool, which would clear the current measurement.
  function refreshUnits() {
    poolLabel(pool.valueAsNumber);
    rememberedLight();
    journal?.refreshUnits();
    // A proposal with unfinished fields or explicit units owns its input scale.
    if (!editorUnitsChosen && $('proof').hidden && !reviewSteps.section && !Outing.issue(profile)) {
      system = $('display-units').value;
      drawPlan();
    }
    guide.refreshUnits();
    $('gas-tip').textContent = CoveSettings.metric()
      ? 'Each swim starts with a full tank. At 34.5 bar you’ll get an alert. If you’re still underwater at 13.8 bar, you’ll return to the map.'
      : 'Each swim starts with a full tank. At 500 psi you’ll get an alert. If you’re still underwater at 200 psi, you’ll return to the map.';
    showWaterLayer();
    scene?.layers();
  }
  function freeMap() {
    document.body.classList.add('unlocked');
  }
  const canTour = typeof createAdventure === 'function' && typeof CoveLink !== 'undefined';
  const adventure = !canTour
    ? { exit() {}, loss() {} }
    : createAdventure($, reduced, (saved, done, free) => {
        bookmark = saved;
        if (!free) finished = done;
        openOverview();
        updateStoryteller();
      });
  function startAdventure(free = false) {
    if (!canTour) return;
    if (session.active?.edition.status === 'Canceled') return;
    journey?.exit();
    if (document.body.dataset.mode !== 'explore') mode('explore');
    scene?.resetMeasure?.();
    options(false);
    if (document.body.classList.contains('full')) expand(false);
    terrain.whenReady(() => {
      if (session.active?.edition.status !== 'Canceled')
        adventure.start(scene, bookmark, free === true, false, pool.valueAsNumber, selected);
    });
  }
  function openView() {
    const view = direct;
    direct = null;
    if (!view || session.active?.edition.status === 'Canceled') return;
    if (view.lake) {
      if (document.body.dataset.mode !== 'explore') mode('explore');
      openOverview();
      aroundLake('all');
    } else startAdventure();
  }
  function focusStop(index, instant = false) {
    scene?.resetMeasure?.();
    selected = index;
    flags.closeup = false;
    angleNote();
    flags.reading = !$('journal').hidden;
    if (document.body.dataset.mode !== 'explore') mode('explore');
    pins.forEach((p, i) => p.classList.toggle('active', i === index));
    if (index >= 0) scene?.focus(index);
    else scene?.overview(instant);
  }
  const restroom = Site.stops.findIndex((stop) => stop[3] === 'restroom');
  function explore(index, instant = false) {
    freeMap();
    show('back', true);
    show('journal', false);
    focusStop(index, instant);
    drawer(index >= 0);
    guidePage(index >= 0 ? 'stop' : 'home');
    show('story', index >= 0);
    show('places', index < 0);
    document.querySelector('.hero').hidden = index >= 0;
    if (index >= 0) {
      const [name, title] = Site.stops[index];
      $('step').textContent = name;
      $('place').hidden = false;
      $('place').textContent = title;

      show('pin-access', index === 0);
      show('directions', index === 0);
      observations(index);
      describeStop();
      show('previous', false);
      $('next').textContent = bookmark ? 'Resume adventure' : 'Start the adventure';
    }
    top();
    if (index >= 0) guideFocus($('guide-heading'));
  }
  // A guest can deliberately hide the object a buddy would point to.
  const subjects = {
    2: ['cliff', 'The point lies east of the lake pin.', 'Show people on the point'],
    3: ['animals', 'Turn wildlife on and look between the boulders.', 'Show wildlife'],
    4: ['snag', 'Want to see the sunken tree on this slope?', 'Show tree'],
  };
  // JB-032, JB-059, JB-205. A different angle is local to Explore. It
  // never becomes a swim, a route, a position fix or part of a link.
  const views = {
    parking: {
      action: 'Look across the shore', back: 'Back to the pin', subject: 'South Shore pin',
      line: 'The pale track runs along South Shore. At Reset level the pin is near the water’s edge.',
    },
    inlet: {
      action: 'Face the shore from the water', back: 'Back above the waterline', subject: 'Shore from the lake',
      line: 'See where the ripples meet the gravel?',
    },
    bluff: {
      action: 'See the point from the water', back: 'Back above the point', subject: 'Point from the lake',
      line: 'The pale tongue of gravel divides two curves in the shore.',
    },
    snag: {
      action: 'Look ashore from the surface', back: 'Back to the tree', subject: 'Above the tree',
      line: 'Look south from above the tree. When the gravel point is above water, it’s on your left.',
    },
    wall: {
      action: 'Look along the shelf', back: 'Back to the shelf', subject: 'Shale shelf',
      line: 'These shelves are part of the story. Follow the pale bands down the slope.',
    },
  };
  function angleNote(text = '', explain = false) {
    const label = $('angle-note');
    if (label.textContent !== text) label.textContent = text;
    label.hidden = !text;
    // The Water panel hides the status. Give the returning focus the same cue.
    if (explain) $('layers').setAttribute('aria-describedby', label.id);
    else $('layers').removeAttribute('aria-describedby');
  }
  function viewButton() {
    const stop = Site.stops[selected];
    const view = views[stop?.[3]];
    show('near-view', !!scene && !!view);
    if (scene && view && flags.closeup) {
      const submerged = stop[3] === 'snag' && !flags.moved && !Site.pointExposed(pool.valueAsNumber);
      const note = submerged ? 'Point underwater'
        : stop[3] === 'wall' && !flags.ledges ? 'Shelves hidden' : 'Model';
      angleNote((flags.moved ? stop[0] : view.subject) + ' · ' + note, submerged);
    } else angleNote();
    if (view) $('near-view').textContent = flags.closeup ? view.back : view.action;
  }
  $('map').addEventListener('angle-change', () => {
    // A bed zoom leaves the preset while Measure hides the title. Refresh
    // on exit too, before Done can expose the previous viewpoint again.
    if (selected >= 0) describeStop();
    else viewButton();
  });
  click('near-view', () => {
    if (!scene || !views[Site.stops[selected]?.[3]]) return;
    flags.closeup = !flags.closeup;
    scene.focus(selected, true);
    describeStop();
    if (flags.closeup) $('fold').click();
  });
  function describeStop() {
    const stop = Site.stops[selected];
    const subject = subjects[selected];
    const view = flags.closeup && views[stop[3]];
    viewButton();
    const bare = view && stop[3] === 'wall' && !flags.ledges;
    const wetPin = selected === 0 && !Site.pinExposed(pool.valueAsNumber);
    const covered = selected === 2 && !Site.pointExposed(pool.valueAsNumber);
    const hidden = !!(scene && !view && !covered && subject && !flags[subject[0]]);
    show('reveal-layer', hidden);
    if (hidden) $('reveal-layer').textContent = subject[2];
    const message = wetPin ? 'The pin is underwater in this view. Use Reset level to see the model’s starting shoreline.'
      : covered ? 'At this level water covers the gravel point. Use Reset level in Water to see the point again.'
      : bare ? 'The rock shelves are hidden. Turn on Illustrated shelves in Map layers to see them.'
      : view && flags.moved ? 'You’ve moved the view. Use the button above to go back to the first angle.'
      : view ? view.line : hidden ? subject[1] : '';
    $('storytext').textContent = message || stop[2];
    tell(selected === 3 ? 'Wink' : 'Bubbles', message || stop[5]);
    markTerms($('storytext'));
    markTerms($('bubble-line'));
  }
  click('reveal-layer', () => {
    $('layer-' + subjects[selected][0]).click();
    guideFocus($('guide-heading'));
  });
  function returnToGuide() {
    if (flags.closeup) {
      flags.closeup = false;
      angleNote();
      scene?.focus(selected, true);
    }
    show('journal', false);
    show('story', false);
    show('places', true);
    document.querySelector('.hero').hidden = false;
    flags.reading = false;
    scene?.layers();
    drawer(true);
    guidePage();
  }
  // JB-176. Reuse the landmark row for every kind of guide entry.
  function guideEntry(button, symbol, name, description) {
    button.classList.add('guide-entry');
    button.replaceChildren();
    icon(el('span', '', button, 'medal'), symbol);
    const label = el('div', name, button);
    el('em', description, label);
    icon(el('span', '', button), 'ChevronRight');
  }
  for (const [id, symbol, description] of [
    ['thermal', 'Waves', 'Example temperatures by depth'],
    ['visibility', 'Eye', 'Find your buddy in changing water'],
    ['levels', 'SlidersHorizontal', 'Compare shorelines'],
    ['spot', 'Fish', 'Fish, landmarks and the sunken tree'],
    ['tales', 'BookOpen', 'Sopris and the Purgatoire River'],
    ['trip-open', 'Search', 'Find the tree with Bubbles'],
    ['dive-log', 'Users', 'How we became dive buddies'],
  ]) guideEntry($(id), symbol, $(id).textContent, description);
  // JB-206. The same map, compass, light and controls span both views.
  // The dated photo comparison remains under Lake level and doubles as
  // a fallback when the larger terrain is missing.
  function lakeMenu(event) {
    const wide = !!flags.lakeArea;
    // Announce a settled destination, never every compass frame on the way.
    $('map-place').textContent = !event ? '' : wide ?
      (flags.lakeName || 'Trinidad Lake') + ' · Estimated contours' : 'South Shore';
    // Free swim and the ruler belong only to the South Shore model.
    $('viewer').classList.toggle('lake-wide', wide);
    if (wide && [$('dive'), $('measure')].includes(document.activeElement)) $('book').focus();
    $('lake-button').textContent = wide ? 'To South Shore' : 'Whole lake';
    $('lake-button').title = wide ? 'Return to the dive site' : 'Show the whole lake';
    $('book').textContent = wide ? 'Lake guide' : 'Shore guide';
    $('north').title = wide ? 'Whole lake facing north' : 'Face north';
    $('north').setAttribute('aria-label', $('north').title);
    show('stops', !wide);
    show('lake-stops', wide);
    if (wide) {
      guideEntry($('lake-entry'), 'MapPin', 'South Shore', 'Return to the dive site');
      for (const row of $('lake-stops').children)
        row.setAttribute('aria-pressed', String(row.dataset.region === flags.lakeArea));
    } else guideEntry($('lake-entry'), 'Map', 'Explore the lake', 'North shore, river inlet and dam');
    if ($('explore').dataset.page === 'home') $('guide-heading').textContent = $('book').textContent;
  }
  lakeMenu();
  $('map').addEventListener('lake-range', lakeMenu);
  function aroundLake(place, trigger) {
    if (!scene?.around?.length) return showLake(trigger);
    scene.resetMeasure?.();
    options(false);
    drawer(false);
    selected = -1;
    flags.closeup = flags.reading = false;
    angleNote();
    show('journal', false);
    show('story', false);
    show('places', true);
    document.querySelector('.hero').hidden = false;
    guidePage('home', place === 'south' ? 'Shore guide' : 'Lake guide');
    pins.forEach(pin => pin.classList.remove('active'));
    if (place === 'south') scene.returnToSite();
    else scene.lakeView(place);
    $('book').focus({ preventScroll: true });
  }
  function lakeMarkers() {
    const symbols = { south: 'MapPin', north: 'Trees', dam: 'Layers',
      west: 'Waves', levsa: 'Mountain', carpios: 'Mountain', ramp: 'Anchor' };
    for (const mark of scene.around) {
      const choose = () => aroundLake(mark.id);
      if (mark.id !== 'south') {
        const row = el('button', '', $('lake-stops'));
        row.dataset.region = mark.id;
        guideEntry(row, symbols[mark.id], mark.name, {
          north: 'Carpios Ridge campground', dam: 'East end · Stay clear of outlets',
          west: 'Purgatoire River inlet', levsa: 'West of Carpios Ridge',
          carpios: 'The long arm beside the ramp', ramp: 'Launch area · No diving',
        }[mark.id]);
        row.onclick = choose;
      }
      const marker = el('button', '', $('pins'));
      marker.dataset.lake = mark.id;
      marker.style.visibility = 'hidden';
      const picture = el('span', '', marker);
      picture.dataset.i = symbols[mark.id];
      icon(picture, symbols[mark.id]);
      marker.append(mark.name);
      marker.onclick = choose;
      scene.lakePins.push(marker);
    }
  }
  // Dated imagery is separate from the working 3D map. Closing a
  // photograph should restore the control that opened it.
  const lakeBox = $('lake-view');
  let lakeSession, lakeOpener;
  function leaveLake() {
    const target = lakeOpener;
    lakeOpener = null;
    lakeSession?.abort();
    lakeSession = null;
    if (lakeBox.open) lakeBox.close();
    // Local 3D can arrive or disappear while the photographs are open.
    if (target?.isConnected && $('modal').open && $('modal').contains(target)) {
      target.focus({ preventScroll: true });
      return;
    }
    if (!target || document.body.dataset.mode !== 'explore' || document.querySelector('dialog[open]')) return;
    if (target === $('lake-entry')) drawer(true);
    const focus = [target, $('lake-entry'), $('guide-heading'), $('book'), $('open-world')]
      .find(node => node.getClientRects().length);
    focus?.focus({ preventScroll: true });
  }
  async function showLake(event) {
    options(false);
    lakeSession?.abort();
    lakeSession = new AbortController();
    const { signal } = lakeSession;
    const alert = $('lake-message');
    if (!lakeBox.open) {
      lakeOpener = event?.currentTarget || $(scene ? 'lake-button' : 'lake-entry');
      lakeBox.showModal();
    }
    $('lake-notice').hidden = false;
    alert.textContent = 'Opening the lake map…';
    $('lake-retry').hidden = true;
    $('lake-retry').onclick = showLake;
    let timeout;
    try {
      if (!globalThis.TrinidadMap) {
        await Promise.race([
          script('src/reservoir.js?v=Trinidad4'),
          new Promise((_, reject) => { timeout = setTimeout(reject, 16000); }),
        ]);
      }
      if (lakeBox.open && !signal.aborted) {
        TrinidadMap.mount({ $, script, signal, metric: CoveSettings.metric(),
          latitude: Trinidad.latitude, longitude: Trinidad.longitude });
      }
    } catch {
      if (signal.aborted || !lakeBox.open) return;
      alert.textContent = 'The map didn’t load. Try again or use Back to return to South Shore.';
      $('lake-retry').hidden = false;
    } finally {
      clearTimeout(timeout);
    }
  }
  for (const name of ['lake-button', 'lake-entry'])
    click(name, event => aroundLake(flags.lakeArea ? 'south' : 'all', event));
  click('lake-close', leaveLake);
  lakeBox.addEventListener('close', () => { if (!lakeBox.open) leaveLake(); });
  click('lake-shore', () => {
    leaveLake();
    if ($('modal').open) $('modal').close();
    openOverview();
    if (!scene) {
      drawer(true);
      $('lake-entry').focus({ preventScroll: true });
    }
  });
  // JB-178. List order follows arrival needs. Pins retain the terrain indices.
  const placeRows = [];
  Site.stops.forEach(([name, title, , , symbol], i) => {
    const b = el('button', '', $('stops'));
    placeRows[i] = b;
    b.dataset.place = Site.stops[i][3];
    b.onclick = () => explore(i);
    guideEntry(b, symbol, name, title);
    const pin = el('button', '', $('pins'));
    pin.onclick = () => explore(i);
    const marker = el('span', '', pin);
    marker.dataset.i = symbol;
    icon(marker, symbol);
    pin.append(name);
    pins.push(pin);
  });
  placeRows[0].after(placeRows[restroom]);
  click('walk', () => {
    welcome.close();
    startAdventure();
  });
  // Leave the modal first, then run the ordinary mode, home or Pro action.
  $('site-header').addEventListener('click', event => {
    if ($('swim-nav').contains($('site-header')) && event.target.closest('nav button,#home,#pro')) {
      adventure.exit();
    }
  }, true);
  if (globalThis.ResizeObserver) {
    new ResizeObserver(([entry]) => {
      if (entry.contentRect.height) $('cinema').style.setProperty('--bar', entry.contentRect.height + 'px');
    }).observe($('swim-nav'));
  }
  // JB-173. Both shortcuts use the guest Plan tab and preserve the active outing.
  function visitPlan() {
    const plan = document.querySelector('header [data-tab="dossier"]');
    plan.click();
    plan.focus();
  }
  click('visit', () => {
    welcome.close();
    visitPlan();
  });
  $('cinema').addEventListener('model-return', () => {
    adventure.exit();
    report('The computer lost its reading. You’re back above South Shore.');
  });
  $('cinema').addEventListener('gas-return', () => {
    adventure.exit();
    report('Your swim ended at low gas. You’re back above South Shore.');
  });
  click('back', () => {
    returnToGuide();
    placeRows[selected].focus();
  });
  click('next', startAdventure);
  click('overview', () => {
    if (document.body.dataset.mode === 'explore') explore(-1);
  });
  click('north', () => {
    if (flags.lakeArea) return scene?.northUp();
    if (document.body.dataset.mode === 'explore') explore(-1);
    scene.northUp();
  });
  click('night', () => {
    night = !night;
    document.body.classList.toggle('moonlit', night);
    for (const art of all('.panorama, #fallback img')) {
      art.src = art.src.split('#')[0] + (night ? '#moon' : '');
    }
    scene?.lighting(night);
    $('night').setAttribute('aria-pressed', night);
    icon($('night'), night ? 'Sun' : 'Moon');
  });
  // JB-174. Choose a water treatment in View options.
  function setWater(index) {
    $('water').selectedIndex = index;
    scene?.water(index);
  }
  $('water').onchange = () => setWater($('water').selectedIndex);
  click('closer', () => scene.zoom(0.8));
  click('farther', () => scene.zoom(1.25));
  function expand(full) {
    document.body.classList.toggle('full', full);
    const btn = $('expand');
    icon(btn, full ? 'Minimize2' : 'Maximize2');
    btn.title = full ? 'Exit expanded view' : 'Expand view';
    btn.setAttribute('aria-label', btn.title);
    top();
  }
  click('expand', () => expand(!document.body.classList.contains('full')));
  // Both controls change the same live scene. Keep the lake visible while editing.
  function viewPage(map) {
    show('map-settings', map);
    show('water-settings', !map);
    $('water-tab').setAttribute('aria-pressed', !map);
    $('map-tab').setAttribute('aria-pressed', map);
    $('options').scrollTop = 0;
    scene?.layers();
  }
  click('water-tab', () => viewPage(false));
  click('map-tab', () => viewPage(true));
  click('close-options', () => {
    options(false);
    $('layers').focus({ preventScroll: true });
  });
  function options(active) {
    if (active) {
      drawer(false);
      viewPage(false);
    }
    show('options', active);
    $('layers').setAttribute('aria-expanded', active);
    scene?.layers();
    if (active) $('water-tab').focus({ preventScroll: true });
  }
  click('layers', () => options($('options').hidden));
  document.addEventListener('click', (e) => {
    if (!$('options').hidden && !e.target.closest('.top-right, #definition')) options(false);
  });
  document.addEventListener('keydown', (e) => {
    if (
      e.key === 'Escape' &&
      !e.target.closest('#settings') &&
      !e.defaultPrevented &&
      !document.querySelector('dialog[open]')
    ) {
      if (!$('options').hidden) {
        options(false);
        $('layers').focus({ preventScroll: true });
      } else if (document.body.matches('.ready.reading')) $('fold').click();
      else if ($('measure').getAttribute('aria-pressed') === 'true') $('measure').click();
      else if (document.body.classList.contains('full')) expand(false);
    }
  });
  for (const [k, name] of Object.entries({
    snag: 'Sunken tree',
    ledges: 'Illustrated shelves',
    labels: 'Landmarks',
    route: 'Example swim path',
    buddies: 'Divers',
    contours: 'Contours',
    soundings: 'Model depths',
    trees: 'Trees',
    cliff: 'People on the point',
    rocks: 'Boulders',
    flag: 'Dive flag',
    boats: 'Boats',
    animals: 'Wildlife',
    motion: 'Ambient motion',
  })) {
    flags[k] = k !== 'route' && (k !== 'motion' || !reduced.matches);
    const input = check('map-settings', 'layer-' + k, name, flags[k]);
    input.onchange = () => {
      flags[k] = input.checked;
      if (k === 'snag') {
        bedPick = null;
        scene?.clearMeasure?.();
      }
      if (!$('story').hidden && (subjects[selected]?.[0] === k || k === 'ledges')) describeStop();
      scene?.layers();
    };
  }
  function loaded(percent) {
    if (!$('loading')) return;
    const firstReady = !readyToEnter;
    if (readyToEnter && percent < 100) return;
    readyToEnter = percent === 100;
    $('enter').disabled = !readyToEnter;
    const choose = readyToEnter && canTour && !direct && session.active?.edition.status !== 'Canceled';
    show('walk', choose);
    show('visit', readyToEnter && !direct && session.active?.edition.status !== 'Canceled');
    $('enter').className = choose ? 'outline wide' : 'primary wide';
    if (
      firstReady &&
      readyToEnter &&
      welcome.open &&
      [welcome, document.body].includes(document.activeElement)
    )
      $('enter').focus({ preventScroll: true });
    $('load-label').textContent = readyToEnter
      ? session.active?.edition.status === 'Canceled'
        ? 'Close notice'
        : direct?.lake ? 'Open whole lake →' : direct ? 'Start adventure →' : 'Explore on my own'
      : percent < 45
        ? 'Loading the lake…'
        : percent < 75
          ? 'Building the shoreline…'
          : 'Bringing South Shore to life…';
    $('loading').style.width = percent + '%';
    $('loading').classList.toggle('complete', percent === 100);
  }
  function unavailable() {
    adventure.loss();
    journey?.exit();
    show('trip-open', false);
    expand(false);
    document.body.classList.remove('ready');
    scene = null;
    flags.lakeArea = '';
    lakeMenu();
    flags.closeup = false;
    if (!$('story').hidden) describeStop();
    loaded(100);
    show('dive', false);
    $('scene-status').textContent = '3D is unavailable. Use the Shore guide or open Plan.';
    $('map').replaceChildren();
  }
  function script(path) {
    return new Promise((resolve, reject) => {
      const tag = document.createElement('script');
      tag.src = path;
      tag.onload = resolve;
      tag.onerror = reject;
      document.head.append(tag);
    });
  }
  // Do not make the tour or invitation wait for optional reading.
  async function fieldGuide() {
    if (typeof createFieldGuide === 'undefined') await script('src/field.js?v=Trinidad4');
    journal = createFieldGuide(
      $,
      (index, title) => {
        document.querySelector('.hero').hidden = true;
        show('places', false);
        show('story', false);
        show('journal', true);
        guidePage('journal', title);
        focusStop(index);
        if (document.body.classList.contains('ready')) top();
        else $('drawer').scrollIntoView({ block: 'start' });
      },
      () => returnToGuide(),
    );
    show('dive-log', session.active?.edition.status !== 'Canceled');
  }
  // Start terrain loading independently so the pocket atlas also works when
  // a device cannot start WebGL.
  const terrainNames = ['grid', 'basin', 'terrain', 'geography'];
  const moduleFile = (name) =>
    location.protocol === 'file:' ? script('src/' + name + '.js') : import('./' + name + '.js?v=Trinidad4');
  const geography = (
    typeof createScene === 'undefined' ? Promise.all(terrainNames.map(moduleFile)) : Promise.resolve()
  ).then(
    () => {
      if (!Site.matchesTerrain(globalThis.readTrinidadTerrain, globalThis.TrinidadGeography)) return false;
      if (globalThis.CoveAtlas) {
        try {
          CoveAtlas.ready();
          document.dispatchEvent(new Event('cove-relief'));
          guide.refreshMap();
          show('levels', true);
        } catch {}
      }
      return true;
    },
    () => false,
  );
  async function start() {
    const timer = setTimeout(() => {
      if (readyToEnter) return;
      loaded(100);
      if (!scene && !session.active && !direct) $('load-label').textContent = 'Open guide while 3D loads →';
    }, 6000);
    try {
      loaded(15);
      if (typeof THREE === 'undefined') await script('vendor/three.min.js');
      loaded(45);
      if (!THREE.OrbitControls) await script('vendor/OrbitControls.js');
      // Factories have no evaluation-time dependencies. Local file origins
      // block module imports, so load the same sources as classic scripts.
      const modules = JSON.parse($('scene-modules').textContent);
      if (typeof createScene === 'undefined') {
        await Promise.all(
          modules
            .filter(
              (name) => !terrainNames.includes(name) && !(name === 'conditions' && globalThis.CoveWater),
            )
            .map(async (name) => {
              try {
                await moduleFile(name);
              } catch (error) {
                if (!['crew', 'journey', 'compass', 'lens', 'reservoir', 'landscape', 'extent'].includes(name)) throw error;
                // The original plain swimmers still work without the character art.
              }
            }),
        );
      }
      if (!(await geography) || !Site.matchesTerrain(globalThis.createScene, globalThis.createScenery))
        throw Error('Missing or outdated terrain');
      loaded(75);
      scene = createScene($('map'), pins, flags, unavailable, reduced.matches, () => {
        if (scene) updateStoryteller();
      });
      lakeMarkers();
      seasonOptions();
      if (typeof createJourney === 'function' && typeof visitShots === 'function')
        journey = createJourney($, scene, reduced);
      if (pool.valueAsNumber !== Site.level.reference) scene.level(pool.valueAsNumber);
      if (night) scene.lighting(true);
      pins.forEach((pin, i) => {
        const path = globalThis.CoveCompass?.symbols?.[Site.stops[i][3]];
        if (path) {
          const svg =
            '<svg class="glyph" viewBox="-11 -11 22 22" aria-hidden="true"><path d="' + path + '"/></svg>';
          pin.firstChild.innerHTML = svg;
          placeRows[i].firstChild.innerHTML = svg;
        }
      });
      document.body.classList.add('ready');
      $('map').addEventListener('painted', () => loaded(100), { once: true });
      updateStoryteller();
      {
        if (selected >= 0) {
          scene.focus(selected);
          if (!$('story').hidden) describeStop();
        }
      }
    } catch (e) {
      unavailable();
      console.warn('Scene unavailable', e);
    } finally {
      if (readyToEnter) clearTimeout(timer);
    }
  }
  drawPlan();
  document.body.classList.add('interactive');
  fieldGuide().catch(() => console.warn('Field guide unavailable'));
  const welcome = $('welcome');
  if (welcome.open) {
    welcome.close();
    welcome.showModal();
    $('welcome-title').focus({ preventScroll: true });
  }
  welcome.oncancel = (e) => {
    if (!readyToEnter) e.preventDefault();
  };
  welcome.addEventListener('close', () => {
    if (!welcome.open && direct) openView();
    else if (!welcome.open && !document.querySelector('dialog[open]') &&
      document.body.dataset.mode === 'explore') openOverview();
  });
  const terrain = deferTerrain(start);
  mode('explore');
  activeBanner();
  watchOutingVisits({getSession:()=>session,dirty:()=>dirty,reset:freshVisit,receive,view:viewpoint});
  preferences.welcome?.();
  welcome.scrollTop = 0;
  loaded(100);
})();
