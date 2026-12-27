# Browser checks

Use [the clean checkout and Chrome setup](../../docs/REVIEW.md#chrome) and [the integrated journey plan](integrated/QA_PLAN.md). Keep screenshots, exported records, consoles and traces out of Git. Keep personal material out of these fixtures.

| Script in `tests/qa-browser/integrated` | Journey |
| --- | --- |
| [dashboard](integrated/dashboard.test.cjs) | Search, keyboard, orientation, sharing and separation from private data |
| [visit](integrated/visit.test.cjs) | Tour, terrain, touch, landmarks, plan and missing WebGL |
| [camera](integrated/camera.test.cjs) | Direct invited Explore, projected landmarks, touch controls, ruler ownership and graphics recovery |
| [outing](integrated/outing.test.cjs) | Three sites, previews, independent recipients, cancellation, units and late work |
| [briefing](integrated/briefing.test.cjs) | Plan sources, timing, word recovery, both phases, missing scripts, visits and edits |
| [tools](integrated/tools.test.cjs) | Calculator forms against programmatic results, input changes and schedule previews |
| [lab](integrated/lab.test.cjs) | Repeated dives, multiple histories, route peaks and incomplete assumptions |
| [plots](integrated/plots.test.cjs) | Touch, pointer, keyboard, channel changes and sample identity |
| [teaching](integrated/teaching.test.cjs) | Eleven experiments, pressure boundaries, washout, regulator assembly and cover, pause, missing assets and return |
| [accessibility rules](integrated/a11y.test.cjs) | Selected automated WCAG rules on the public product |
| [synthetic private workspace](integrated/owner.cjs) | Run through [owner_browser.py](../owner_browser.py). Unlock, playback, missing readings, same-day classes, role conflicts, projection, expiry and lockdown |
| [fourth site](integrated/extension.cjs) | Run through [extension.py](../extension.py) with `--browser`. Add a fictional site and repeat after removal |

[Verification](../../docs/engineering/VERIFICATION.md) separates technical checks from participant tasks. Repeat public entry checks read-only on Pages. Never supply a key or personal data there.
