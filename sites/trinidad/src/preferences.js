// Site facts and source attribution for DS-REQ-010. Shared preferences render this page.
function siteAbout(host, el, metric, length) {
    function paragraph(...pieces) {
      const row = el('p', '', host, 'about-copy');
      for (const part of pieces) {
        if (typeof part === 'string') row.append(part);
        else Object.assign(el('a', part[0], row), {
          href: part[1], target: '_blank', rel: 'noopener noreferrer',
        });
      }
    }
    el('strong', 'DiveSlate · Inland dive guides', host);
    paragraph('Adapted from the public planners by xasmodeanx. Illustrations support orientation. Confirm actual conditions and the plan with your guide.');
    const warning = el('div', '', host, 'about-warning');
    el('strong', '⚠️ Educational & Simulation Disclaimer:', warning);
    warning.append(' This dive plan is for educational purposes and illustrates a typical profile that the Dive Leader will determine on site. Measurements are notional for simulation—divers must rely on their own dive computers, gauges, and compasses for actual dive planning and real-time data.');
    el('h3', 'South Shore · Trinidad Lake', host);
    paragraph('Zoom out to see the whole lake. In the Shore guide, choose Lake level to compare past shorelines. The photographs and water levels are historical.');
    paragraph('The group pin is fixed. The shoreline moves. We used the supplied pin, ',
      ['USGS aerial imagery', 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer'],
      ' and ', ['USGS land elevations', 'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer'],
      ' to illustrate this stretch of South Shore. We estimated the underwater slope from three photographed shorelines, fishing chart contours and the old river course. No dive survey confirms these depths. The rock shelves, sunken tree and swim are part of the story.');
    paragraph('Reset level shows the 2017 ', ['Army Corps recreation pool', 'https://water.usace.army.mil/cda/documents/wc/2408/Trinidad_WCM_2017.pdf#page=15'],
      ' at ', length(Site.level.reference), '. Dec 25 shows a provisional ', ['lake reading', 'https://water.sec.usace.army.mil/overview/spa/locations/trinidad'],
      ' of ', length(Site.level.comparison), ' from 2026. Both use NGVD 29. Explore changes only your view. Plan uses the recreation pool.');
    paragraph('The main contour lines are ', metric() ? '3.05 m' : '10 ft', ' apart vertically. Near the dive site, faint lines mark the halfway depths. Hide Illustrated shelves to see the slope underneath. Measure shows estimated depths at the points you select.');
    paragraph('Seasonal temperatures and visibility are examples. Check conditions, park hours, diving access and closures with ',
      ['Trinidad Lake State Park', Trinidad.park], ' before you travel.');
    el('h3', 'Dive physics', host);
    paragraph('The calculator combines local air pressure with the weight of freshwater above the diver. It follows the depth and time of each leg, then uses breathing rate and cylinder capacity to estimate how much gas remains.');
    paragraph('Bühlmann ZH-L16C tracks nitrogen in 16 tissue compartments. To estimate the no-decompression limit (NDL), the calculator tests how much longer a diver could stay at depth and still ascend directly.');
    paragraph('Pro checks a single dive starting at air equilibrium, with an estimated ' + Site.stationBar + ' bar absolute surface pressure, an 85% high gradient factor and a direct ascent at ', metric() ? '10 m/min.' : 'about 33 ft/min.');
    paragraph('The exercise uses simplified assumptions and has no operational clearance. Always follow your training and dive computer.');
    el('h3', 'Software and license', host);
    paragraph('Planner version · ' + document.getElementById('edition-label').title);
    paragraph('The ', ['Trinidad Lake source code', 'https://github.com/xasmodeanx/diveplanner-trinidadco'], ' is available under the ', ['GNU General Public License v3', 'https://github.com/xasmodeanx/diveplanner-trinidadco/blob/main/LICENSE'], '.');
    paragraph('Three.js and OrbitControls draw the lake and move the camera. Lucide supplies icons. QR Code Generator creates the MySSI codes and jsQR reads photos on your device.');
  }
