// DS-REQ-010/022. Release the timing controls only with the matching terrain edition.
const showDiveReplay=typeof lakeReplay==='function'&&typeof Site!=='undefined'&&Site.terrainEdition===4?
 Object.assign((...args)=>lakeReplay({
 name:'South Shore',wall:'Shelf',destination:'Sunken tree',
 note:'Descent to surface · 5 min around the tree and a 3 min stop included.',
 transfer:'Apply this timing, depth limit and mix. Your pressure entries stay the same. The replay cannot verify the route or available depth.',
 description:'The example follows the illustrated route at the recreation pool. Travel time follows distance, including the swim back after the stop. Allow one minute at each end, five around the tree and three at the stop.',
 mapProjection:{viewBox:'0 0 240 106.666667',point:p=>Site.replay.point(p),
 labels:[[9,30,'South Shore'],[153,89,'Shale shelf'],[216,92,'Tree'],[214,13,'N →']]}
 },...args),{terrainEdition:4}):undefined;
