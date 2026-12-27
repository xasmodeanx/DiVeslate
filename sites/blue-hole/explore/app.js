// BH-012, BH-015–017. Juniper’s guest and organizer controls, with Blue Hole's
// own invitation scheme, depth exercise, terrain and visitor lifecycle.
(() => {
  'use strict';
  if (typeof Spring === 'undefined' || typeof createOutingSession !== 'function' ||
      typeof shapes === 'undefined' || typeof CoveSettings === 'undefined' ||
      typeof DiveGuide === 'undefined' || document.documentElement.dataset.edition !== '15-plan') return;
  const Outing = Spring.invitation, Itinerary = Spring.itinerary;
  const welcome = document.getElementById('welcome');
  const $ = (id) => document.getElementById(id);
  const {all,click,show,el,icon,settings,closeSettings,fill,check}=CoveSettings.controls($);
  function report(text) {
    if (document.body.classList.contains('full')) expand(false);
    $('status').firstElementChild.textContent = text;
    show('status', true);
  }
  $('status').querySelector('button').onclick = () => show('status', false);
  let dirty = false;
  let session = createOutingSession();
  const standard = Spring.standard;
  let attached;
  let editorUnitsChosen = false;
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
    experience.cancelWaiting();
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
    experience.resetMeasure();
    drawer(false);
    options(false);
    document.body.dataset.mode = tab;
    if (tab === 'dossier') guide.display(session.active?.edition, proof ? 'Received' : session.active?.source, proof);

    for (const id of ['explore', 'plan', 'brief', 'dossier']) show(id, tab === id);
    all('header nav button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === (editing ? 'dossier' : tab)));
    if (tab === 'plan') {
      renderStep();
    }
    if (briefing) $('brief-source').textContent = briefing;
    experience.refresh();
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
    click('quick-tools', () => showCalculators(modal('SAC & weights'), el, system, Spring.pressureHint));
    $('modal').addEventListener('close', () => {
      const tools = $('content').querySelector('.quick');
      if ($('modal').open || !tools) return;
      tools.remove();
      if (document.activeElement === document.body && !$('dive-tools').hidden) $('quick-tools').focus();
    });
  }
  function help() {
    CoveSettings.about(modal('About Blue Hole'), el);
  }
  // JB-161. Native buttons give the same contextual help by touch and keyboard.
  const definitions = {
    altitude: 'The spring sits high above sea level. Air pressure at the surface is lower here than it is at the coast.',
    visibility: 'Visibility describes how far you can see underwater. Light, particles and activity change it.',
    freshwater: 'Blue Hole is fresh water. With the same gear, you’ll be less buoyant here than in salt water.',
    spring: 'At a spring, groundwater reaches the surface. At Blue Hole it rises into this deep pool.',
    cenote: 'A natural opening where the ground over a water-filled cavity collapsed.',
    night: 'After dark, your light illuminates a small part of the spring at a time.',
    ndl: 'No-decompression limit. The simulation estimates whole minutes left at this depth before a direct ascent would require stops. It uses air, an ascent at 10 m/min (about 33 ft/min), 0.85 bar at the surface and GF High 85%. Use your own computer in the water.',
    ledge: 'A shelf in the rock wall.',
  };
  document.addEventListener('click', (event) => {
    const term = event.target.closest('button[data-term]');
    if (!term) return;
    $('term-title').textContent = term.textContent;
    $('meaning').textContent = definitions[term.dataset.term];
    $('definition').showModal();
  });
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
    typeof DiveProfile !== 'undefined' &&
    typeof showDiveReplay === 'function' &&
    !!DiveProfile.examplePair &&
    typeof Outing.timeline === 'function';
  function draftOptions(open = false) {
    if (editableSwim) return workshop?.draft(open);
  }
  // JB-072. A replay owns only its open dialog and the initial unit preference.
  if (
    typeof GasExample !== 'undefined' &&
    typeof DiveProfile !== 'undefined' &&
    typeof showDiveReplay === 'function' &&
    typeof Spring !== 'undefined'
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
  const planner = typeof ProPlanner === 'undefined' ? null : ProPlanner.mount($, el, runTeam, Itinerary,
    (row, planned=profile.start)=>Spring.readDiver(row,planned));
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
    $,el,planner,inputs,site:Spring,
    itinerary:editableSwim?Itinerary:null,
    read:()=>({profile,attached,system}),changed,
    accept(candidate,swim) {
      profile=candidate;
      attached=swim;
      $('goal').value=Spring.goals[1];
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
    $('route-copy').textContent = Spring.route[$('goal').value];
  }
  $('goal').addEventListener('change', detach);
  $('goal').addEventListener('change', goalLink);
  $('goal').addEventListener('change', validate);
  function drawPlan() {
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
  const activeHeading = ({ source, edition }) => source + ' · ' + DiveGuide.when(edition);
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
      reader:createPresenter($,el),direct:true,
    }) : null;
  function briefingPlan() {
    if (!presenter) return fail(reviewSteps.step, 'editor-error', 'Briefing cards could not load.');
    return presenter.label();
  }

  const sharing=mountOutingShare({
    $,click,show,el,Outing,standard,changed,reviewSteps,activeHeading,modal,
    getSession:()=>session,
    siteName:'Santa Rosa Blue Hole',siteId:Spring.siteCode,
    query:'?edition='+document.documentElement.dataset.edition,
    siteNote(parent){
      el('p', 'Check for Santa Rosa Blue Hole in MySSI before you save. If your app does not recognize the code, search by name.', parent, 'fine');
      const site = el('a', 'Check the site listing ↗', parent);
      site.href = Spring.siteListing;
      site.target = '_blank';
      site.rel = 'noopener noreferrer';
    },
  });
  const {showCodes,buddyScan,copyNotice,resetManual}=sharing;
  click('emergency-info', () => {
    const host = modal('Emergency Information');
    el('strong', 'Blue Hole · ' + Spring.address, host);
    el('p', 'In an emergency, call 911 first. After local emergency care is on the way, call DAN for diving assistance.', host);
    const contacts = el('div', '', host, 'emergency-calls');
    for (const [label, number] of [
      ['Call 911', '911'],
      ['DAN · +1 919-684-9111', '+19196849111'],
      ['Blue Hole Center · 575-472-3763', '+15754723763'],
    ]) el('a', label, contacts, number === '911' ? 'primary' : 'outline').href = 'tel:' + number;
    const info = el('a', 'DAN Emergency Hotline ↗', host);
    info.href = Spring.hotline;
    info.target = '_blank';
    info.rel = 'noopener noreferrer';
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
  click('standard-plan', () => useProposal(standard));
  const guide = DiveGuide.mount(Spring, $, el, () => 0, preferences.display, showCodes);

  function refreshUnits() {
    // A proposal with unfinished fields or explicit units owns its input scale.
    if (!editorUnitsChosen && $('proof').hidden && !reviewSteps.section && !Outing.issue(profile)) {
      system = $('display-units').value;
      drawPlan();
    }
    guide.refreshUnits();
    $('gas-tip').textContent = CoveSettings.metric()
      ? 'Practice only. Each swim starts with a full tank. The alert comes at about 34.5 bar. If you’re still underwater at about 13.8 bar, you’ll return to the map.'
      : 'Practice only. Each swim starts with a full tank. At 500 psi you’ll get an alert. If you’re still underwater at 200 psi, you’ll return to the map.';
    experience.refresh();
  }
  function activeBanner() {
    const owner = session.active;
    guide.display(owner?.edition, owner?.source);
    $('meet-pin').hidden = owner?.edition.status === 'Canceled';
    const received = owner?.source === 'Received' && owner.edition.status !== 'Canceled';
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
    }
    const receivedOnly = !!owner;
    const arrival = $('arrival');
    arrival.replaceChildren();
    show('arrival', receivedOnly);
    show('hello', !receivedOnly);
    if (receivedOnly) {
      const next = owner.edition;
      el('small', DiveGuide.when(next), arrival);
      if (next.host) el('div', 'From ' + next.host, arrival);
      if (next.message) el('p', next.message, arrival);
      el('div', 'Meet · ' + next.meet, arrival);
      el('div', 'Dive goal · ' + next.goal, arrival);
      if (next.leader) el('div', 'MySSI buddy · ' + Outing.buddyName(next), arrival);
      const more = el('details', '', arrival);
      el('summary', 'View proposal', more);
      el('div', Outing.details(next), more, 'fine');
      el('div', owner.source === 'Received' ? 'Confirm the sender and check for changes before you leave.' : 'Your last guest preview. Review any later edits before sharing.', arrival, 'fine');
    }
    $('visit').textContent = receivedOnly ? 'Read the plan' : 'Example plan';
    $('edition-label').textContent = owner?.source === 'Your preview' ? 'Guest preview' : receivedOnly ? 'Invitation' : 'Example dive';
  }

  function freshVisit(){
    // Retire pending work with its visitor. The browser's existing copy
    // may still finish, but its callbacks no longer own the next display.
    session=createOutingSession();
    experience.leave();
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
  function presentHome() {
    experience.cancelWaiting();
    closeSettings();
    options(false);
    if (!welcome.open) welcome.showModal();
    $('welcome-title').focus({preventScroll:true});
    welcome.scrollTop = 0;
  }
  function receive(raw,legacy) {
    show('link-error', false);
    $('link-error').textContent = '';
    if (raw || legacy) {
      try {
        if (legacy) throw Error();
        const next = Outing.decode(raw);
        session.activate(next, 'Received');
        preferences.display(next.system, false);
      } catch {
        session.clear();
        $('link-error').textContent = 'This link didn’t open as a Blue Hole invitation. You’re viewing the example dive. Check the site and ask your guide for the latest link.';
        show('link-error', true);
      }
    }
    activeBanner();
    presentHome();
  }
  const sceneUI = { $, el, all, click, show, icon, report, help, modal, top,
    ready: () => guide.refreshMap(),
    explore: () => { if (document.body.dataset.mode !== 'explore') mode('explore'); },
    readPlan: () => mode('dossier')
  };
  // The guide and visitor state should survive even a missing 3D controller.
  function guideOnly() {
    const idle = () => {};
    const story = () => {
      if (typeof readSpringStory==='function') readSpringStory(sceneUI);
    };
    return {
      leave:idle, refresh:idle, resetMeasure:idle, expand:idle, options:idle, drawer:idle,
      cancelWaiting:idle, story, overview:()=> mode('dossier'),
      start() {
        show('walk',typeof readSpringStory==='function');
        $('tour-label').textContent='Read the adventure';
        $('load-label').textContent='Open the plan';
        $('adventure-tab').disabled=typeof readSpringStory!=='function';
        click('adventure-tab',story);
        $('scene-status').textContent='3D is unavailable. Use the plan to read about the spring.';
        document.querySelector('header [data-tab=explore]').disabled=true;
        mode('dossier');
      },
    };
  }
  const experience = globalThis.SpringPlaces && typeof createSpringExperience==='function' ? createSpringExperience(sceneUI) : guideOnly();
  function expand(full) { experience.expand(full); }
  function options(active) { experience.options(active); }
  function drawer(open) { experience.drawer(open); }

  // All three entry points work without a network request to another site.
  // The plan and guide remain usable while the optional WebGL scene is loading.
  click('home', () => {
    if (session.pending) return report('Wait for the link to finish copying.');
    if (dirty) return CoveSettings.leaveDraft(modal('DiveSlate'),el,session.active?.source==='Received');
    presentHome();
  });
  click('visit', () => {
    welcome.close();
    mode('dossier');
    document.querySelector('header [data-tab=dossier]').focus();
  });
  click('walk', () => {
    welcome.close();
    experience.story();
  });
  $('destinations').onsubmit = event => {
    event.preventDefault();
    welcome.close();
    mode('explore');
    experience.overview();
  };
  $('enter').disabled = false;
  $('enter').className = 'outline wide';
  $('load-label').textContent = 'Explore on my own';
  $('loading').classList.add('complete');
  show('visit', true);
  show('walk', true);
  show('pending', false);
  drawPlan();
  document.body.classList.add('interactive','with-bubbles');
  const portrait = new Image();
  function greeting(available) {
    $('hello').querySelector('.plain-guide').hidden=available;
    $('hello').querySelector('.teller').hidden=!available;
  }
  portrait.onload = () => greeting(true);
  portrait.onerror = () => greeting(false);
  portrait.src = 'assets/bubbles.webp?v=Plan4a';
  if (welcome.open) welcome.close();
  presentHome();
  mode('explore');
  activeBanner();
  watchOutingVisits({getSession:()=>session,dirty:()=>dirty,reset:freshVisit,receive,
    query:'?edition='+document.documentElement.dataset.edition});
  preferences.welcome?.();
  deferTerrain(() => experience.start());
})();
