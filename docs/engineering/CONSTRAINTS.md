# DiveSlate · Operating limits

- **Scope** Product discovery, public distribution, private sources and technical use.
- **Status** current
- **Basis** [Access and reuse decisions](ARCHITECTURE.md#decisions), source inspections and the references below.
- **Format** 1

## Constraints

| ID | Limit and applicability | Basis | Affected work | Recheck |
| --- | --- | --- | --- | --- |
| DS-C1 | Anyone can read public Git history and the files served by the public site. A hidden control cannot restrict access to a shipped file. | Project visibility and GitHub Pages publishing model. Owner chose a private workspace alongside the public dashboard. | S1–S4, S7, S8, S9 · DS-REQ-001, DS-REQ-002, DS-REQ-003 | Before importing assets, changing hosts or publishing any revision, including a preview. |
| DS-C2 | A source available to an instructor may have limits on copying, indexing, processing or classroom display. Use only material authorized for each intended use. | The applicable professional terms and individual media permissions still need confirmation. Account access alone leaves these questions open. | S3, S4 · DS-REQ-032, DS-REQ-033, DS-REQ-034, DS-REQ-040, DS-REQ-041, DS-REQ-042 | Before accessing or indexing new material, sending it to any service, changing editions or sharing a derivative. |
| DS-C3 | The reference planners use site-specific examples. Their shared nitrogen calculation alone supplies no technical decompression schedule or post-dive road model. | Inspection of the three planners’ gas, profile, nitrogen and limit modules. Trinidad accepts its own local station pressure. | S2, S5, S6, S8 · DS-REQ-021, DS-REQ-070, DS-REQ-071, DS-REQ-072 | Before reusing a calculation or changing sites, gases, pressure assumptions or the intended decision. |
| DS-C4 | Travel to higher altitude after a dive adds decompression stress. A numerical model or an elapsed time alone cannot guarantee safety for a diver or group. | Divers Alert Network guidance below. A [software comparison](../MODEL.md) covers specified cases. Qualified evaluation for road travel remains open. | S6 · DS-REQ-071, DS-REQ-072 | Before choosing any acceptance criteria for technical dives or road travel, and when the evidence or use changes. |
| DS-C5 | The inspected Shearwater export has time-indexed samples, gaps in pressure and no underwater coordinates in its sample table. Some channels lack confirmed units or decoding. | Export format and field definitions. A site label supplies no path. The sample origin is the first logged sample. | S7 · DS-REQ-050, DS-REQ-051, DS-REQ-052 | On a new device, field definition, export version or independently recorded track. |
| DS-C6 | Source models combine observations and illustration. An estimated wall, lake bed or reference level cannot establish current depth or access. | Existing Juniper Breaks, Blue Hole and Trinidad Lake terrain records. | S1, S2, S6 · DS-REQ-012, DS-REQ-071 | Before reusing terrain for a number, changing a reference level or adding survey data. |
| DS-C7 | A calendar response describes an invitation. A roster records bookings. Neither alone establishes the owner’s role or whether a class will run. Only authorized viewers may see student records. | Separate Calendar and DS360 fields inspected in private. No live connection is assumed. | S9 · DS-REQ-080, DS-REQ-081, DS-REQ-082 | Recheck on a session change, new import, denied access, stale snapshot or conflicting records. |

### Evidence for the limits

- GitHub Docs, [public hosting model described below](#publishing-and-altitude), and the repository’s public visibility at discovery.
- Existing public planner sources are listed in the [architecture inventory](ARCHITECTURE.md#existing-planners). They supply comparison evidence only.
- The owner’s log format and permission records belong outside the public checkout. Use synthetic fixtures to test public code.

### Publishing and altitude

GitHub Docs, *Creating a GitHub Pages site*, explains visibility and published files. See <https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site>.

Divers Alert Network, *Factors Contributing to Decompression Stress*, addresses travel to altitude by ground and the limits of risk estimates. See <https://world.dan.org/health-medicine/health-resource/dive-medical-reference-books/decompression-sickness/contributing-factors/>. This is background for defining the problem. It supplies no approved route-specific procedure for DiveSlate.
