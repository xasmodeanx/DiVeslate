# Check a DiveSlate build

Use the [engineering guide](engineering/index.md) to find the requirement, the named case and the latest observation. The headless checks use invented data. Record a real phone, classroom, field or qualified review separately.

## Clean checkout

A static build needs Python 3.12+ and Node 22+. The development checks below target Linux, Node 24 and pnpm 11.25.0. Use a filesystem and an unprivileged account that support isolated Chromium and the [workspace prerequisites](WORKSPACE.md#local-prerequisites). The clip fixture also needs GStreamer with `videotestsrc`, `vp8enc` and `webmmux`. Use a Python installation with the `venv` module and pip. On Debian or Ubuntu you may need the matching `python3-venv` package. Keep the virtual environment outside the checkout. From the repository root run the following.

```sh
python3 -m venv "$HOME/.venvs/diveslate"
. "$HOME/.venvs/diveslate/bin/activate"
python3 -m pip install -r requirements-dev.txt
pnpm install --frozen-lockfile --ignore-scripts
python3 -IB tools/build.py
node --test tests/*.test.cjs
python3 -IB -m unittest discover -s tests -p 'test_*.py'
pnpm run lint
pnpm run format:check
ruff check tools tests .agents
ruff format --check tools tests .agents
```

The site builder copies only reviewed inputs. If a source is missing or an extra file appears, inspect the reported path before changing the list. Check the provenance, license and intended audience of every new asset. Keep owner material outside the repository, including temporary and diagnostic files.

## Chrome

Set `CHROME_BIN` to your installed Google Chrome executable or use a matching Playwright Chromium installation. The public fixture serves a verified build under the project path by intercepting requests in the test context. It has no production credentials. The owner fixture opens a synthetic encrypted file offline. The fourth-site test adds and removes a fictitious lake in a temporary checkout. Leave the build unchanged until the tests finish.

```sh
export CHROME_BIN=/usr/bin/google-chrome
pnpm run test:browser
pnpm run test:owner
pnpm run test:site
```

Allow extra time for the spring model under software rendering. A missing renderer, a skipped assertion or an unexamined error is a gap. Retain a failing synthetic example, fix the cause and rerun the affected checks. See the [journey plan](../tests/qa-browser/integrated/QA_PLAN.md).

## Comparisons

The independent [model comparison](MODEL.md#numerical-comparison) requires DecoTengu 0.14.1 in the active environment. Check the number of comparisons and the maximum deviation along with the process status. In addition to scheduled stops and exposure histories, review `sensitivityChecks`, `coveredLegs`, `referenceIntervals`, `directAscents`, `directWitnesses` and `cappedSearches`. Each search should end in one witnessed failure or one cap. Use [the independent sign cases](../tests/test_intervals.py) with the Python unit suite. Those cases need Python and Node, and run independently of the optional comparison package.

```sh
python3 -IB tests/validate_model.py --full
```

The [site comparison](../tools/compat.py) is optional for a new developer. It reads the pinned [reference revisions](engineering/ARCHITECTURE.md#existing-planners) directly from local Git objects and runs the applicable tests against a disposable copy of the integrated build. Point the arguments at your own three public clones.

Each assembled guide adds a digest of each startup script, stylesheet and declared map module to its URL. The original tests look for their historical, literal addresses. The comparison removes only the added query parameters from its temporary HTML and sets up common imports for the old harnesses. [Planner checks](../tests/planners.test.cjs) and [map checks](../tests/qa-browser/integrated/camera.test.cjs) check these parameters against the distributed file. Browser tests exercise the unchanged distribution.

```sh
python3 -IB tools/compat.py --juniper ../diveplanner --blue-hole ../diveplanner-blueholenm --trinidad ../diveplanner-trinidadco
```

## Inventory

The public build has no package manager directory. A scan alone misses its vendored files. [The inventory tool](../tools/inventory.py) runs Syft, reconciles the build with the upstream packages and validates the combined CycloneDX 1.7 document locally. Every bundled dependency is a direct dependency. No package trees are delivered to browsers. The application version in the inventory is the SHA-256 digest of `dist/manifest.json`.

Use Syft 1.58.0 on your path and a local copy of the [CycloneDX schemas](https://github.com/CycloneDX/specification/tree/master/schema). Set `SCHEMAS` to the directory containing `bom-1.7.schema.json`, `spdx.schema.json`, `jsf-0.82.schema.json` and `cryptography-defs.schema.json`. Prepare an empty temporary directory containing only the specified reference packages.

```sh
review=$(mktemp -d)
(
  cd "$review" || exit 1
  printf '%s\n' '{"name":"diveslate-comparison","private":true}' > package.json
  pnpm add --ignore-scripts --save-exact three@0.128.0 jsqr@1.4.0 qrcode-generator@1.4.4 \
    lucide-static@0.577.0 planner-shapes@npm:lucide-static@1.8.0 \
    @fontsource-variable/manrope@5.3.2 @fontsource-variable/space-grotesk@5.3.1 \
    @fontsource/ibm-plex-mono@5.3.2
)
export SYFT_CHECK_FOR_APP_UPDATE=false
python3 -IB tools/inventory.py --sources "$review/node_modules" --schemas "$SCHEMAS" > "$review/build.cdx.json"
diff -u docs/public.cdx.json "$review/build.cdx.json"
```

Review every difference. Reject unexplained package, license, icon, byte or location changes. Keep only the validated inventory in the repository. The [notices](../NOTICE.md) link to the terms shipped with the site.

## Publication check

1. Test the exact candidate in a fresh checkout. Review paths, stage only product sources and scan all proposed files and outgoing history for sensitive material. Ensure the package manifest accounts for every public file. The owner workspace, raw data, indexes, exports and tests must stay out of the published site.
2. Build from the verified source and compare the manifest with the reviewed inventory. Serve only the contents of `dist` at the case-sensitive project path `/DiVeslate/`. Keep `.nojekyll`. Preserve the previous source and site revisions.
3. Publish the classroom and return checks from the same reviewed build. Fetch the served manifest. Compare every served file with both the local manifest and the local bytes. In a clean browser open the dashboard, a tool and all three sites. Create and preview a fictional outing at each site. In a separate phone session open the received links in order A, B, C, A, then try damaged and wrong-site links. Check the [guest expectations](engineering/VERIFICATION.md#verification-cases) for DS-T011. Repeat on a physical phone for participant acceptance.
4. Open a new light or balance lesson. Show the prediction, reveal its illustration and return to the question. Follow the synthetic [crossing between samples](../tests/qa-browser/integrated/lab.test.cjs) test through the edit to 14.6734 minutes in a fresh browser and again after reloading a returning visit. Require the warning, no stop table and no transfer to the road study. A previously open document can retain old calculations until refreshed. Never enter private data in public tests.
5. On a failed deployment identify the revision and files actually served. Preserve history. Recover using a new deployment of a verified compatible build. Exclude versions affected by [DS-F38](engineering/VERIFICATION.md#findings-and-gaps), including the initial release. If no suitable build exists, stop the release and prepare an authorized correction. Verify the public bytes and journeys again before announcing recovery. Never downgrade a live owner file to test recovery.

## Human review

Start with [the nine participant tasks](engineering/VERIFICATION.md#validation-cases). Let each person try their task without coaching. Record device, browser, first interpretation, where they stopped and how they recovered. Use a synthetic deck, course, plan and profile for any observed demonstration. No personal details or source excerpts belong in a public test report.

Give a first-time guest a practice invitation. Ask them to find the same landmark from another angle with one finger and return to the meeting details. Repeat on a keyboard. On a phone, try it after rotating the device and while a place name or a measurement fills two lines. Record the place they think they are looking at, what is estimated and how they got back. Compare their account of the meeting with the organizer’s. Try again with limited connectivity. No field judgment follows from a successful screen check.

For an interrupted briefing, give the guide a prepared synthetic outing and let a second person listen without viewing the screen. Ask the guide a question in the middle of a long card, let them close it, rotate the phone and return. Repeat during the debrief. Record where they picked up and the listener’s account of the route, conditions and decisions. Try both a timed swim and a plan with only a total time. Ask what the group would do next before discussing the expected result.

### Facilitator rehearsal

The owner-path rehearsal is optional. It lets an observer practice a lesson interruption and a class lookup without seeing any personal data. Use the same Linux prerequisites as the [offline browser checks](#chrome). From the checkout root run `python3 -IB tests/rehearse.py` in a terminal. Leave this terminal open. The program prints the location of a temporary copy. Open that file in a local browser and choose the adjacent practice key. Never select a key or collection outside the temporary folder.

- **Classroom** — Choose Studio workshop in Teach a lesson. Open the third page in the classroom tab. Let the participant choose an illustration and an experiment, then ask which slide comes next. Check that the projection has no source notes or records.
- **Learning by prediction** — Open **Classroom → Teach a lesson → Looking into the water** on the public dashboard. Read the starting picture descriptions aloud, including the shapes and the weight’s position. Ask what will change if the eye moves deeper. Have a learner tell the two viewpoints apart in **Straight down**, then explain why swapping the lamp and eye distances preserves the readings. Before releasing the carrier, ask which end will tip and why. Center the weight and repeat after a class break. Check understanding without giving hints. [Model details](MODEL.md#light-and-balance-in-class) are for the facilitator.
- **Schedule** — Ask the participant to find two sessions on the same day and explain what each source establishes. Compare a participation entry to a teaching entry. A booking label supplies no attendance guarantee.
- **Dive log** — Change dives and inspect a missing value beside a measured zero. These invented profiles rehearse the controls. Only the owner can check an actual export.
- **Reference question** — In a disposable Codex session point the project skill at the printed practice collection. Pass `--home` with that exact directory before every command, including `status`. Ask how to choose the ribbon in the fictional Paper Harbor Lantern exercise. Inspect the citations. Repeat with the printed conflicting collection, checking whether the new edition changes what the instructor can conclude. Keep the two collections separate. Never substitute the default library.

Close all rehearsal tabs and end the practice session. Press Enter in the waiting terminal. The temporary folder is removed. Check the original observations against the [validation cases](engineering/VERIFICATION.md#validation-cases). Keep rehearsal evidence separate from device, field, instructor and owner acceptance.
