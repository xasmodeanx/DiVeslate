// DS-REQ-010–014. An additional inland guide starts with a tiny data adapter.
// Data provides the place and model. The same planner checks and links a proposal.
(() => {
  'use strict';
  const site = DiveSiteConfig,
    info = site.guide;
  if (
    info.id !== site.id ||
    Itinerary.destination !== info.destination ||
    Itinerary.terrainEdition !== info.edition ||
    Outing.destination !== info.destination
  )
    throw Error('Mismatched site guide.');
  const $ = (id) => document.getElementById(id);
  const { el, all, show, click, fill, closeSettings } = CoveSettings.controls($);
  const top = () => {
    document.querySelector('main').scrollTop = 0;
    document.querySelector('aside').scrollTop = 0;
  };
  const welcome = $('welcome');
  const standard = gridExample(site, Outing, Itinerary);
  let session = createOutingSession(),
    dirty = false,
    attached,
    system,
    profile,
    chosen = false;
  let refreshUnits,
    landmark = 0,
    map,
    guided = false;
  const read = () => ({ profile, system, attached });
  const getSession = () => session;
  function restoreExample() {
    attached = undefined;
    chosen = false;
    profile = structuredClone(standard.profile);
    system = standard.system;
  }
  restoreExample();
  function modal(title) {
    stopReplay();
    const dialog = $('modal');
    $('title').textContent = title;
    $('content').replaceChildren();
    $('qr-preview').replaceChildren();
    $('edition-text').textContent = '';
    $('modal-status').textContent = '';
    $('copyLink').onclick = null;
    $('copy-state').textContent = '';
    show('edition-view', false);
    sharing.resetManual();
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    return $('content');
  }
  function openHome() {
    closeSettings();
    if (!welcome.open) welcome.showModal();
    $('welcome-title').focus({ preventScroll: true });
    welcome.scrollTop = 0;
  }
  click('close', () => $('modal').close());
  click('home', () => {
    if (dirty || session.pending)
      return CoveSettings.leaveDraft(modal('DiveSlate'), el, session.active?.source === 'Received');
    openHome();
  });
  click('emergency-info', () => el('p', info.emergency, modal('Emergency information')));
  const preferences = CoveSettings.mount(
    $,
    () => {
      refreshUnits?.();
      if (map) focus(landmark);
    },
    (enabled) => {
      closeSettings();
      mode(enabled ? 'plan' : 'dossier');
      if (enabled) $('step-title').focus({ preventScroll: true });
      else document.querySelector('nav [data-tab=dossier]').focus();
    },
    () => dirty || session.pending,
  );
  const origin = (label) => {
    $('draft-origin').textContent = label;
  };
  const refreshGas = () => {
    if (reviewSteps.step === 2) reviewSteps.gasSummary();
  };
  const editor = bindOutingEditor({
    $,
    getSession,
    hasWork: () => dirty,
    refreshGas,
    onLimits: () => origin('Edited plan'),
    onChange(withdrawn) {
      dirty = true;
      reviewSteps.invalidate(withdrawn);
      if (withdrawn) {
        sharing.copyNotice();
        activeBanner();
      }
      reviewSteps.required();
    },
  });
  const { changed } = editor;
  const planner = ProPlanner.mount($, el, (team) => replay(team), Itinerary);
  const fields = mountProposalFields({
    $,
    el,
    show,
    Outing,
    standard,
    planner,
    changed,
    read,
    refreshGas,
    clearTiming: () => {
      attached = undefined;
    },
    selectUnits(next) {
      chosen = true;
      system = next;
      fields.refresh();
    },
  });
  const workshop = ProPlanner.workshop({
    $,
    el,
    planner,
    inputs: fields.inputs,
    itinerary: Itinerary,
    changed,
    read,
    accept(candidate, swim) {
      profile = candidate;
      attached = swim;
      $('goal').value = standard.goal;
      changed();
      $('modal').close();
      reviewSteps.move(2);
      origin('Timed swim in your plan');
      drawPlan();
      $('build-swim').focus();
    },
    correct(key, message) {
      $('modal').close();
      reviewSteps.fail(2, key, message);
    },
  });
  const reviewSteps = mountOutingSteps({
    ui: { $, all, show, click, top },
    editor,
    Outing,
    standard,
    preferences,
    workshop,
    read,
    validate: fields.validate,
    mode,
    activeBanner,
    showGuest: (preview) => display(preview, true),
    getSession,
    getScanner: () => sharing.buddyScan,
  });
  const sharing = mountOutingShare({
    $,
    click,
    show,
    el,
    Outing,
    standard,
    changed,
    reviewSteps,
    modal,
    getSession,
    activeHeading: ({ source, edition }) => source + ' · ' + GuestPlan.when(edition),
    siteId: info.siteCode,
    siteName: info.listing,
  });

  function goalCopy() {
    $('route-copy').textContent = info.objectives[Outing.goals.indexOf($('goal').value)];
  }
  function drawPlan() {
    goalCopy();
    fields.refresh();
  }
  fill('goal', Outing.goals.slice(1));
  $('goal').value = standard.goal;
  $('goal').onchange = () => {
    if ($('goal').value !== standard.goal) fields.detach();
    goalCopy();
    fields.validate();
  };
  function usePlan(plan) {
    if (
      !plan ||
      !confirm(
        'Replace the route, limits and timing? Check your cylinders and rates again before continuing.',
      )
    )
      return;
    if (!chosen) system = plan.system;
    profile = structuredClone(plan.profile);
    attached = plan.swim;
    workshop.clear();
    $('goal').value = plan.goal;
    show('draft-swim', false);
    origin(plan === standard ? 'Copied from the example dive' : 'Copied from ' + GuestPlan.when(plan));
    drawPlan();
    changed();
  }
  click('standard-plan', () => usePlan(standard));
  click('copyGroup', () => usePlan(session.active?.edition));
  click('restore-height', () => {
    profile.altitude = [...standard.profile.altitude];
    changed();
    drawPlan();
  });
  click('reset', () => {
    if (!confirm('Clear the proposed limits, cylinders and rates?')) return;
    editor.clearEditorError();
    planner.reset();
    workshop.clear();
    attached = undefined;
    profile = { altitude: [...standard.profile.altitude] };
    show('draft-swim', false);
    origin('Current plan');
    changed();
    drawPlan();
  });

  // Reuse the same land-based timer and team checks. This model does
  // not claim that the dive follows a particular horizontal path.
  let closeReplay = null;
  function stopReplay() {
    closeReplay?.();
    closeReplay = null;
  }
  $('modal').addEventListener('close', () => {
    if (!$('modal').open) stopReplay();
  });
  function replay(team = null) {
    const host = modal(team ? 'Team replay' : 'Edit a timed swim');
    closeReplay = runSiteReplay(
      {
        site: null,
        outing: Outing,
        itinerary: Itinerary,
        timingOnly: true,
        stationBar: site.stationBar,
        stationLabel: site.stationBar + ' · ' + site.name,
        key: 'local',
        wall: 'Practice wall',
        minutes: 20,
        destination: standard.goal,
        turnIndex: 3,
        transfer:
          'Apply the timing, depth limit and breathing gas. Check the route and available depth with your group.',
        describeCustom: true,
        description: 'The grid gives no swim track. Depths here come from your entries.',
      },
      host,
      el,
      system,
      team,
      undefined,
      workshop.draft(true),
    );
  }
  show('build-swim', true);
  click('build-swim', () => replay());

  function chapter(parent, step, caption, name, copy) {
    const item = el('article', '', parent, 'stop-card');
    item.dataset.step = String(step);
    el('small', caption, item);
    el('h2', name, item);
    if (copy) el('p', copy, item);
    return item;
  }
  function display(plan, proof = false) {
    const root = $('itinerary');
    root.replaceChildren();
    const e = plan || standard;
    const heading = el('div', '', root, 'work-card');
    el('small', plan ? GuestPlan.when(plan) : 'Example dive', heading);
    el('h1', site.name, heading);
    if (!plan) el('p', 'Check the location, access and plan with your group before leaving.', heading);
    const meet = chapter(root, 0, 'Meet the group', plan?.meet || info.meeting, plan?.message);
    if (plan?.host) el('p', 'From ' + plan.host, meet);
    el('p', info.entry, meet);
    for (const { pass, links } of site.localRules) {
      const external = (parent, link) => {
        const a = el('a', link.title, parent);
        a.href = link.href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      };
      if (pass) {
        const line = el('p', pass.before, meet);
        external(line, pass);
        line.append(pass.after);
      }
      for (const link of links) external(el('p', '', meet), link);
    }
    const route = chapter(
      root,
      1,
      'Route',
      Outing.goalLabel(e.goal),
      info.objectives[Outing.goals.indexOf(e.goal)],
    );
    el('p', info.conditions, route);
    const values = chapter(
      root,
      2,
      plan ? 'Proposed dive' : 'Example limits',
      site.landmark,
      info.safety,
    );
    el(
      'p',
      site.stationBar + ' bar absolute at the surface · fresh water · example pressure only.',
      values,
      'fine',
    );
    refreshUnits = GuestPlan.limits({
      $,
      el,
      values,
      edition: e,
      Outing,
      Itinerary,
      proof,
      title: 'Proposed timing',
      note: 'Minutes and seconds from descent. Confirm the route and available depth with your guide.',
      setUnits: preferences.display,
    });
    const end = chapter(
      root,
      3,
      'Logbook',
      'After the dive',
      'Check the site name when you log your dive.',
    );
    if (e.leader) el('p', 'Add ' + Outing.buddyName(e) + ' as a buddy in MySSI.', end);
    if (e.leader || info.siteCode)
      el('button', 'Open MySSI codes', end, 'outline').onclick = sharing.showCodes;
  }
  function activeBanner() {
    const owner = session.active,
      received = owner?.source === 'Received';
    const arrival = $('arrival');
    arrival.replaceChildren();
    show('arrival', !!owner);
    show('hello', !owner);
    show('received', !!owner);
    show('standard-plan', !received);
    show('copyGroup', received);
    $('edition-label').textContent = owner ? (received ? 'Invitation' : 'Guest preview') : 'Site guide';
    $('visit').textContent = owner ? 'Read the plan' : 'Example plan';
    $('received').textContent = owner ? owner.source + ' · ' + GuestPlan.when(owner.edition) : '';
    if (owner) {
      el('strong', GuestPlan.when(owner.edition), arrival);
      el('p', owner.edition.meet, arrival);
      el('p', Outing.goalLabel(owner.edition.goal), arrival);
      el('p', 'Confirm the sender and check for changes before leaving.', arrival, 'fine');
    }
    show('link-error', false);
    $('link-error').textContent = '';
    display(owner?.edition);
  }

  function focus(i) {
    if (!Number.isInteger(i) || i < 0 || i >= info.stops.length) return;
    landmark = i;
    const point = info.stops[i];
    const [r, c] = point.cell;
    const depth = info.depthsM[r][c];
    $('model-heading').textContent = point.name;
    $('tour-progress').textContent =
      (guided ? 'Guided tour' : 'Explore') + ' · ' + (i + 1) + ' of ' + info.stops.length;
    $('stop-copy').textContent =
      point.description + ' · ' + CoveSettings.length(depth / 0.3048, 1) + ' in the model';
    $('previous-stop').disabled = i === 0;
    $('next-stop').textContent = i === info.stops.length - 1 ? 'Read the plan' : 'Next';
    show('tour-nav', guided);
    all('#stops button').forEach((node, j) => node.setAttribute('aria-pressed', String(j === i)));
    map?.focus(i);
  }
  function explore(tour) {
    guided = tour;
    if (welcome.open) welcome.close();
    mode('explore');
    if (!map) map = buildFieldMap($('model'), site, focus);
    focus(guided ? 0 : landmark);
    $('model-heading').focus({ preventScroll: true });
  }
  info.stops.forEach((point, i) => {
    el('button', point.name, $('stops'), 'outline').onclick = () => focus(i);
  });
  $('stop-copy').setAttribute('aria-live', 'polite');
  $('model-note').textContent =
    info.evidence +
    ' Each square spans ' +
    info.spacingM +
    ' m. Unmeasured areas are left open. Use current information on site. This view is for learning only.';
  $('grid-source').textContent = info.source + ' · ' + info.date;
  click('previous-stop', () => focus(landmark - 1));
  click('next-stop', () => (landmark === info.stops.length - 1 ? mode('dossier') : focus(landmark + 1)));
  for (const key of ['walk', 'adventure-tab']) click(key, () => explore(true));
  for (const key of ['enter', 'open-world']) click(key, () => explore(false));
  click('visit', () => {
    welcome.close();
    mode('dossier');
  });
  for (const tab of all('[data-tab="dossier"],[data-tab="plan"]'))
    tab.onclick = () => mode(preferences.pro ? 'plan' : 'dossier');

  function mode(tab, proof = false) {
    sharing.buddyScan?.cancel();
    reviewSteps.restoreGuest();
    if (tab !== 'explore') {
      map?.dispose();
      map = null;
    }
    document.body.dataset.mode = tab;
    show('proof', proof);
    show('pro-actions', tab === 'plan' || proof);
    for (const id of ['dossier', 'explore', 'plan']) show(id, id === tab);
    if (tab === 'plan') reviewSteps.renderStep();
    if (tab === 'dossier') display(session.active?.edition, proof);
    for (const button of all('header nav button')) {
      const active = tab === 'explore' ? (guided ? 'adventure-tab' : 'open-world') : null;
      button.setAttribute(
        'aria-pressed',
        String(active ? button.id === active : button.dataset.tab === 'dossier'),
      );
    }
    top();
  }
  function reset() {
    session = createOutingSession();
    resetOutingVisit({
      ui: { $, all, show },
      stopReplay,
      buddyScan: sharing.buddyScan,
      sharing,
      reviewSteps,
      preferences,
      editor,
      workshop,
      standard,
      planner,
      restoreExample,
      origin,
      drawPlan,
      mode,
    });
    landmark = 0;
    dirty = false;
  }
  function receive(raw, legacy) {
    let invalid = false;
    if (raw || legacy)
      try {
        if (legacy) throw Error();
        const plan = Outing.decode(raw);
        if (
          !plan.meet?.trim() ||
          !plan.time ||
          plan.goal === Outing.goals[0] ||
          PlanLimits.proposal(plan.profile, plan.swim).message
        )
          throw Error();
        session.activate(plan, 'Received');
        preferences.display(plan.system, false);
      } catch {
        session.clear();
        invalid = true;
      }
    activeBanner();
    if (invalid) {
      $('link-error').textContent =
        'This link didn’t open for ' +
        site.name +
        '. You’re viewing the example dive. Ask your guide for a new link.';
      show('link-error', true);
    }
    openHome();
  }
  if (welcome.open) welcome.close();
  openHome();
  origin('Starting with the example dive');
  drawPlan();
  mode('dossier');
  activeBanner();
  watchOutingVisits({ getSession, dirty: () => dirty, reset, receive });
  document.body.classList.add('interactive', 'ready');
  show('pending', false);
  for (const key of ['walk', 'enter', 'visit']) show(key, true);
  preferences.welcome();
})();
