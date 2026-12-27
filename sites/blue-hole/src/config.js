((site) => { if (typeof module !== 'undefined') module.exports = site; else if (typeof document === 'undefined' || !document.documentElement || document.documentElement.dataset.site === site.id) globalThis.DiveSiteConfig = site; })(Object.freeze({"id":"blue-hole","meetingHint":"Blue Hole Center or the shop address","linkFormat":"blue-hole","timeZone":"America/Denver","access":[],"name":"Blue Hole","location":"Santa Rosa, NM","kind":"Spring","intro":"Look down through the training frames into the limestone bowl. The cave is closed.","landmark":"Training frames","stationBar":0.85,"altitudeFt":4600,"cover":"blue-hole.webp","localRules":[]}));
globalThis.DiveAssetVersions = Object.freeze({"vendor/OrbitControls.js":"02bb4ade710f3e60","vendor/three.min.js":"9274bbcec8d96168"});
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
