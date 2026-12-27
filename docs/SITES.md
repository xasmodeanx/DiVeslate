# Add a dive site

Start with the [maintainer journey](engineering/CONOPS.md#scenarios), the [site requirements](engineering/REQUIREMENTS.md) and the [catalog](../planners/catalog.json). A guest should recognize the place, know which outing the link describes and see what the guide can actually establish. Access, survey coverage, timing and current conditions can change independently.

## Choose a guide

The catalog connects each site to the same invitation reader, guest controls, planner, gas model and pressure selector. Juniper Breaks and Trinidad Lake have lake-specific models and tours. Blue Hole has a dedicated spring model and a separate cave boundary. Preserve their own evidence and landmarks.

A new freshwater site with a regular grid of depth measurements can use the **grid** family. It supplies a guided tour, independent 3D exploration, a plan reader, the organizer, team calculations and a replay of time, depth and gas. Measurements may be sparse. The plan does not imply that a swimmer follows a known horizontal track. This adapter assumes Mountain time with Denver clock changes. It omits seasonal temperature modeling and bespoke terrain scenes.

Chatfield Gravel Ponds, Aurora Reservoir Scuba Beach and Flaming Gorge Dam are candidate locations. Verify access, local rules, measurement sources, rights to publish and field landmarks separately for each one. The fixture in the tests is an invented example. Keep it out of the live catalog.

## Supply a grid

1. Give the site a unique lowercase identifier. Add a record using the [example entry](../tests/fixtures/lake-4/catalog-entry.json) and an authorized WebP cover under `web/assets`. Choose one short landmark that also appears in the guide. The name, location, type, introduction and landmark are searchable.
2. Create `planners/sites/<id>/guide.json` following the [illustrated example](../tests/fixtures/lake-4/guide.json). Write local meeting, entry, conditions, safety and emergency information. Give the source and date. State which parts are measurements, recollections or illustrations. Record any licensing terms. A public MySSI site QR needs the verified public listing name and site code. Omit both if unknown.
3. Select relevant entries from [access references](../planners/access.json). An empty selection attaches no regional text. Check the local source before using any pass, rule, contact or fee. Keep access links HTTPS and free of account or tracking parameters.
4. Set the invitation identity, timed route and grid edition as described below. Register reviewed public inputs individually in [the inventory](../tools/public-files.txt). Leave test files and private source material out.
5. Build, verify and inspect the result under a project path. Compare the actual guide with the sources and arrange field review. State outstanding uncertainties in the guide.

### Data conventions

| Field | Meaning |
| --- | --- |
| `altitudeFt` | Nonnegative integer feet at the reference water level. Carry the reference and vertical datum in the site notes. |
| `stationBar` | Example absolute surface pressure in bar. Document its basis. The guide uses a freshwater density of 1,000 kg/m³. No sea-level weather correction or live lookup takes place. |
| `timeZone` | `America/Denver`. Verify the local clock before adding other regions. |
| `depthsM` | Rectangular rows from north to south. Each row goes west to east. Depth in metres increases downward from the reference water surface. A measured zero stays zero. Write `null` for missing points. The [mesh builder](../planners/families/grid/src/grid.js) draws a square only when all four corners are known. |
| `spacingM` | Horizontal point spacing along both axes in metres. The displayed model uses a uniform scale. |
| `stops` | A sequence of distinct named landmarks, each with a description and zero-based `[row,column]` position at a known corner of a complete cell. Tour sequence alone supplies no travel distance or safe route. |
| `linkFormat` | Use `tagged` for a new guide. The original Juniper and Blue Hole formats are reserved. |
| `invitation.id` | Unique, stable route identifier. Repeat it in `timing.destination` and in the guide's `destination`. Bind `timing.terrainEdition` to the guide's integer `edition`. For an incompatible change choose a new destination. Preserve the previous reader when older links need to stay usable. |
| `invitation.goals` | The first entry is undecided. The second is the timed swim. Write one local explanation per goal, in matching order, in `objectives`. Put illustrated goals in `invitation.illustrated`. |
| `timing.sample` | Seven leg durations in tenths of a minute followed by outbound, bottom and stop depths in micrometres. A minute is 10 duration units. A metre is 1,000,000 depth units. Provide eight event names, three depth labels, a hint and local error text. The [itinerary](../planners/shared/src/itinerary.js) and [plan checks](../planners/shared/src/clearance.js) evaluate the example. |
| `siteCode`, `listing` | Optional public dive-site number and visible name. Never insert a diver ID, account number, credential or roster here. |

## Verify the change

From the repository root use Python 3.12 or newer and Node 22 or newer. Follow the [browser setup](../tests/qa-browser/README.md) before the last command.

```sh
python3 -IB tools/build.py
node --test tests/*.test.cjs
python3 -IB tests/extension.py --browser
```

The [extension exercise](../tests/extension.py) runs in a temporary checkout. It assembles the baseline, inserts a fictional location, tries invalid inputs, removes the location and checks for byte-for-byte restoration. The isolated tests compare preexisting guest links and pressure behavior. Add a browser case for each new real guide, including a clean guest, a damaged link and a link opened at the wrong site. Follow [DS-T010 through DS-T014](engineering/VERIFICATION.md#verification-cases). Missing graphics must leave plan details usable.

A link is a readable snapshot. Anyone who gets the link may forward it. Review the preview, get consent for buddy information and send changes as new links. Editing the plan cannot revoke a copy already sent or handed to the browser clipboard.
