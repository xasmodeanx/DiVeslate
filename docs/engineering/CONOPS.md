# DiveSlate · How people use it

- **Scope** Product discovery for phones and desktops, including private use and shared displays.
- **Status** current
- **Basis** The product brief and [public and private access decision](ARCHITECTURE.md#decisions). The scenes below describe intended use.
- **Format** 1

## Purpose and limits

| Goal | Scope | Exclusions |
| --- | --- | --- |
| Help someone plan, understand and revisit a dive | A public dashboard for sites, shareable plans, tools and lessons. One owner has a private workspace for reference material, recorded dives and original media. | Public distribution of private records or training sources. No current evidence of suitability for real dive or travel decisions. |

## Scenarios

| Scenario ID | Actor | Conditions | Action | Observable result | Failure and recovery |
| --- | --- | --- | --- | --- | --- |
| S1 | Student or guest | Opens the dashboard or a shared plan on a phone after browsing another site | Find the site, inspect a landmark from another angle without needing to drag, return to it and read the plan | The guest can name the site and distinguish an example from the group’s outing. | A late map must leave the guest on the page they chose. A damaged link makes the missing plan clear. The previous meeting cannot pass for the requested one. |
| S2 | Organizer, guide and divers | Preparing an outing or meeting near the water | Check the guest view before sharing. Brief the team, step away to answer a question and resume. Compare the experience afterward. | The recipient opens the right outing. Each diver can distinguish the proposal from a group decision and the guide can find the right words again. | Check the site and plan after a change. Recheck uncertain details as a group before acting. |
| S3 | Instructor and class | The instructor has selected a PEG permitted for teaching or opens a public demonstration | Present the lesson one page at a time. Pause for a prediction, open an illustration or experiment, then return. | The class can see what changed. The instructor resumes on the same page with the next step clear. | On cancellation or a missing resource, keep the lesson in place. Select files away from the projection. Keep notes, private answers and delayed announcements off the class display. |
| S4 | Instructor | Needs to verify a teaching point while preparing or teaching | Ask the private `ssi-oracle` skill in Codex and check the cited passages | The instructor can tell which sources support each part of the answer and where the evidence ends. | A missing source or conflicting edition is visible before anyone relies on an answer. |
| S5 | Diver or instructor | Has a student equipment question or wants to compare gas choices | Choose a tool, set the context and inspect the result | The user can identify the inputs, units and limits that go with the result. | Changing to invalid inputs must not leave a previous answer looking current. |
| S6 | Technical diver or trip organizer | Plans dives at Trinidad Lake followed by a drive to a higher campsite | Compare a dive profile and possible routes, including the highest point reached on the way | The organizer can tell which exposures a model evaluated and which remain unknown. This intended use needs separate validation. | If a route, dive history or supported model is missing, leave the departure question unresolved. |
| S7 | Owner | Reviews a recorded dive privately | Select a Shearwater dive, rotate the graph and inspect a moment | The owner can relate a depth to other available readings at the same time and recognize gaps. | An absent pressure reading remains missing. A depth trace alone cannot locate the diver horizontally. |
| S8 | Maintainer | Opens the project in Codex to answer a question or add a site | Trace a decision, find the shared behavior and identify the site’s own data | The maintainer can explain the change and how to check the existing sites. | When evidence or site data is missing, identify the gap before borrowing another site’s values. |
| S9 | Instructor or participant | Checks the private schedule before leaving for a class | Compare the calendar entry with the corresponding class, staff assignment and permitted roster | The owner sees their role, local session times, bookings and latest known class status with the source and age. | If a course cannot be matched, show the calendar evidence separately. Never infer cancellation from zero bookings or missing data. |

### Reading these scenarios

The [requirements](REQUIREMENTS.md) distinguish agreed outcomes from studies and proposals. The failure examples guide the interview and checks. Precise interactions and recovery behavior remain open unless agreed there. See [who can observe each view](AUDIENCE.md) and [what the interface communicates](VOICE.md).
