// BH-012–014. Landmarks, layers and scene recovery live outside the invitation and editor.
function createSpringExperience(ui) {
  'use strict';
  const { $, el, all, click, show, icon, report, help, top, ready, explore } = ui;
  const graphicsAlert = '3D is unavailable. Your plan and spring guide are still here. Retry from Explore.';
  const rows = [], pins = [], reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let world, tour, night = false, selected = -1, sceneRequest = 0, waiting = '';
  let opening = false;
  const storyAvailable=typeof readSpringStory==='function';
  const swimAvailable=typeof createSpringSwim==='function' &&
    typeof BuddyInstrument!=='undefined' && !!BuddyInstrument?.freeSwim &&
    typeof DiveProfile!=='undefined' && !!DiveProfile;
  // BH-008, BH-016. The app and the invitation run before the deferred
  // map scripts. A retry can fetch a failed part without erasing the visit.
  const modules=all('script[defer]').map(tag=>{
    let failed=false, initial=true;
    const listen=node=>new Promise(resolve=>{
      const unavailable=()=>{failed=true;resolve(false);};
      node.onload=()=>{
        // A previous renderer can return HTTP 200 across a release change.
        // Keep it retryable just like a lost response.
        if(tag.hasAttribute('data-map-renderer') && globalThis.SpringScene?.mapControls!==1) unavailable();
        else resolve(true);
      };
      node.onerror=unavailable;
    });
    let result=listen(tag);
    return ()=>{
      if(!initial && failed){
        failed=false;
        const retry=document.createElement('script');
        const url=new URL(tag.src);
        if(url.protocol!=='file:')url.searchParams.set('retry',String(sceneRequest));
        retry.src=url.href;
        result=listen(retry);
        document.head.append(retry);
      }
      initial=false;
      return result;
    };
  });
  async function graphics() {
    if(!modules.length)return;
    let timer;
    try {
      const results=await Promise.race([Promise.all(modules.map(load=>load())),
        new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Map scripts timed out')),30000);})]);
      if(!results.every(Boolean))throw Error('Map script unavailable');
    } finally {clearTimeout(timer);}
  }
  const sound = typeof createCoveSound === 'function' ? createCoveSound($,'blue-hole-sound-1') : null;
  const {spots,names}=SpringPlaces;
  const places=names.map(key=>spots[key]);
  const topics = [
    ['What is a cenote?','How an opening reaches the surface','BookOpen','Wink',
      'Water dissolved carbonate rock below Santa Rosa. As the ground above collapsed, the opening worked upward through sandstone. We can see the result from the rim. We can’t read the exact rock layers from this model.',Spring.geology],
    ['A clear day','Compare two underwater views','Eye','Bubbles',
      'Look from the surface down to the divers, then switch to Hazy water. The same scene can feel much smaller when the view closes in. Always check the water and activity on site.',Spring.visitor],
    ['Rebuilding Blue Hole','Two dives and a rescue exercise','Map','Wink',
      'We compared two 360° dives, rescue footage and depth records. We carried colors from the recordings around the walls. Stripes mark the shapes we estimated. Switch Estimated fill off in View options to see where the recordings leave gaps. Land comes from a 2016 survey. The site has changed since then.'],
    ['Before the dive','Check access and training areas','ClipboardList','Bubbles',
      'Ask the center about access, permits, classes and current conditions. Talk with your group about the water, the entry and the exit before you gear up.',Spring.permits]
  ];
  const catalog = places.concat(topics);
  const {entry:steps,ledge:point,east,red,white,line:descent,slab,lid,wall,floor,grate}=spots;
  const [geology,clarity,source] = topics;
  function guideFocus(node) { node.focus({preventScroll:true}); }
  function drawer(open) {
    document.body.classList.toggle('reading', open);
    $('book').setAttribute('aria-expanded', open);
    if (!open) return;
    cancelWaiting();
    options(false);
    document.querySelector('aside').scrollTop = 0;
  }
  click('book', () => {
    if (document.body.classList.contains('reading')) return $('fold').click();
    world?.resetMeasure?.();
    drawer(true);
    guideFocus($('guide-heading'));
  });
  $('measure').addEventListener('click', () => drawer(false));
  click('fold', () => {
    drawer(false);
    $('book').focus();
  });
  function expand(full) {
    document.body.classList.toggle('full', full);
    const btn = $('expand');
    icon(btn, full ? 'Minimize2' : 'Maximize2');
    btn.title = full ? 'Exit expanded view' : 'Expand view';
    btn.setAttribute('aria-label', btn.title);
    top();
  }
  click('expand', () => expand(!document.body.classList.contains('full')));
  // Both controls change the same live scene. Keep the spring visible while editing.
  function viewPage(map) {
    show('map-settings', map);
    show('water-settings', !map);
    $('water-tab').setAttribute('aria-pressed', !map);
    $('map-tab').setAttribute('aria-pressed', map);
    $('options').scrollTop = 0;
    world?.layers();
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
    world?.layers();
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
  click('map-help',()=>{ options(false); help(); });
  function lighting(value) {
    night = !!value;
    document.body.classList.toggle('moonlit', night);
    for (const art of all('.panorama, #fallback img')) {
      art.src = art.src.split('#')[0] + (night ? '#moon' : '');
    }
    world?.lighting(night);
    $('night').setAttribute('aria-pressed', night);
    icon($('night'), night ? 'Sun' : 'Moon');
  }
  click('night',()=>lighting(!night));
  for (const id of ['water','sun','fill','depth-lines','diver-pair','labels']) {
    $(id).onchange = () => {
      if (id==='sun') lighting(false);
      if (id==='water' || id==='fill') world?.resetMeasure();
      world?.layers();
    };
  }
  function cancelWaiting() {waiting='';}
  function overview() {
    cancelWaiting();
    explore();
    options(false);
    resetMeasure();
    back();
    drawer(false);
    world?.home();
    $('book').focus({preventScroll:true});
  }
  click('overview',overview);
  click('north',()=>world?.groundsKey?world.grounds():world?.above(true));
  click('cut',()=>world?.section(!world.cut));
  click('angle',()=>{ if ($('angle').dataset.side==='1') world?.above(); else world?.side(); });
  function guideEntry(button, symbol, name, description) {
    button.classList.add('guide-entry');
    button.replaceChildren();
    icon(el('span', '', button, 'medal'), symbol);
    const label = el('div', name, button);
    el('em', description, label);
    icon(el('span', '', button), 'ChevronRight');
  }
  function back() {
    $('explore').dataset.page = 'home';
    $('guide-heading').textContent = 'Spring guide';
    show('back',false); show('story',false); show('places',true);
    document.querySelector('.hero').hidden=false;
    selected=-1;
    pendingFrame=false;
    pins.forEach(pin=>pin.classList.remove('active'));
    world?.draw();
    top();
  }
  click('back',()=>{ const last=selected;back(); rows[last]?.focus(); });
  if($('grounds-guide')){
    guideEntry($('grounds-guide'),'Map','Explore the grounds','Street, shelters and cliff · Illustrated');
    const openGrounds=()=>{
      if(!world?.grounds)return;
      cancelWaiting();
      resetMeasure();
      back();
      drawer(false);
      options(false);
      world.grounds();
      world.canvas.focus({preventScroll:true});
    };
    for(const id of ['grounds-guide','grounds-map'])if($(id))$(id).onclick=openGrounds;
  }
  let pendingFrame=false;
  function frameChapter(index) {
    pendingFrame=false;
    if (world && index<places.length) {
      if (['entry','east','lip'].includes(names[index]) && !$('fill').checked) $('fill').click();
      SpringPlaces.visit(world,names[index]);
    } else world?.draw();
  }
  // Keep a chapter chosen before the model was ready. Return to Explore
  // before framing it if the visitor opened Plan in the meantime.
  function showPending() {
    if(!pendingFrame || !world || welcomeOpen() || document.body.dataset.mode!=='explore')return;
    // A model loaded behind Plan still needs its first visible dimensions.
    // Establish its overview before aiming at the requested landmark.
    world.resize();
    if(selected>=0 && !waiting)frameChapter(selected);
    pendingFrame=false;
  }
  function chapter(index) {
    cancelWaiting();
    selected=index;
    const item=catalog[index];
    const [name,sub,,speaker,line,href] = item;
    $('explore').dataset.page='stop';
    $('guide-heading').textContent=index<places.length?'Places':'Inside the spring';
    show('back',true); show('story',true); show('places',false);
    document.querySelector('.hero').hidden=true;
    $('step').textContent = sub;
    $('place').textContent = name;
    $('speaker').textContent = speaker;
    $('bubble-line').textContent = line;
    $('storytext').textContent = line;
    const has = !!globalThis.CoveCels?.portrait($('guide-face'),speaker==='Wink','pair');
    $('storytext').hidden=has;
    $('bubble-line').closest('p').hidden=!has;
    $('finds').replaceChildren();
    if (href) {
      const a=el('a',item===geology?'Read about the geology ↗':item===clarity?'Visitor information ↗':'City dive permits ↗',$('finds'));
      a.href=href; a.target='_blank';a.rel='noopener noreferrer';
    }
    show('directions',!index);
    $('previous').disabled=index===0;
    $('next').textContent=index===catalog.length-1?'Back to guide':'Next ›';
    pins.forEach((p,j)=>p.classList.toggle('active',j===index));
    frameChapter(index);
    bindAction(item,index);
    drawer(true); top();guideFocus($('guide-heading'));
  }
  function bindAction(item,index) {
    const action=$('reveal-layer');
    action.onclick=null;
    action.hidden=!world || ![steps,point,east,red,white,descent,slab,lid,wall,floor,grate,geology,clarity,source].includes(item);
    if (!action.hidden) {
      const id=item===geology?'section':[steps,east,grate,descent,slab,lid,wall].includes(item)?'show':item===clarity?'water':item===source?'fill':'cut';
      action.textContent=id==='section'?'Show the section':id==='show'?(item===steps?'Show the landing':item===grate?'Show grate':item===slab?'Show the bend':item===lid?'Show the lid':item===wall?'Show far wall':item===descent?'Show descent line':'Show east entry'):id==='water'?'Compare clarity':id==='fill'?'Toggle estimated fill':'Toggle cutaway';
      action.onclick=()=>{
        if(!world)return;
        if(id==='section'){world.section(true);world?.side();}
        else if(id==='water'){$('water').selectedIndex=1-$('water').selectedIndex;$('water').onchange();}
        else if(id==='show') {
          if([steps,east].includes(item) && !$('fill').checked) $('fill').click();
          SpringPlaces.visit(world,names[index]);
        } else $(id).click();
        drawer(false);
        world?.canvas.focus({preventScroll:true});
      };
    }
  }
  click('previous',()=>chapter(Math.max(0,selected-1)));
  click('next',()=>selected+1<catalog.length?chapter(selected+1):back());
  catalog.forEach(([name,sub,symbol],i)=>{
    const b=el('button','',i<places.length?$('stops'):$('subjects'));
    rows.push(b); guideEntry(b,symbol,name,sub); b.onclick=()=>chapter(i);
    if (i>=places.length) return;
    const pin=el('button','',$('pins')), mark=el('span','',pin);
    pin.dataset.place=names[i];
    mark.dataset.i=symbol; icon(mark,symbol);pin.append(names[i]==='ledge'?'V tip':name); pins.push(pin);
    pin.onclick=()=>chapter(i);
  });
  click('scout',()=>chapter(places.indexOf(red)));
  function update({project,heading,width,height,cut,plan,focus,reserved,viewing,groundsKey,depthMarks=[]}) {
    if (!world || !height || !width) return;
    $('north').title=groundsKey?'Show grounds north up':'Show approximate north up';
    $('needle').style.transform='rotate('+(-heading)+'deg)';
    const label=plan==='side'?'Above':cut?'View section':'Side view';
    $('angle').textContent=label;
    $('angle').setAttribute('aria-label',label==='View section'?'View section from rim to floor':label);
    $('angle').dataset.side=plan==='side'?'1':'0';
    const full=$('fill').checked;
    const flow=$('viewer').classList.contains('map-flow');
    const key=groundsKey?'Illustrated grounds':full?'Stripes mark estimates':'Gaps show missing data';
    const caption=key+' · Facing '+DiveCamera.direction(heading)+($('measure').hidden?' · Ruler unavailable':'');
    $('relief-key').textContent=caption;
    // The chart and its spoken cue use the controller’s current subject.
    // The chapter stays open for reading when the camera recenters.
    const current=names.indexOf(viewing);
    pins.forEach((pin,i)=>pin.classList.toggle('active',i===current));
    if (!$('stage').classList.contains('measuring')) {
      const name=groundsKey && plan==='grounds' && flow
        ? $('grounds-view')?.selectedOptions[0]?.textContent : '';
      $('gauge').textContent=name?name+' · '+caption:caption;
    }
    $('gauge').title='Visual use only. North and dimensions are approximate.';
    const moving=!groundsKey && (cut||plan==='side'||plan==='manual'||plan==='landmark');
    show('focus-tools',moving);
    // A short, wide view leaves the bend beside the notes at the top.
    // Reserve their actual footprint instead of excluding the whole row.
    const lineView=(viewing==='line' || viewing==='slab') && plan==='landmark' && !cut && width>=530;
    const area=world.canvas.getBoundingClientRect();
    const tools='#stage .controls > button,#map-actions,#ocean,#gauge,#scene-notes span,.map-flow #turn-center,#move-cue';
    for(const node of document.querySelectorAll(tools)){
      const r=node.getBoundingClientRect();
      if(!r.width || !r.height || getComputedStyle(node).visibility==='hidden')continue;
      reserved.push({x:r.left-area.left,y:r.top-area.top,w:r.width,h:r.height});
    }
    // Depth marks yield to controls, warnings and the chosen place.
    // Other pins fit around the full width of each mark.
    const clashes=(a,b)=>a.x<b.x+b.w+2 && a.x+a.w+2>b.x && a.y<b.y+b.h+2 && a.y+a.h+2>b.y;
    const marks=depthMarks.filter(mark=>{
      const covered=reserved.some(box=>clashes(mark,box));
      mark.covered=covered;
      return !covered;
    });
    const placed=SpringPlaces.arrange(world,pins,{width,height,project,cut,plan,reserved,depthMarks:marks},{
      enabled:!groundsKey && $('labels').checked,fill:full,metric:CoveSettings.metric(),
      top:flow?4:lineView?35:$('scene-notes').offsetTop+$('scene-notes').offsetHeight+4,
      bottom:flow?12:height<350?52:cut?148:115,active:current
    });
    for(const mark of marks)
      mark.covered=placed?.some(box=>clashes(mark,box));
    const cursor=$('focus-point'),p=project(focus);
    cursor.hidden=!moving || !p.visible || ([grate,wall,slab,lid,descent].includes(places[current]) && $('labels').checked);
    cursor.style.left=p.x+'px';cursor.style.top=p.y+'px';
  }
  function refresh() {
    if (world && !world.cinema) { world.layers(); showPending(); }
  }
  function leave() {
    tour?.finish();
    tour?.reset();
    waiting='';
    resetMeasure();
    back();
    drawer(false);options(false);
    for (const id of ['labels','fill','depth-lines','diver-pair']) $(id).checked=true;
    $('water').selectedIndex=$('sun').selectedIndex=0;
    world?.freshMeasure();
    lighting(false);
    world?.home();
  }
  function resetMeasure(){world?.resetMeasure();}
  function loading(active) {
    opening=active;
    $('retry-graphics').hidden=active||!!world;
    $('scene-status').textContent=active?'Opening the spring…':'3D is unavailable. Read the spring guide or the plan, or try the model again.';
    if (world) $('scene-status').textContent='The model is ready.';
    $('adventure-tab').disabled=!storyAvailable;
    show('dive',!!tour && swimAvailable);
    show('walk',storyAvailable);
    if (storyAvailable && !active && !tour) $('tour-label').textContent='Read the adventure';
    if(tour) $('tour-label').textContent='Adventure with Bubbles';
    $('enter').className=world||active?'outline wide':'primary wide';
    $('load-label').textContent=world||active?'Explore on my own':'Open the spring guide';
  }
  function failed() {
    ++sceneRequest;
    const reading=waiting==='adventure' && !welcomeOpen() && document.body.dataset.mode==='explore';
    const legs=$('leg-details');
    const needsFocus=($('modal').open && legs) || $('viewer').contains(document.activeElement);
    if (legs) {
      $('modal').close();
      $('content').replaceChildren();
      $('modal-status').textContent='';
    }
    tour?.dispose();
    resetMeasure();
    for(const id of ['measure','spans','restart-measure','reveal-layer']){
      $(id).hidden=true;
      $(id).onclick=null;
    }
    options(false);
    world?.release(); world=null; tour=null; waiting='';
    // A stopped renderer cannot replace the last measurement with a caption.
    $('gauge').textContent='';
    $('wall-status').hidden=true;
    $('map').replaceChildren();
    document.body.classList.remove('ready','unlocked','reading','full');
    loading(false);
    if (reading && storyAvailable) readSpringStory(ui);
    else if (!welcomeOpen()) {
      report(graphicsAlert);
      if (needsFocus && document.body.dataset.mode==='explore' && !document.querySelector('dialog[open]'))
        $('retry-graphics').focus();
    }
  }
  function welcomeOpen(){return $('welcome').open;}
  async function start() {
    const request=++sceneRequest;
    loading(true);
    try {
      await graphics();
      if(request!==sceneRequest)return;
      if (!globalThis.SpringAtlas || globalThis.SpringScene?.mapControls!==1) throw Error('Missing scene data');
      const candidate=await SpringScene.open($,update,failed,()=>names[selected],1);
      if(request!==sceneRequest || candidate.stopped){candidate.release();return;}
      world=candidate;
      const hasRuler=globalThis.createSpringRuler?.mapControls===1;
      show('measure',hasRuler);
      if(hasRuler) world.attachRuler(createSpringRuler(world,ui));
      if(selected>=0)bindAction(catalog[selected],selected);
      if(typeof createSpringStory==='function') tour=createSpringStory(world,ui,reduce,sound);
      document.body.classList.add('ready','unlocked');
      world.lighting(night);
      loading(false);
      pendingFrame=selected>=0 && !waiting;
      if (pendingFrame) showPending();
      else world.resize();
      // A newer message can arrive while the model is loading.
      const status = $('status').firstElementChild;
      if (status.textContent === graphicsAlert) {
        show('status', false);
        status.textContent = '';
      }
      ready();
      requestAnimationFrame(()=>world?.resize());
      if(waiting && !welcomeOpen() && document.body.dataset.mode==='explore') story(waiting==='swim');
    } catch (err) {
      if(request===sceneRequest) {failed();console.warn('Blue Hole scene unavailable',err);}
    }
  }
  function story(swim=false) {
    explore();
    drawer(false); options(false); resetMeasure();
    if (!world && opening) { waiting=swim?'swim':'adventure'; return; }
    waiting='';
    if (!tour || (swim && !swimAvailable)) {
      if (!swim && storyAvailable) readSpringStory(ui);
      return;
    }
    try { tour.start(swim); }
    catch {
      if (!swim && storyAvailable) readSpringStory(ui);
      else report('Free swim couldn’t start. The map and plan are still available.');
    }
  }
  click('retry-graphics',start);
  click('adventure-tab',()=>story());
  click('dive',()=>story(true));
  back();
  return {start,cancelWaiting,overview,leave,refresh,resetMeasure,lighting,drawer,options,expand,story};
}
