// DS-REQ-021. Non-site callers (CLI and classroom) pass their own surface pressure.
// Site builds substitute a complete catalog record beside the common modules.
if (typeof module !== 'undefined') module.exports = Object.freeze({ stationBar: 0.85 });
