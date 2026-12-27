# DiveSlate model notes

**For comparison, classroom use and software review.** DiveSlate has no operational validation for decompression, breathing-gas selection, weighting or travel after diving. No altitude output identifies a safe departure. Consult qualified training, appropriate dive-planning tools, real measurements and professional guidance for actual dives. A simulated profile is not a record of what an individual did.

## Reproduce a result

From the project root with Node 22 or newer, list commands and pipe an invented example to the calculator.

```sh
node tools/calculate.cjs --list
node tools/calculate.cjs --example oxygen | node tools/calculate.cjs oxygen --human
node tools/calculate.cjs --example plan | node tools/calculate.cjs plan
node tools/calculate.cjs --example road | node tools/calculate.cjs road
```

The [local CLI](../tools/calculate.cjs) reads one JSON object on standard input. With no `--human` it returns JSON with success, units, scope, warnings and result. An unrecognized argument, invalid quantity or unsupported combination fails with a nonzero exit and no result. Use `--example` with any listed tool for input shape. Keep any personal inputs and redirected output outside the checkout. Canonical units stay fixed when changing browser display units. The interface rounds outputs for legibility. Tests compare the unrounded calculation, the displayed precision and the error state separately.

## Pressure, gas and equipment

| Quantity | Meaning and method | Limits and reference |
| --- | --- | --- |
| Pressure | Absolute bar equals station bar plus depth in metres times density in kg/m³ times 9.80665 divided by 100,000. One standard atmosphere is 1.01325 bar. Water-only pressure excludes the atmosphere. | A weather service's sea-level correction cannot replace local station pressure. See [NWS pressure definitions](https://www.weather.gov/bou/pressure_definitions). Site presets are illustrative. |
| Oxygen | Dry gas ppO₂ in ATA equals oxygen fraction times absolute pressure in bar divided by 1.01325. For MOD solve for depth at the selected limit. Floor whole units in their own system. For a target mix, divide the limit by ambient ATA. Check a candidate integer again in the forward pressure formula. The comparison allows eight binary64 machine epsilons relative to the larger pressure. Below 21% there is no air or enriched-air answer. Beyond 150 m, a theoretical MOD has no whole-depth output. | A target above 100% is infeasible. A lower-bound oxygen screen of 0.16 ATA and comparisons at 1.40 and 1.60 ATA are prompts for review only. No CNS, OTU or full toxicity evaluation is performed. See [DAN on breathing gases](https://dan.org/alert-diver/article/breathing-gases/) and [physiological monitoring](https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2024.1517361/full). |
| EAD and END | At the same site match nitrogen pressure to air at 79% nitrogen. For the alternative narcotic-gas model count all oxygen and nitrogen and omit helium. Helium-free mixes then have END equal to actual depth. | A negative equivalent depth has no matching underwater depth. These conventions do not predict a person’s cognitive performance. See [GUE standards §2.2](https://www.gue.com/files/Standards_and_Procedures/GUE-Standards-v10.4.pdf#page=13) and [equivalent air depth](https://search.r-project.org/CRAN/refmans/scuba/html/END.html). |
| Sealed volume, temperature and gas density | Use the absolute pressure and Kelvin temperature ratios for fixed gas quantity. For ideal dry density use the weighted molar mass of O₂, He and the balance as N₂ and the universal gas constant. | No real-gas correction or water vapor for a dry blend. No cylinder-filling prediction. See [NASA’s ideal gas equation](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/equation-of-state-ideal-gas-2/). |
| Consumption | Pressure SAC equals gauge drop per minute divided by the time-mean ambient ATA. Multiply by the cylinder's 1 atm free-gas litres per bar to get volume rate. Internal water litres give this coefficient when divided by 1.01325. Rated gas volume uses a linear ratio to rated gauge pressure. | Rates are referenced to 1 atm. One ft³ is 28.316846592 L and 1 psi is 0.06894757293168 bar. Use the same supply and interval. See [DAN on air consumption](https://dan.org/alert-diver/article/estimating-your-air-consumption/). |
| Shared gas | Multiply the entered per-diver breathing rate by the number of divers and integrate mean absolute pressure in ATA over each linear leg. The shared supply covers only the response, travel and chosen pause. | No reserve policy, unexpected delay, equipment failure, real-gas correction, required decompression or overhead-environment allowance follows from this calculation. See [DAN Southern Africa on gas planning](https://www.dansa.org/blog/2022/12/04/let-s-talk-about-gas-planning). |
| Weighting | Single AL80 reference. The [starting table](../planners/shared/src/estimates.js) uses unladen body mass and exposure suit. Optional saltwater additions follow the published 100–217 lb whole-pound bands. A separate calculation gives the change in buoyant force for fixed displaced volume at two water densities. | [Alberta Underwater Council’s diver safety guide](https://www.albertaunderwatercouncil.com/diver-safety) and [DAN on weighting](https://dan.org/alert-diver/article/weight-up/). The inherited 6 mm wetsuit and lightly insulated shell allowances lack their own row in this table. Check weighting with qualified help in controlled shallow water with the actual kit. |

The [pressure core](../planners/shared/src/gas.js), [cylinder conventions](../planners/shared/src/profile.js) and [toolbox](../planners/shared/src/toolbox.js) serve site examples, the dashboard and teaching demonstrations. Original site scenarios retain their own constraints. Never infer site geometry from a calculation or use a site preset as a current reading.

### The regulator demonstration

The [cutaway](../web/ui/regulator.js) follows a piston first stage and a downstream demand valve. On inhalation, the drop in pressure at the mouthpiece lets ambient water pressure move the diaphragm and lever. The inlet opens. Demand at the hose lets the first stage replenish it. On exhalation, the inlet closes and a separate valve lets bubbles escape. Compare the two reductions and the exhaust path with [DAN’s explanation of regulator operation](https://dan.org/alert-diver/article/breathe-in-breathe-out/).

The hose label adds 9.5 bar to the surrounding pressure as an illustration. It describes a steady state. The timing, clearances, sizes and moving gas markers make the sequence visible. Do not infer service settings, disassembly order or performance at depth from this drawing.

## Exposure and schedule studies

The [exposure engine](../planners/shared/src/exposure.js) uses open-circuit ZH-L16C with 16 N₂ and 16 He tensions. The first half-time pair is 4.0 and 1.51 min. It uses alveolar vapor pressure of 0.0627 bar and the [shared Schreiner solution](../planners/shared/src/nitrogen.js) for a linear pressure change or hold with one fixed mixture. It weights the two gas coefficients by the compartment’s current inert-gas pressures. For total tension T, gradient factor f and blended coefficients a and b, the model’s required ambient pressure is `(T − f a) / (1 − f + f / b)`. The largest requirement controls the ceiling. Margin is actual ambient minus required ambient pressure. Gradient factors enter as percentages. Stored factors are fractions.

Equilibrium initializes air at 0.7902 inert fraction for the technical study. The earlier site nitrogen demonstrations retain 0.79. An explicitly entered 21% O₂ underwater gas has 79% inert gas. An unmeasured or absent history cannot be reconstructed from depth alone. The user may study an equilibrium start or carry forward a complete model state. A new pressure requires a timed leg. Any missing compartment stops the calculation.

The [scheduler](../planners/shared/src/planning.js) uses the following policy.

1. Elapsed bottom time includes descent. Optional additional levels are successively shallower and use the bottom gas. Gas changes are instantaneous. A descent travel mix is separate from ascent switches.
2. A no-stop test projects a direct ascent on the last level gas at the entered ascent rate and high GF. The nitrogen-only check also compares the analytic interior extrema. For helium the interior is sampled at intervals up to three seconds. The square-profile query reports the last whole minute preceding the first failed comparison. A capped search gives no inferred limit. The lab opens the first failed time, or the search ceiling when no failure was found. In a direct ascent the last hold stays at GF low. A separate event at departure changes to GF high. An arrival that already fails the ascent check has no positive hold to transfer.
3. When a direct ascent fails, ascend to the deeper of the next switch or the low-GF ceiling rounded to the next deeper 3 m grid line, and reevaluate. Starting at the first stop, interpolate GF by depth toward high GF at the surface. At each stop, use at least one whole minute. Test the departure tissues against the next pressure and GF before modeling the ascent transit. Switches use exact 3 m grid depths. The 6 m setting skips the 3 m stop only when the sequence reaches 6 m. If the first modeled stop is at 3 m, that remains the sole stop and the result explains why.
4. Audit the ascent by replay. A sampled ceiling crossing withholds the table. Sampling does not prove continuous compliance. A synthetic mixed-gas stop in [DS-F38](engineering/VERIFICATION.md#findings-and-gaps) crosses the modeled limit between two positive samples. A computed schedule does not establish suitable gases, oxygen exposure, actual equipment, decompression risk or a usable contingency plan.

See [DecoTengu’s model reference](https://wrobell.dcmod.org/decotengu/_modules/decotengu/model.html) and [schedule policy](https://wrobell.dcmod.org/decotengu/_modules/decotengu/engine.html). Matching a differently configured computer is outside the evidence here.

### Numerical comparison

[Independent comparator driver](../tests/validate_model.py) uses the separately installed [DecoTengu 0.14.1](https://pypi.org/project/decotengu/0.14.1/) with the C model explicitly selected. The default engine model differs. Use an isolated environment containing this pinned package and run `python3 -B tests/validate_model.py --full`. The [Node adapter](../tests/model-comparison.cjs) supplies production states at reference event times. The normal [regression suite](../tests/physics.test.cjs) needs no Python comparator.

On the repeat integration run, 1,812 synthetic schedules had identical stationary depth and minute pairs, and runtime agreed within 10⁻⁸ min. The run also compared 240 seeded mixed histories. Across 30,288 state samples it checked 969,216 tissue pressures and 484,608 individual compartment limits. The largest absolute pressure difference was below 10⁻¹² bar, against a 10⁻⁸ bar criterion. The reference grid includes 0.09985 bar/m and the stated fresh and salt densities. It covers selected site pressures, depths, times, gases, switch patterns, gradient factors and rates. It does not cover every possible combination. In particular, the multilevel editor, individual prior acclimatization, travel-gas choices and route decisions require separate evidence. No human, field or clinical validation follows.

The comparator gives DiveSlate reference times only. It checks DiveSlate’s own gradient factor at all 23,328 schedule events to 10⁻¹⁰ absolute and each individual compartment limit at the resulting setting. An earlier harness used the reference factor to compute limits and missed a premature change on direct ascents. The revised small run detected the problem in 14 cases on the original implementation. The corrected full run had no discrepancies within the declared tolerances. Its replay sampled 9,030,628 points across the ascent checks and other phases. These results cover numerical behavior on this matrix only.

## Travel after diving

Editing the origin site or pressure requires a fresh route check. A group has one starting station. The lowest sampled pressure margin and the highest sampled gradient factor can occur for different people and at different points along the way. Compare each with its own time and diver.

The [road study](../planners/shared/src/road.js) compares a shared drive at different delays. Start each diver at their own surfacing state with their own elapsed surface interval. Model a common additional delay on air, then every timed road leg. Use either absolute pressure readings or a standard atmospheric estimate anchored at the starting station. For elevation h in metres the weather-free pressure ratio to sea level is `(1 − 0.0065 h / 288.15)^5.25588`. See [standard atmosphere equations](https://eng.libretexts.org/Bookshelves/Aerospace_Engineering/Fundamentals_of_Aerospace_Engineering_%28Arnedo%29/02%253A_Generalities/2.03%253A_Standard_atmosphere/2.3.03%253A_ISA_equations).

Pressure changes linearly between entered points. Higher intermediate passes and travel time to them matter. Compare the minimum modeled margin and maximum tissue GF for each person at departure and through every leg, including intermediate samples at most 15 seconds apart. The worst sampled point can be departure even if subsequent routes differ. Enter the whole route and earlier exposures. Weather, missed peaks, activity, medical factors, time after arrival and individual susceptibility can change risk. A positive sampled margin does not establish a safe time to leave. See [DAN on diving at altitude](https://dan.org/alert-diver/article/diving-at-altitude/) and [factors contributing to decompression stress](https://world.dan.org/health-medicine/health-resource/dive-medical-reference-books/decompression-sickness/contributing-factors/).

## Light and balance in class

These are prediction exercises. Make a choice, reveal the result and change just one control. A camera move changes the viewpoint. Only the experiment controls change the measurement. [Check the examples](../tests/optics.test.cjs) against the [light](../web/core/optics.js) and [balance](../web/core/trim.js) functions.

### Two ways to look through the surface

[Snell’s law](https://openstax.org/books/university-physics-volume-3/pages/1-3-refraction) relates the directions on either side of a flat surface. Set the indices of refraction to 1 in air and 4/3 in water. Measure both angles from the vertical line perpendicular to the surface. The sine of the angle in air is 4/3 times the sine of the angle in water. The models leave out waves, mask glass and wavelength dependence.

- **Looking up** — The limiting ray travels along the surface on the air side. In water it makes an angle of arcsin(3/4), about 48.6°. The [sky window](https://wp.optics.arizona.edu/oscoutreach/snells-window/) spans twice that angle. Moving deeper increases the circle’s radius at the surface by about 1.134 m for each metre of depth. Beyond the rim the scene shows [total internal reflection](https://openstax.org/books/university-physics-volume-3/pages/1-4-total-internal-reflection). Partial reflection can also occur inside the circle. The illustration does not calculate reflected power.
- **Looking down** — A shell stays 4 m below the water. Extend the ray in air backward until it crosses the vertical through the shell. Near a straight-down view, the [apparent depth](https://openstax.org/books/university-physics-volume-3/pages/2-3-images-formed-by-refraction) approaches 3 m. At 30° in water the ray exits at about 41.81° in air. The crossing depth for that ray is `4 × tan(30°) / tan(41.81°)`, about 2.58 m. Different rays can cross at different depths. A single vertical line cannot establish an image location. At zero degrees a second, white ray leaves the same pearl at 8° to reach a different viewpoint. Its dashed continuation crosses at about 2.977 m. As the angle decreases, the crossing approaches the 3 m limit.

### The lamp and the return path

For each wavelength use `exp(−a × L)`. The water path L in metres includes both the lamp-to-panel and panel-to-eye distances. The white target point above the panel returns a unit fraction in the comparison. The three shapes are indicators. Their reference strips keep the initial brightness. The absorption coefficients a at 650, 550 and 450 nm are 0.340, 0.0565 and 0.00922 per metre from [NASA’s corrected Table 1.1, page 3](https://oceandata.sci.gsfc.nasa.gov/files/resources/docs/technical/volivch1err1.pdf#page=3). With 3 m out and 2 m back the fractions remaining are about 18.27%, 75.39% and 95.49%. Moving the lamp closer shortens only one part of the journey.

This isolates absorption in pure water. It excludes scattering, beam spread, the panel’s actual reflectance and the eye’s response. The three illustrated bands cannot predict visibility or color in a particular lake.

### A carrier that can tip without sinking

The sealed demonstration rig has a total mass of 10 kg. It stays submerged. Moving the weight inside the case leaves displacement unchanged. Its lift and weight are equal and vertical. Moving the 2 kg slider through 10 cm moves the combined center of gravity 2 cm toward the same end. The initial turning moment at level is `10 × 9.80665 × 0.02`, about 1.96 N·m. With the center of gravity 8 cm below the center of buoyancy in the level body, the loaded end settles about 14.04° down. At that point the [two forces line up](https://cns.gatech.edu/~predrag/GTcourses/PHYS-4421-04/lautrup/book/buoyancy.pdf).

The drawing is schematic. Only the specified distances enter the calculation. With a 1 cm move the center shifts just 2 mm and the lower end tips about 1.43°. Check the reading when the force lines are too close to see separately. The animation rotates about the mass center. For clarity it holds rotational inertia at 0.68 kg·m² and uses a damping torque of 5.4 N·m per radian per second. The motion is illustrative. The model cannot set a diver’s ballast, place weights on a person or predict how fast someone will settle.

Return to the [verification record](engineering/VERIFICATION.md).
