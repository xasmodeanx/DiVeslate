// DS-REQ-006/011/021/022. One chart adapter for every planner. No storage, access to URLs or terrain.
const SitePlots = (() => {
  'use strict';
  const number = (x, n = 2) => String(Number(x.toFixed(n)));
  const depth = (m, unit) => (unit === 'ft' ? m / 0.3048 : m);
  const bar = (m) => GasExample.gradient(1000) * m;
  /** A proposal with separate limits is an area. Only an attached timed swim describes a trajectory. */
  function limits(chart, profile, stages) {
    const minutes = Number(profile.duration[0]),
      d = Number(profile.depth[0]) * (profile.depth[1] === 'ft' ? 0.3048 : 1);
    const point = (t, m) => [t, depth(m, chart.unit), bar(m)];
    const points = stages
      ? stages.map((row) => point(row.min, row.m))
      : [point(0, 0), point(minutes, 0), point(minutes, d), point(0, d)];
    return {
      title: stages ? 'Proposed timed swim' : 'Separate limits',
      axes: [
        { label: 'Time', min: 0, max: chart.right, format: (v) => number(v, 3) + ' min' },
        {
          label: 'Depth',
          min: 0,
          max: chart.bottom,
          reverse: true,
          format: (v) => number(v) + ' ' + chart.unit,
        },
        {
          label: 'Water pressure',
          min: 0,
          max: bar(chart.bottom * (chart.unit === 'ft' ? 0.3048 : 1)),
          format: (v) => number(v, 3) + ' bar',
        },
      ],
      lines: [{ points, color: stages ? '#66efdb' : '#ffcb82', face: !stages, dashed: !stages }],
      cursor: stages ? 0 : 2,
    };
  }
  /** The guide owns this view for the life of its document. Clear a prior plot on missing inputs. */
  function proposal(host) {
    let chart;
    return (scale, profile, stages) => {
      if (!scale) {
        chart?.dispose();
        chart = null;
        host.replaceChildren();
        host.hidden = true;
        return;
      }
      host.hidden = false;
      try {
        const data = limits(scale, profile, stages);
        data.onPick = (i) => chart.select(i);
        if (chart) chart.update(data);
        else chart = DivePlot.create(host, data);
      } catch {
        chart?.dispose();
        chart = null;
        host.replaceChildren('The 3D view is unavailable. Review your depth and time above.');
      }
    };
  }
  /** Retain every exact segment boundary and sample the continuous example at up to 360 intervals. */
  function replaySeries(profile, index, metric, time) {
    const unit = metric ? 'm' : 'ft';
    const factor = metric ? 1 : 1 / DiveProfile.cubicFoot;
    const point = (row) => [row.min, depth(row.metres, unit), row.divers[index].usedL * factor];
    const stamps = new Set(profile.points.map((p) => p.min));
    const n = Math.min(360, Math.ceil(profile.end * 12));
    for (let i = 0; i < n; i++) stamps.add((profile.end * i) / n);
    const points = Array.from(stamps)
      .sort((a, b) => a - b)
      .map((t) => point(profile.at(t)));
    return {
      point,
      data: {
        title: 'Timed swim',
        axes: [
          { label: 'Elapsed', min: 0, format: time },
          { label: 'Depth', min: 0, reverse: true, format: (v) => number(v) + ' ' + unit },
          { label: 'Gas demand', min: 0, format: (v) => number(v) + ' ' + (metric ? 'L' : 'ft³') },
        ],
        lines: [{ points, fill: 0 }],
      },
    };
  }
  /** Use demand, including any unmet demand. The existing gauges separately show shortages. */
  function replay(host, members, el, metric, time, jump) {
    const label = el('label', 'Show gas demand for', host, 'plot-lane');
    const who = el('select', '', label);
    members.forEach((m, i) => who.add(new Option(m.title, i)));
    label.hidden = members.length < 2;
    const frame = el('div', '', host);
    el(
      'p',
      'Gas demand is the volume needed at 1 atm, including any shortfall. Check each cylinder below.',
      host,
      'fine',
    );
    let profile, series, chart, last;
    function change() {
      if (!profile) return;
      try {
        series = replaySeries(profile, +who.value, metric(), time);
        series.data.onPick = (index) => jump(series.data.lines[0].points[index][0]);
        if (chart) chart.update(series.data);
        else chart = DivePlot.create(frame, series.data);
        if (last) chart.mark(series.point(last));
      } catch {
        chart?.dispose();
        chart = null;
        frame.replaceChildren('The 3D view is unavailable. Follow the elapsed time, depth and gauges.');
      }
    }
    who.onchange = change;
    return {
      reset(model) {
        profile = model;
        last = null;
        change();
      },
      mark(row) {
        last = row;
        chart?.mark(series.point(row));
      },
      dispose() {
        chart?.dispose();
        chart = null;
        who.onchange = null;
        profile = series = last = null;
      },
    };
  }
  return Object.freeze({ proposal, replay, limits, replaySeries });
})();
if (typeof module !== 'undefined') module.exports = SitePlots;
