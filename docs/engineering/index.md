# DiveSlate · Engineering guide

- **Scope** Public dashboard, site planners, learning tools, technical studies and private workspace.
- **Status** current
- **Basis** [Product plan](ROADMAP.md#where-we-are) and [access boundaries](ARCHITECTURE.md#decisions).
- **Format** 1

## Start here

| Task | Actor | First scenario |
| --- | --- | --- |
| Find a site or open a plan | Guest | [S1 · Visit](CONOPS.md#scenarios) |
| Prepare and brief an outing | Organizer and guide | [S2 · Share and speak](CONOPS.md#scenarios) |
| Present a lesson or verify a point | Instructor and class | [S3 · Teach and S4 · Look up](CONOPS.md#scenarios) |
| Use a calculator or evaluate a model | Diver | [S5 · Tools and S6 · Technical planning](CONOPS.md#scenarios) |
| Review a recorded dive | Owner | [S7 · Replay](CONOPS.md#scenarios) |
| Understand the codebase or add a site | Maintainer using Codex | [S8 · Extend](CONOPS.md#scenarios) |
| Check a class assignment or roster | Instructor or participant | [S9 · Class schedule](CONOPS.md#scenarios) |

## Commands

| Directory | Prerequisites | Action | Expected signal | Failure and recovery |
| --- | --- | --- | --- | --- |
| Project root | A Markdown reader | Open [scenarios](CONOPS.md#scenarios). Follow S3 to DS-REQ-034 in [requirements](REQUIREMENTS.md), DS-T034 and DS-R034 in [verification](VERIFICATION.md). | The lesson interruption has a test and an explicit result. | If a trace stops, find the missing link before relying on the result. |
| Project root | Git | Run `git status --short --branch --untracked-files=all` before work. | Branch and outstanding files are identified. | Preserve outside work. Reconcile changes to the same file first. |
| Project root | Python 3.12 or newer, plus Node 22+ for a grid guide | `python3 -IB tools/build.py` | A verified `dist` and manifest. | Unexpected files stop the build. Inspect them before changing any inventory or output. |
| Project root | Node 22 or newer and a public build | `node --test tests/*.test.cjs` | All cases pass. | Rebuild first and inspect the first failed assertion. |
| Project root | [Development dependencies](../REVIEW.md#clean-checkout) | `pnpm run lint` and `pnpm run format:check` | Static checks and formatting pass. | Inspect the file, configuration and Node version. Keep vendor bytes and reference assets intact. |
| Project root | [Chrome](../REVIEW.md#chrome) and a clean build | `pnpm run test:browser`, `pnpm run test:owner` and `pnpm run test:site` | Public and synthetic private journeys pass. Removing the extra site restores every original public hash. | Check isolated profile support, browser executable and local conversion tools. Do not disable isolation to pass a test. |
| Project root | [Reference packages](../REVIEW.md#inventory) and Syft | Run [inventory reconciliation](../REVIEW.md#inventory). | [Published components](../public.cdx.json) and build manifest agree. | Check for new packages, changed bytes, missing notices and unreviewed inputs. |
| Project root | Python 3.12+, Node 22+, cryptography and the [local conversion tools](../WORKSPACE.md#local-prerequisites) | `python3 -IB -m unittest discover -s tests -p 'test_*.py'` | Private folder, packaging, source and slide tests pass using invented fixtures. | Preserve the prior working file if a replacement fails. Verify that the temporary filesystem supports owner-only permissions and process isolation. |
| Project root | Python and a public build | `python3 -Im http.server 8090 --bind 127.0.0.1 --directory dist` | Open <http://127.0.0.1:8090/> and use the [browser checks](../../tests/qa-browser/README.md). | If busy choose a free loopback port. |
| Project root | Python, Node and a private snapshot | `python3 -IB tools/classes.py` | A private snapshot returns session and course totals. | Unavailable evidence stays unknown. |
| Project root | Private source inventory, Poppler, bubblewrap and optionally LibreOffice | `python3 -IB tools/decks.py` | Current, permitted slide exports produce a verified private page set. | Review display rights, conversion and the rendered preview. The prior set stays in place on failure. |
| Project root | Python with cryptography, Node and private inputs | `python3 -IB tools/workspace.py` | On Linux with Python cryptography installed and a normalized input, creates or verifies an encrypted offline file. | Preserve existing inputs if access or decryption fails. |

## Map

| Task | Authority | Implementation | Check |
| --- | --- | --- | --- |
| Add a site | [Site data conventions](../SITES.md) | [Catalog](../../planners/catalog.json) and [guide builder](../../tools/build.py) | [Isolated insertion and removal](../../tests/extension.py) |
| Understand intended use | [Scenarios](CONOPS.md), [audiences](AUDIENCE.md), [voice](VOICE.md) | [Components](ARCHITECTURE.md#components-and-interfaces) | [Participant tasks](VERIFICATION.md#validation-cases) |
| Verify a promise | [Requirements](REQUIREMENTS.md) and [binding limits](CONSTRAINTS.md) | [Design choices](ARCHITECTURE.md#decisions) | [Matrix](VERIFICATION.md#verification-matrix) and [results](VERIFICATION.md#results-and-evidence) |
| Plan work | [Roadmap](ROADMAP.md) | [Source comparisons](ARCHITECTURE.md#existing-planners) | [Open findings](VERIFICATION.md#findings-and-gaps) |

## Open work

| Open item | Impact | Next check |
| --- | --- | --- |
| [Private material](CONSTRAINTS.md#constraints) | A public link or projected view could expose material. | Prove separation on a clean device and during a lesson interruption. |
| [Model limits](VERIFICATION.md#findings-and-gaps) | A convincing result can exceed the supported evidence. | Validate numerical output and intended use separately. |
| [All workstreams](ROADMAP.md#open-work) | A dashboard alone cannot prove an end-to-end task. | Check each outcome through its real entry point. |
