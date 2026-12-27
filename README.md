# DiveSlate

[Open DiveSlate](https://xasmodeanx.github.io/DiVeslate/) · [Plan a dive](https://xasmodeanx.github.io/DiVeslate/#sites) · [Teach a lesson](https://xasmodeanx.github.io/DiVeslate/#teach) · [Private workspace guide](docs/WORKSPACE.md)

DiveSlate brings three dive sites, an interactive classroom, dive calculations and a private logbook into one project. Guests can follow a plan on their phones. Instructors can move from a discussion slide into a working 3D model and come back to the same question.

**Human review edition.** Use the models to study a scenario. Operational decompression planning, gas selection, ballast and travel to altitude need independent qualified review. Never use a modeled margin to decide when it is safe to leave the water or drive to higher ground. [What has been checked](docs/engineering/VERIFICATION.md#assurance-by-obligation) · [Assumptions and limits](docs/MODEL.md)

## Try it

| Task | Where to start |
| --- | --- |
| Visit a site | Choose [Juniper Breaks](https://xasmodeanx.github.io/DiVeslate/sites/juniper/), [Blue Hole](https://xasmodeanx.github.io/DiVeslate/sites/blue-hole/) or [Trinidad Lake](https://xasmodeanx.github.io/DiVeslate/sites/trinidad/). Take the tour, explore the terrain or open the plan. Terrain includes approximations. Respect closures and check actual conditions locally. |
| Share an outing | Review the site and meeting details before sending a link. An invitation is a snapshot anyone with the link can read. Send a new link and contact the group directly when a plan changes. |
| Brief the group | Open **Briefing** while preparing a plan at one of the three original sites. Choose **Pre-Dive** or **Post-Dive**. **Close cards** saves your place for this visit. **Finish** clears that phase. |
| Follow a breath | In [the regulator](https://xasmodeanx.github.io/DiVeslate/#classroom/regulator), select a stage, separate the parts and inspect one. Reassemble it, then play a breath. Try the same experiment from a lesson. |
| Ask the class | Open [Looking into the water](https://xasmodeanx.github.io/DiVeslate/#teach/sky-window). Ask where the horizon goes underwater. Trace the light, then try [the shell](https://xasmodeanx.github.io/DiVeslate/#classroom/shell-view), [a dive light](https://xasmodeanx.github.io/DiVeslate/#classroom/color-path) and [a carrier that can tip](https://xasmodeanx.github.io/DiVeslate/#classroom/trim). |
| Compare gases | Open [the toolbox](https://xasmodeanx.github.io/DiVeslate/#tools) and enter the conditions and mix. Change the units and compare a different depth. Search accepts abbreviations such as EANx, MOD and SAC. |
| Study a profile | [Profile lab](https://xasmodeanx.github.io/DiVeslate/#lab) carries tissue pressures through repeat dives. A road study can compare several divers, elapsed surface time, delays and the full pressure or elevation route. |
| Review a dive | Try [a synthetic log](https://xasmodeanx.github.io/DiVeslate/#replay). Drag the graph, select another channel and inspect a time. Depth and elapsed time alone cannot locate a diver horizontally. |

## Work privately

The Pages site and its source repository are public. Its logbook and schedule examples are invented. The website has no account sign-in, unlock path or owner database.

Use the [local workspace](docs/WORKSPACE.md) for personal Shearwater records, class schedules, approved reference materials, presentations and clips. It runs from a separate encrypted file. Keep exported copies and their keys separate. A class listing, a booking count and a provider’s decision to run a course are different facts. Check the source and timestamp.

Open this project in Codex for development or use the included `$ssi-oracle` skill with a reviewed local collection. The skill searches permitted documents, checks the edition and cites the supporting passages. If coverage is missing, the answer must say so. No proprietary manuals, course indexes, credentials, media or rosters are included.

## Build locally

From the repository root, use Python 3.12 or newer and Node 22 or newer. The public site is static. The standard build needs no dependency installation.

```sh
python3 -IB tools/build.py
node --test tests/*.test.cjs
python3 -Im http.server 8090 --bind 127.0.0.1 --directory dist
```

Open <http://127.0.0.1:8090/>. Serve only `dist`. A separate [verification guide](docs/REVIEW.md) covers browser tests and the private, synthetic and numerical checks.

## Explore the project

- [Start with a guest opening an invitation](docs/engineering/CONOPS.md#scenarios) and follow the same outing through all three guides.
- [Engineering guide](docs/engineering/index.md) · [Product plan](docs/engineering/ROADMAP.md) · [How the parts fit](docs/engineering/ARCHITECTURE.md#components-and-interfaces)
- [Add a new site](docs/SITES.md) · [Use the calculations from code](docs/MODEL.md#reproduce-a-result) · [Test the interface](tests/qa-browser/README.md)
- [Project terms](LICENSE) · [Site provenance, artwork and third-party notices](NOTICE.md) · [Dependency inventory](docs/public.cdx.json)
