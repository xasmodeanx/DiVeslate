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
