# Sources and distribution

DiveSlate includes adaptations of the three publicly released site planners listed in [Existing planners](docs/engineering/ARCHITECTURE.md#existing-planners). The original code and the changes in this project are distributed under the [GNU General Public License, version 3](LICENSE). Individual third-party components retain the terms linked below. Source for the public build is available in [the DiveSlate repository](https://github.com/xasmodeanx/DiVeslate).

## Sites and illustrations

- Juniper Breaks contributes the lake guide, illustrated tour, sharing workflow, team exercises and lake artwork. The site geometry is illustrative.
- Blue Hole contributes the separate spring model, local features and visibility controls. Estimated surfaces are distinguished in the viewer. The cave stays closed.
- Trinidad Lake contributes the South Shore guide, historical shoreline layers and whole-lake view. The displayed levels and scenes have their own dates and assumptions.
- [Cover artwork and prompts](docs/ART.md) describe the generated illustrations. Classroom scenes are original models built in code. The classroom stills are rendered from those scenes. No owner video, private dive log or licensed training slide is distributed here.

## Bundled dependencies

All scripts, fonts and icons load from this build. The [CycloneDX file](docs/public.cdx.json) records package names, exact versions, license expressions, hashes and locations in the public files. The [verification guide](docs/REVIEW.md#inventory) explains the independent comparison.

| Component | Shipped part | Terms |
| --- | --- | --- |
| Three.js 0.128.0 | Renderer and OrbitControls | [MIT](web/vendor/three-LICENSE.txt) |
| qrcode-generator 1.4.4 | Invitation QR encoder | [MIT](web/vendor/qrcode-LICENSE.txt) |
| jsQR 1.4.0 | Invitation QR decoder | [Apache 2.0](web/vendor/jsQR-LICENSE.txt) |
| Lucide 1.8.0 | Selected planner icon shapes | [ISC and MIT](web/vendor/lucide-LICENSE.txt) |
| Lucide Static 0.577.0 | Selected dashboard and teaching paths | [ISC and MIT](web/vendor/lucide-static-LICENSE.txt) |
| Space Grotesk via Fontsource Variable 5.3.1 | Latin variable font | [SIL OFL 1.1](web/fonts/space-grotesk-LICENSE.txt) |
| Manrope via Fontsource Variable 5.3.2 | Latin variable font | [SIL OFL 1.1](web/fonts/manrope-LICENSE.txt) |
| IBM Plex Mono via Fontsource 5.3.2 | Latin medium font | [SIL OFL 1.1](web/fonts/ibm-plex-mono-LICENSE.txt) |

Development and comparison tools run outside the published files. [Model notes](docs/MODEL.md) list the reference implementation and the differences in model assumptions.
