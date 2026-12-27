# DiveSlate · Product plan

- **Scope** Integrated desktop and phone product through initial human review.
- **Status** current
- **Basis** Product brief, public dashboard and private workspace decision, and the teaching walkthrough.
- **Format** 1

## Where we are

| Goal | Phase | Exit check | Evidence | Next action |
| --- | --- | --- | --- | --- |
| Plan, teach and revisit dives in one product | P4 · Map controls ready for phone review | A guest opens the right plan for each site. An instructor checks a class, presents and resumes a lesson, verifies an answer with citations and reviews a dive privately. A diver can inspect calculations and their limits. | [Evidence by requirement](VERIFICATION.md#assurance-by-obligation). The [updated hosted build](VERIFICATION.md#hosted-review) and offline workspace share a codebase. The [return checks](VERIFICATION.md#return-and-route-checks) reject the reported crossing. See [the remaining risks](VERIFICATION.md#findings-and-gaps), especially DS-F1, DS-F2 and DS-F3. | Inspect [the common controls](VERIFICATION.md#map-controls) with guests. Measure the spring tour under DS-F54. Use the refreshed workspace. Observe the nine participant tasks on the hosted and local copies. Keep permission and qualified review gaps visible. |

### Scope decisions

- Use one codebase. Share the interface and calculation rules while preserving the identity of Juniper Breaks, Blue Hole and Trinidad Lake.
- Preserve the three sites’ speaking aids. The guide can pause, answer a question, read the current plan and resume either phase. Keep the team’s proposals distinct from actual dive records.
- Separate public use from the owner’s private workspace. Keep protected sources and personal records out of the repository and public builds.
- Work on all five original areas plus the private class schedule. The order of integration follows dependencies. Human review follows the integrated build.
- Teach a lesson adds an instructor-led path through an authorized PEG and optional illustrations or experiments. Returning to the same page is part of success.

## Open work

| Priority | Item | Backlog link | Impact | Status | Owner | Next check |
| --- | --- | --- | --- | --- | --- | --- |
| Now | Public dashboard and site planning | [S1, S2, S8](CONOPS.md#scenarios) | Preserve site-specific plans, terrain and sharing while removing repeated rules. | P4 · Common camera controls checked in software | Engineering | DS-T010 through DS-T015 and DS-T021 and DS-T022 at the original sites. Observe an interrupted briefing and a guest link on separate devices. |
| Now | Private reference assistant | [Source coverage](CONSTRAINTS.md#constraints) | The instructor can check every supporting passage. | P1 · fictional course checked, actual coverage open | Engineering and library owner | Exercise the skill with known sources, missing sections and conflicts. |
| Now | Teaching and 3D experiments | [Lesson recovery](VERIFICATION.md#verification-cases) | Keep the class oriented while an instructor interrupts a PEG. | P2 · fifteen live models, including the four [light and balance experiments](../MODEL.md#light-and-balance-in-class). The first edition introduced private deck and clip trials. | Engineering and instructor | DS-T030 through DS-T034, then DS-V3 at the back of the room and on a phone. |
| Now | Shearwater replay | [Data quality](VERIFICATION.md#findings-and-gaps) | Keep every field and its limitations privately available. | P1 · logbook imported and replay exercised locally | Engineering | DS-T050 through DS-T052, including missing values. |
| Now | Toolbox and technical planning studies | [Operating limits](CONSTRAINTS.md#constraints) | Distinguish calculations from operational suitability and account for the entire drive. | P3 · the [return check](../MODEL.md#checking-time-between-samples) addresses DS-F38. Independent bounds and event values checked | Engineering and qualified reviewers | DS-T060 through DS-T065 and DS-T070 through DS-T072. |
| Now | Private class schedule | [S9](CONOPS.md#scenarios) | Show teaching and participation, roster evidence and class status separately. | P1 · checked snapshot and agenda | Engineering and owner | DS-T080 through DS-T082, then DS-V9. |
| Next | Integrated phone and classroom review | [Participant tasks](VERIFICATION.md#validation-cases) | Confirm what people can actually use, see and hear. | Pending human observations | Instructors, divers and guests | Compare served and local entry points. Observe the nine tasks independently. |
| Later | Additional locations | [Catalog extension](ARCHITECTURE.md#decisions) | Chatfield Gravel Ponds, Aurora Reservoir Scuba Beach and Flaming Gorge Dam are candidate sites. | Examples, no field evidence or order agreed | Site contributors | Revisit when a site has evidence for its own guide, terrain and constraints. |
