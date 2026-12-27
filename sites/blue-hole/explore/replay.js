// DS-REQ-010/022. A practice sequence has no observed horizontal track in the spring.
const showDiveReplay=typeof runSiteReplay!=='function'||typeof Spring==='undefined'?undefined:(...args)=>{
 const itinerary=Spring.itinerary;
 function compile(minutes,oxygen,station,divers){
  const values=[...itinerary.sample];
  const extra=Math.round((minutes-20)*10);
  values[1]+=Math.floor(extra/2);values[3]+=Math.ceil(extra/2);
  return itinerary.compile(values,oxygen,station,divers,Spring.exercise,DiveProfile);
 }
 return runSiteReplay({
   site:Spring.exercise,outing:Spring.invitation,itinerary,compile,available:!!itinerary,
   fits:n=>n>=20&&n<=45&&Number.isInteger(n*10),
   stationBar:DiveSiteConfig.stationBar,stationLabel:DiveSiteConfig.stationBar+' · Blue Hole',
   event:'spring-relief',map:replayLandmarks,key:'spring',minutes:20,name:'Training frames',wall:'Wall',
   limitCopy:'No-stop limit exceeded. First detected at ',turnIndex:itinerary?.turnIndex,
   note:'Descent to surface · 3 min to observe the frames and a 3 min stop included.',
   timeNeeded:'Plan time needs 20–45 min in tenths of a minute.',
   destination:'Training frames',
   transfer:'Use this time, depth, mix and objective in your practice plan. The pressure entries stay the same. Check against the exercise at 0.85 bar.',
   describeCustom:true,description:'The dot follows the depth and time of the exercise. The map cannot establish a route, actual depth or clearance. Review your dive with your guide.',
 },...args);
};
// The site map is a landmark reference. Never plot time and selected
// depths at geographic positions. A late change to the relief can only
// redraw this canvas. It has no access to the selected time.
function replayLandmarks(el, board) {
  const frame = el('div', '', board, 'replay-map');
  const canvas = el('canvas', '', frame);
  canvas.width = 760;
  canvas.height = 454;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Estimated positions of the stairs, rock and floats at Blue Hole.');
  el('p', 'Landmarks only. Choose a route on site with your guide.', frame, 'fine');
  function set(track) {
    frame.hidden = !track || !globalThis.SpringAtlas || !SpringAtlas.draw(canvas);
  }
  return {set};
}
