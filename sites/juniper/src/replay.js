// DS-REQ-010/022. Juniper's illustrated route and atlas share their local coordinates.
const showDiveReplay = typeof lakeReplay !== 'function'?undefined:(...args)=>lakeReplay({
 name:'Cove',wall:'Wall',destination:'Truck & trailer',
 note:'Descent to surface · 5 min around the truck and a 3 min stop included.',
 transfer:'Use this swim, time, depth limit and mix in your plan. Your pressure entries stay the same.',
 description:'The swim follows the cove at the reference lake level. Five minutes take you around the truck. Changing total time changes the pace along the wall. Entry, the circuit, the stop and final ascent keep their timing.',
 mapProjection:{viewBox:'-190 -25 240 106.666667',point:p=>[p.x,p.z],north:()=>globalThis.JuniperGeography?.north,
 labels:[[-145,-7,'The V'],[-46,15,'East wall'],[Site.wreck.x,Site.wreck.z+3,'Truck']]}
},...args);
