# DiveSlate browser plan

## Scope and audience

A visiting diver follows a shared outing. An instructor shares an experiment, then returns to a reference page. The owner reviews a dive and upcoming courses. A diver compares tool and model results. Preserve [all nine scenarios](../../../docs/engineering/CONOPS.md#scenarios) and [verification cases](../../../docs/engineering/VERIFICATION.md#verification-cases).

## Set up

Build at the project root with `python3 -IB tools/build.py`. Serve only `dist` on a loopback port. Use a fresh browser profile and synthetic classes, course materials, outing links and records. For private checks use a temporary owner directory outside all checkouts. Refuse outgoing connections, record only counts and delete the temporary owner copy after verification. Disable network in offline checks. Do not use any personal account for public site tests.

Target a desktop (1440 × 900), a phone (390 × 844) with touch, a narrow phone (320 × 760), zoom and a short landscape screen. Repeat with reduced motion, keyboard, storage disabled, a missing asset, slow data and a lost rendering context. Check focus, meaningful names, text reflow, contrast and touch targets. Inspect the served build on its actual path including the project prefix. Watch script, console, image and navigation errors. A simulated phone still needs a person on a physical handset.

## Journeys

| Scope | Exercise | Look for |
| --- | --- | --- |
| S1, S2 · DS-T001, DS-T010 through DS-T014 | Start with clean storage. Visit each site from the dashboard. Create a public example for each as an organizer. Review it and copy the link. Open links in reverse order in a separate guest context. Try a mismatched destination and a damaged link. Try guide, map and plan. | Current site and outing agree in every view. An error is apparent. A guest can return. The Blue Hole boundary and Trinidad illustration warning remain visible. |
| S2 · DS-T015 | Give a guide a sample, a timed outing and a break mid-passage. Change font and orientation. Switch phase, finish, edit, try another invitation and remove one script. | Speech and actions stay distinct. Times, original units, phase and saved word remain correct. The guide sees where a plan is incomplete and can still edit it. |
| S3 · DS-T030 through DS-T034 | Change one classroom control, spin and reset. Navigate a short lesson with buttons and keys, open and close two experiments on a middle page, interrupt a replacement, then exit. | One clear change. The correct page and trigger regain focus. No roster, source notes or late sounds on the projected surface. |
| S4, S7, S9 · DS-T002, DS-T003, DS-T040 through DS-T052, DS-T080 through DS-T082 | Search public files for a synthetic marker from an offline copy. Try a wrong key, then a correct one. Select dives and channels, switch units, inspect a gap, check course evidence, hide booking labels, switch months, try an older import and relock. | No marker on Pages, no network requests for records. Source units and clock are preserved. No assignment or class decision inferred from a registration. Locked views reveal no owner detail. |
| S5, S6 · DS-T060 through DS-T072 | Compare the same validated inputs in the UI and calculation module. Enter incomplete values and change conditions. Rotate data in two axes and try touch and keyboard. | Consistent units, precision, pressure and assumptions. Invalid input removes stale output. No technical or travel clearance. |
| S8 · DS-T004 through DS-T006, DS-T020 through DS-T023 | Exercise deep links, menu, search, skip link, back, zoom and tab order across each route. Confirm phone controls reach the same actions. | Every control resolves a task. Focus is usable. No loss of controls or accidental horizontal page scrolling. |

## Repeat visits and classroom breaks

- DS-T001 and DS-T014. Keep the same browser cache and origin while replacing an earlier public tree with the next one. Ask for fresh HTML using a second entry URL. Keep one earlier lesson open for comparison. Check the startup keys and the actual image response bytes. Open **Illustration** before and after the change for the piston and platform questions. Match both image bodies to that edition’s file digests. Try a new experiment. Change just one script, restore it, then repeat for one picture. Verify that unrelated files stay cached. Remove the question picture metadata and check the text fallback. Intercepted requests cannot demonstrate actual browser cache behavior.
- DS-T030 and DS-T034. Ask for a prediction at each step of *Looking into the water*. Check the label at the horizon, compare two viewpoints at the pearl and swap both light distances. Stop a moving carrier for a class break. A manual pause must survive that break. Repeat with reduced motion, the smallest signed move and no move. Rotate between phone orientations. Remove a single script and check that the original discussion, illustration and other available models still open.
- DS-V3. Let a new learner explain what changed. Try the same question without the picture. From the rear of the room check whether a learner can see where the light turns or which end drops. Verify the instructor can recover the same slide without exposing other content.

Record first failure, environment, sanitized reproduction and last verified result. Keep the human validation cases separate. Return to the [browser index](../README.md).
