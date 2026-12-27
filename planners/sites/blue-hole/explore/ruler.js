// BH-014. Pick faces on the visible half of the single site mesh. A cut face,
// guide shell or old ground fill must never provide an endpoint.
function createSpringRuler(world, ui) {
  'use strict';
  const { $,show,el,modal } = ui;
  const {canvas,T,model,rock} = world;
  const shots=[], tape=$('tape'), gauge=$('gauge'), pointer=$('measure-cursor');
  let active=false, first, start, serial=0, message='', x=.5,y=.5, cycle=.75;
  const metric = () => CoveSettings.metric();
  const length = m => '≈'+(m/(metric()?1:.3048)).toFixed(1)+(metric()?' m':' ft');
  const moreRock='For underwater rock, turn off Estimated fill in View options, then reopen Measure.';
  function point(p) {
    return (p.y<0 ? 'Below water ' : 'Above water ')+length(Math.abs(p.y));
  }
  function bearing(a,b) {
    const dx=b.x-a.x,dz=b.z-a.z, [nx,nz]=SpringAtlas.north;
    if (Math.hypot(dx,dz)<.04) return 'Vertical';
    return 'Approx. bearing '+Math.round((360+Math.atan2(dz*nx-dx*nz,dx*nx+dz*nz)*180/Math.PI)%360)%360+'°';
  }
  function stroke(tag,attrs) {
    const element=document.createElementNS(tape.namespaceURI,tag);
    for (const [k,v] of Object.entries(attrs)) element.setAttribute(k,v);
    tape.append(element);
  }
  // Retain the projected endpoints for the optional scale. Moving the
  // keyboard cursor should never require drawing the rock again.
  const endpoints=[];
  function covers(mark,width,height) {
    if(!active)return false;
    const over=(u,v,r)=>u+r>=mark.x && u-r<=mark.x+mark.w && v+r>=mark.y && v-r<=mark.y+mark.h;
    return ((!pointer.hidden || start?.[3]) && over(x*width,y*height,14)) ||
      endpoints.some(p=>over(p.x,p.y,9));
  }
  function draw(layoutFollows=false) {
    tape.replaceChildren();
    endpoints.length=0;
    if (!active) {
      if(!layoutFollows)world.updateDepthMarks?.();
      return;
    }
    pointer.style.left=(x*100)+'%'; pointer.style.top=(y*100)+'%';
    function dot(p) {
      if (!p.visible)return;
      endpoints.push(p);
      stroke('circle',{cx:p.x,cy:p.y,r:5});
    }
    for (const a of shots) {
      const p=world.project(a.from), q=world.project(a.to);
      if (p.visible && q.visible)
        stroke('line',{x1:p.x,y1:p.y,x2:q.x,y2:q.y,'stroke-dasharray':a===shots.at(-1)?'none':'6 6'});
      dot(p); dot(q);
    }
    if(first) dot(world.project(first));
    const leg=shots.at(-1);
    const result=message || (first ? point(first)+' · Pick the other end' :
      leg ? 'Leg '+leg.num+' · '+length(leg.from.distanceTo(leg.to))+' · '+bearing(leg.from,leg.to) :
      world.hull.visible && !world.joins ? moreRock :
      world.hull.visible ? 'Pick unstriped gold rock · Estimates only' : 'Pick gold rock · Estimates only');
    if(gauge.textContent!==result) gauge.textContent=result;
    show('spans',!!shots.length);
    show('restart-measure',!!shots.length||!!first);
    if(!layoutFollows)world.updateDepthMarks?.();
  }
  function mark() {
    const {width,height} = canvas.getBoundingClientRect();
    const hit = world.pick(x*width,y*height);
    if (!hit || hit.object!==rock || hit.faceIndex>=model.terrainFaces) {
      // Switching fill ends Measure. Keep a visitor who has a point or
      // a leg on the current layer, even during a delayed detail load.
      message=!world.hull.visible ? 'Pick gold rock. Gaps and gear are excluded.' :
        world.joins ? 'Zoom in and pick unstriped gold rock.' :
        first || shots.length ? 'Zoom in and pick solid terrain above water.' : moreRock;
    } else {
      message='';
      if (!first) first=hit.point.clone();
      else if (first.distanceTo(hit.point)<.01) message='Choose a different point.';
      else {
        shots.push({from:first,to:hit.point.clone(),num:++serial});
        if(shots.length>24) shots.shift();
        first=null;
      }
    }
    draw();
  }
  function key(e) {
    if (!active || e.defaultPrevented || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return false;
    const step = DiveCamera.rulerStep(e);
    if (e.shiftKey && !step) return false;
    if (!step && e.key!=='Enter' && e.key!==' ') return false;
    start=null;
    show('measure-cursor',true);
    if (e.key==='Enter'||e.key===' ') mark();
    else if(step) {
      const {clamp}=T.MathUtils;
      x=clamp(x+step.x/canvas.clientWidth,.01,.99);
      y=clamp(y+step.y/canvas.clientHeight,.01,.99);
      draw();
    } else return false;
    e.preventDefault();
    return true;
  }
  function clear() {
    first=start=null; serial=0; message=''; shots.length=0;
    tape.replaceChildren();
    draw();
  }
  function toggle(state,keyboard=false) {
    active=state;
    $('stage').classList.toggle('measuring',active);
    $('measure').setAttribute('aria-pressed',String(active));
    $('measure').textContent=active?'Done':'Measure';
    // A fixed reticle on a touch screen can look like a selected point.
    show('measure-cursor',active && keyboard);
    gauge.setAttribute('aria-live',active?'polite':'off');
    if (!active) { clear(); show('spans',false);show('restart-measure',false); }
    world.layers();
    if (active) canvas.focus({preventScroll:true});
  }
  function reset(){ if(active) toggle(false); }
  function cancelPick() {
    const held=start?.[3];
    start=null;
    if(held)world.updateDepthMarks?.();
  }
  // A drag, a pinch or a canceled gesture is never a mark.
  canvas.addEventListener('pointerdown',e=>{
    if(!active)return;
    const held=!pointer.hidden || !!start?.[3];
    show('measure-cursor',false);
    start=e.isPrimary && e.button===0 ? [e.pointerId,e.clientX,e.clientY,held] : null;
    if(!start && held)world.updateDepthMarks?.();
  },true);
  canvas.addEventListener('pointercancel',cancelPick,true);
  canvas.addEventListener('pointermove',e=>{
    if (start && Math.hypot(start[1]-e.clientX,start[2]-e.clientY)>7) cancelPick();
  },true);
  canvas.addEventListener('pointerup',e=>{
    const p=start;
    if(!active||p?.[0]!==e.pointerId||Math.hypot(p[1]-e.clientX,p[2]-e.clientY)>7) return cancelPick();
    start=null;
    const rect=canvas.getBoundingClientRect();
    x=(e.clientX-rect.left)/rect.width; y=(e.clientY-rect.top)/rect.height; mark();
  },true);
  $('measure').onclick=e=>toggle(!active,e.detail===0);
  $('restart-measure').onclick=()=>{clear();canvas.focus({preventScroll:true});};
  $('spans').onclick=()=>{
    const box=modal('Measured legs');
    el('p','Straight spans between model points include slope. For each leg, kick estimates round up to whole cycles. Bearings run from the first point to the second and use estimated north. Neither a span through rock nor a gap indicates a route. Measure keeps the last 24 spans. Done, Start over and changes to Cutaway, Water or Estimated fill clear them.',box,'fine');
    const unit=metric()?1:.3048;
    const field=el('label','Distance per kick cycle ('+(metric()?'m':'ft')+')',box);
    const input=el('input','',field);
    input.inputMode='decimal';input.value=String(+(cycle/unit).toFixed(3));
    const legs=el('div','',box);
    legs.id='leg-details';
    function list() {
      legs.replaceChildren();
      const valid=Number.isFinite(cycle)&&cycle>0&&cycle<20;
      if(!valid) el('p','Enter a positive distance less than '+(metric()?'20 m':'65.6 ft')+'.',legs);
      for(const item of shots){
        const card=el('div','',legs,'paper'), d=item.from.distanceTo(item.to);
        el('strong','Leg '+item.num+' · '+length(d),card);
        el('p',point(item.from)+' → '+point(item.to),card);
        el('p',bearing(item.from,item.to)+(valid?' · ≈'+Math.ceil(d/cycle)+' kick cycles':''),card);
        el('button','Remove leg '+item.num,card,'text').onclick=()=>{
          shots.splice(shots.indexOf(item),1);
          if (!shots.length) $('modal').close(); else list();
          draw();
        };
      }
    }
    input.oninput=()=>{cycle=/^(?:\d+\.?\d*|\.\d+)$/.test(input.value)?Number(input.value)*unit:0;list();};
    list();
  };
  function fresh() {
    reset(); clear();
    x=y=.5; cycle=.75;
    pointer.style.left=pointer.style.top='50%';
  }
  return {draw,clear,reset,fresh,key,cancelPick,covers,get active(){return active;}};
}
createSpringRuler.mapControls = 1;
