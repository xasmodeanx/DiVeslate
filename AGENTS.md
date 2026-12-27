# Working on DiveSlate

DiveSlate is a human review edition. Start with the [engineering guide](docs/engineering/index.md) and [user journeys](docs/engineering/CONOPS.md#scenarios). Build the public app with `python3 -IB tools/build.py` before running `node --test tests/*.test.cjs`.

## Try the project

Use Python 3.12+ and Node 22+. The browser sees a static site. Serve only the built tree with `python3 -Im http.server 8090 --bind 127.0.0.1 --directory dist` and visit <http://127.0.0.1:8090/>. Stop that server after checking the page. Use [the clean checkout instructions](docs/REVIEW.md) for Linux development dependencies, isolated fixtures, Chrome, the independent comparison and the package inventory.

- For a question about a calculation, run `node tools/calculate.cjs --example oxygen | node tools/calculate.cjs oxygen --human`. Follow it through [the common implementation](planners/shared/src/toolbox.js), [browser](web/ui/tools.js) and [numerical checks](tests/physics.test.cjs). State the inputs and units. Keep operational suitability separate.
- For a question about adding a site, start at [the site guide](docs/SITES.md). Use the fourth-site trial before changing the catalog. Do not fabricate terrain, directions, access rules or emergency contacts.
- For a teaching question, use the included `$ssi-oracle` with an explicitly authorized, reviewed local collection. A clean checkout has no training material. Answer only from the eligible evidence and identify any gap. The [workspace guide](docs/WORKSPACE.md) covers preparation and projection.

## Engineering workflow

On every project turn, start with `docs/engineering/index.md`. Follow the links for this task to the governing decisions, checks and open findings. Before replying, compare the result with the request and check whether the affected records still agree. Update them within your authority. If the index is missing, use the README and existing project guidance. Flag gaps that affect the task and continue independent work.

## Review a change

- Trace the affected scenario through [audiences](docs/engineering/AUDIENCE.md), [communication](docs/engineering/VOICE.md), [limits](docs/engineering/CONSTRAINTS.md) and [design](docs/engineering/ARCHITECTURE.md).
- Check the exact obligation in [requirements](docs/engineering/REQUIREMENTS.md). Find its ID in the [verification matrix](docs/engineering/VERIFICATION.md#verification-matrix), then read the case, result and open findings. Preserve the distinction between a proposed check and an observation.
- Use synthetic outings, training sources and dive records. Keep credentials, personal data, private media, restricted teaching material, indexes and diagnostic captures outside the repository.
- Preserve the independent site planners while comparing behavior. Review changes to units, site defaults, links and calculations across all callers. Separate numerical agreement from suitability for real dives.
- Use the [commands](docs/engineering/index.md#commands) and [browser plan](tests/qa-browser/README.md). Add public files to `tools/public-files.txt` only after reviewing their contents, origin and license. Never serve the repository root.
