((site) => { if (typeof module !== 'undefined') module.exports = site; else if (typeof document === 'undefined' || !document.documentElement || document.documentElement.dataset.site === site.id) globalThis.DiveSiteConfig = site; })(Object.freeze({"id":"juniper","meetingHint":"Picnic Road pullout or the shop address","linkFormat":"juniper","timeZone":"America/Denver","access":["colorado"],"family":"lake","name":"Juniper Breaks","location":"Lake Pueblo, CO","kind":"Reservoir","intro":"Follow the east wall toward the truck and trailer.","landmark":"East wall","stationBar":0.85,"altitudeFt":4858,"cover":"juniper.webp","localRules":[{"pass":{"before":"If your vehicle has a ","title":"Keep Colorado Wild Pass","href":"https://cpw.state.co.us/keep-colorado-wild-pass","after":" linked to its plate, show your registration with the CPW logo or your digital pass. If you need a day pass, check the park\u2019s current prices and purchase options."},"links":[{"title":"Colorado diver flag rules","href":"https://www.law.cornell.edu/regulations/colorado/2-CCR-405-2-216"}]}]}));
globalThis.DiveAssetVersions = Object.freeze({"vendor/OrbitControls.js":"02bb4ade710f3e60","vendor/three.min.js":"9274bbcec8d96168","src/grid.js":"a3919bf6986673ed","src/basin.js":"a0aed45eda868cc5","src/terrain.js":"e8d63c03d866bd83","src/geography.js":"8479f6c52faf8e5a","src/shore.js":"1d603197b02c9435","src/conditions.js":"5811de2b66f132ce","src/lake.js":"a1f66281409beaaa","src/ledges.js":"a6cfc715e451ce89","src/wreck.js":"f5d572a712960e2a","src/habitat.js":"90d453e607954495","src/scenery.js":"4bf04c4ae1509bac","src/crew.js":"8cf10e220e0d128c","src/journey.js":"6745bca09ce8634d","src/compass.js":"9f75b1e321f32da1","src/lens.js":"8836b5c341911ecd","src/scene.js":"e8bdbcd79bac543e","src/field.js":"45757c06e157bf6f"});
// DS-REQ-001/014. Only an inventoried module of this site can be loaded on demand.
// Both import() and classic script requests resolve against the page, even in a subdirectory.
globalThis.DiveSiteFile = (request) => {
  const [name, query] = request.split('?');
  const keys = globalThis.DiveAssetVersions;
  if (
    !/^(?:src\/[a-z-]+|vendor\/(?:three\.min|OrbitControls))\.js$/.test(name) ||
    !Object.hasOwn(keys, name) ||
    !/^[a-f0-9]{16}$/.test(keys[name]) ||
    (query !== undefined && !/^(?:v=[A-Za-z0-9]+(?:&retry=\d+)?|retry=\d+)$/.test(query)) ||
    request.includes('?', name.length + 1)
  )
    throw Error('Unknown site module');
  return new URL(request + (query ? '&' : '?') + 'ds=' + keys[name], document.baseURI).href;
};
