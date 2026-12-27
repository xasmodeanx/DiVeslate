# DiveSlate · Product requirements

- **Scope** Public and owner-only tasks for all workstreams. Current obligations describe intended outcomes.
- **Status** current
- **Basis** [Product decisions](ROADMAP.md#where-we-are), [scenarios](CONOPS.md#scenarios) and [limits](CONSTRAINTS.md).
- **Format** 1

## Requirements

| ID | Requirement | In plain English | Why it matters |
| --- | --- | --- | --- |
| DS-REQ-001 | The public dashboard shall provide access to site guides, shared plans, tools and classroom demonstrations without owner credentials. | Visitors can reach the public activities on their own. | An instructor needs to share material with a class. |
| DS-REQ-002 | DiveSlate shall restrict the private workspace to its owner. | Only the owner can use the private library, history and original media. | A class may share the public site or see a screen. |
| DS-REQ-003 | DiveSlate shall exclude private workspace data and derivatives from public outputs. | Published files, links and audience views carry only material intended for that audience. | Hidden downloads, caches or late speech can reveal as much as the visible page. |
| DS-REQ-004 | DiveSlate shall support the same in-scope user tasks on phones and desktops. | A smaller screen still offers the full task. | The same instructor may prepare at a desk and teach from a phone. |
| DS-REQ-005 | DiveSlate shall use a dark theme across all product views. | Public and private views share the dive-dark presentation. | A bright transition can interrupt a class or make labels difficult to follow. |
| DS-REQ-006 | Each data graph shall support interactive rotation in three dimensions by touch and pointer drag. | Turn the graph on a phone or with a mouse. | A diver wants to inspect relationships hidden at a single angle. |
| DS-REQ-010 | DiveSlate shall let a visitor select Juniper Breaks, Blue Hole or Trinidad Lake for planning. | Choose any of the three sites from one place. | A location choice must carry through into the plan. |
| DS-REQ-011 | An organizer shall be able to share a reviewed plan that opens the intended outing at the correct site for its recipient. | Prepare a plan, preview it, then give a guest a link to that outing. | A previous visit could otherwise replace the correct meeting. |
| DS-REQ-012 | DiveSlate shall provide an interactive 3D view of each selected site. | Explore each location in three dimensions. | A guest wants to recognize the place and inspect its features. |
| DS-REQ-013 | The site planners shall offer a common way to follow a guided visit, explore independently or read the plan. | Skills learned at one site carry to the other two. | Different places should feel familiar to returning visitors. |
| DS-REQ-014 | DiveSlate shall allow a maintainer to add a site without changing the behavior of existing sites. | A fourth location can join the catalog without breaking the first three. | More lakes and reservoirs are expected. |
| DS-REQ-015 | A guide shall be able to resume an interrupted pre-dive or post-dive briefing at the same passage for the unchanged outing at each of the three original sites. | Pick up the thought after a question, even with a different text size. | The guide must be able to attend to the group without losing a reminder or reading from the wrong dive. |
| DS-REQ-020 | One DiveSlate repository shall contain the application code for all product modes. | One checkout contains the software. Private content stays separate. | Keeping one codebase makes shared improvements possible. |
| DS-REQ-021 | Each common dive calculation shall use one implementation across its callers. | A tool and a lesson apply the same rule given the same inputs. | Copies can drift, particularly at sites with different surface pressures. |
| DS-REQ-022 | Equivalent interface controls shall use shared components across modes. | The same action works the same way in different tools. | Duplicated controls make fixes easy to miss. |
| DS-REQ-023 | The repository shall support opening DiveSlate as a Codex project for questions and further development. | A contributor can learn how a feature works and find how to change it. | Work must be understandable outside the original conversation. |
| DS-REQ-030 | DiveSlate shall offer interactive classroom demonstrations of gas laws, maximum operating depth, oxygen partial pressure and equalization. | An instructor can change a condition and show the effect. | Students need to see what changes as well as hear an explanation. |
| DS-REQ-031 | The regulator demonstration shall let a learner separate and inspect the parts of the first and second stages in 3D. | Pull the regulator apart on screen and see what each stage does. | A moving cutaway can reveal a mechanism hidden inside the housing. |
| DS-REQ-032 | The instructor shall be able to use authorized footage as source material for an interactive lesson. | A clip can inform a lesson without publishing the original. | Existing training videos can make an abstract idea recognizable. |
| DS-REQ-033 | The instructor shall be able to present an authorized PEG in sequence with forward and backward navigation. | Step through a lesson at the pace of the class. | A live class needs a stable place to pause or review a point. |
| DS-REQ-034 | The instructor shall be able to open a supplemental illustration or experiment from a PEG and resume the same page. | Show a demonstration without losing your place in the lesson. | Changing tabs during a question can expose private material or interrupt the class. |
| DS-REQ-040 | The private library shall ingest the owner’s authorized SSI teaching sources across all applicable programs, including ITC. | The collection covers instructor and student materials, standards, PEGs and other applicable sources. | An answer may depend on more than one publication. |
| DS-REQ-041 | The private `ssi-oracle` Codex skill shall answer teaching questions from the authorized reference collection. | Ask in Codex and check the answer against the material used for teaching. | A plausible answer from general knowledge can misstate a training rule. |
| DS-REQ-042 | Each substantive answer claim shall cite every source that supports it in the reviewed evidence set. | The instructor can trace each statement to the supporting passages. | A list of titles alone does not establish which source supports which claim. |
| DS-REQ-043<br>Proposed | Flag missing, conflicting or outdated evidence before presenting an unresolved point as settled. | The instructor can see when the collection cannot resolve the question. | A confident answer could conceal a gap in coverage. |
| DS-REQ-050 | The owner shall be able to select any dive in an imported Shearwater collection for private review. | Every imported dive is reachable. | A missing record could hide the dive the owner wants to inspect. |
| DS-REQ-051 | The private 3D viewer shall expose every available data field for the selected dive with its recorded meaning. | Inspect each recorded channel or detail, including which fields have no verified interpretation. | A polished display should preserve what the computer actually recorded. |
| DS-REQ-052<br>Proposed | Keep the original sample clock and distinguish gaps from measured zero. | A gap stays visible at its recorded moment. | Stretching a series to a summary duration can misalign readings and video. |
| DS-REQ-060 | The toolbox shall estimate a student’s starting ballast for a stated equipment and water context. | The instructor can see a starting estimate and what it assumes. | A generic number can hide an equipment mismatch. |
| DS-REQ-061 | The toolbox shall calculate surface air consumption for a specified dive interval. | The diver can see the rate and the units used. | A cylinder pressure rate and a gas volume rate describe different quantities. |
| DS-REQ-062 | The toolbox shall calculate the oxygen fraction corresponding to a selected partial pressure at the target depth. | Compare an enriched air nitrox mix with the stated conditions. | A diver needs to understand how a change in depth affects the calculation. |
| DS-REQ-063 | The toolbox shall calculate oxygen partial pressure for the specified mix and ambient pressure. | Inspect the oxygen partial pressure under the stated conditions. | A diver needs to connect gas composition to absolute pressure. |
| DS-REQ-064 | The toolbox shall calculate maximum operating depth for a specified oxygen fraction and oxygen partial pressure limit in the chosen conditions. | Change the mix or limit and see the effect on depth. | A depth depends on the chosen limit and the pressure context. |
| DS-REQ-065 | The toolbox shall provide a narcosis estimate with its model assumptions visible. | The number describes a model under explicit assumptions. | A diver could mistake a model for a prediction of individual impairment. |
| DS-REQ-070 | The toolbox shall estimate no-decompression limits for a supported profile. | The diver can inspect a modelled limit and its context. | A displayed time depends on prior exposure and the model settings. |
| DS-REQ-071<br>Study | Establish a validated Bühlmann 16-compartment technical decompression planning capability. | The intended output is a technical dive plan, including required stops. | Correct tissue arithmetic alone cannot establish the fitness of a schedule. |
| DS-REQ-072<br>Study | Evaluate the wait before a group drives to higher altitude after diving. | Compare time out of the water and the pressure changes along the actual drive. | Two roads to one campsite may cross different elevations. Divers can have different exposure histories. |
| DS-REQ-080 | The owner shall be able to see upcoming classes they teach or participate in, with the role supported by each source. | See when to attend and what the source says about your role. | An invitation, a teaching assignment and a confirmed response mean different things. |
| DS-REQ-081 | The owner shall be able to view the authorized roster for an assigned class. | See who is booked and how many places are taken, when supported by the source. | A shared class name can conceal different sessions. |
| DS-REQ-082 | The schedule shall show the latest available class status with its source and observation time. | Check whether the provider still lists the class and how fresh that evidence is. | Open registration or an empty roster alone cannot say whether a class will run. |

### Reading the scope

All six workstreams belong to this product. A **Study** retains the requested capability while the conditions for operational acceptance are unresolved. A **Proposed** row records a safeguard under discussion. Review each [case and result](VERIFICATION.md) before relying on a capability.

A public output is accessible to a visitor, a link recipient or the audience of a public lesson. A private workspace holds the owner’s originals, source indexes, queries, notes and personal dive data. An instructor may present specifically authorized pages to a class without publishing the deck. A PEG is a teaching presentation supplied for use with a course. ITC includes instructor training materials. The exact source list and permitted uses must be checked.

The graph requirement covers data plots. A 3D view of a series can use time, depth and another measured quantity. Geographical position requires its own evidence. The dark theme and interaction examples are described in [voice and interaction](VOICE.md).

## History

| Revision | Affected ID | Previous wording | Change and reason | Source |
| --- | --- | --- | --- | --- |

This is the first specification for an empty repository. It had no earlier requirement IDs or retired items. The existing planners have separate histories. Their cases supply comparison evidence, with no automatic transfer of acceptance.
