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
    el('strong', 'Santa Rosa, New Mexico', host);
    paragraph('Blue Hole is a spring-fed cenote. On a clear day, looking down through the water can feel like flying. That’s the dive Bubbles and Wink want to show you.');
    const warning = el('div', '', host, 'about-warning');
    el('strong', 'Planning & simulation', warning);
    warning.append(' This is a teaching model. Use your training, guide, instruments and conditions on site for real decisions. The cave is closed to entry.');
    el('h3', 'From the rim to the floor', host);
    paragraph('We used two June 2026 dives filmed in 360°, a depth log and older ground elevations to build one model in metres. A horizontal metre and a vertical metre have the same scale. Placement and depth can still be off by several metres.');
    paragraph('In Explore, open Layers and hide estimated surfaces to see where the rock was reconstructed. The opening, training frames and floats are estimates. The central cut removes half the model and leaves the other half in place.');
    paragraph('The model illustrates a clear visit. It cannot show current conditions, a surveyed passage or a safe route.');
    el('h3', 'Your outing', host);
    if (document.documentElement.dataset.portable==='true') {
      paragraph('This copy works offline. Directions and reference links open external sites. You can practice an invitation here and share links from the website.');
    } else paragraph('Choose Pro Mode to create an invitation. Anyone with a link can read its contents and forward it. Confirm the sender and the latest meeting details. Only add a buddy’s information with permission.');
    paragraph('The exercise uses a fixed surface pressure of 0.85 bar absolute and a rounded elevation of 4,600 ft. Neither is a current reading. Calculations cannot clear a dive. Review your gas, exposure, altitude and travel with a qualified professional.');
    paragraph(['City permits', Spring.permits], ' · ', ['Diving at altitude', Spring.altitude], ' · ', ['Site geology', Spring.geology]);
    el('h3', 'About the guide', host);
    paragraph('A sister guide to ', ['Juniper Breaks', '../juniper/'], ', with Bubbles and Wink. Original characters, illustrations and synthesized sound are included with the site.');
    paragraph(['Project and terrain notes', 'https://github.com/xasmodeanx/diveplanner-blueholenm/tree/main'], ' · ', ['GNU GPL v3', 'https://github.com/xasmodeanx/diveplanner-blueholenm/blob/feature/blue-hole-explore/LICENSE']);
    paragraph('Three.js and OrbitControls draw the spring. Lucide supplies icons. QR Code Generator creates logbook codes and jsQR reads a photo on your device.');
    const licenses=document.getElementById('bundled-licenses');
    if(licenses) {
      const details=el('details','',host);
      el('summary','Software licenses',details);
      el('pre',licenses.textContent,details).style.whiteSpace='pre-wrap';
    }
  }
