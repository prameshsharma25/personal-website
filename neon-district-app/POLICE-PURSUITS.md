# Ground police pursuits and baton response

Cruisers retain their actual position when they close on the courier. Previously,
entering the seven-metre range switched a pursuing car to standby; its next
traffic update could restore an old lane coordinate elsewhere in the city.
Destroyed vehicles were also hidden by the regular visibility update.

The existing six cruisers now supply up to three assigned pursuit units, depending
on warrant heat. They accelerate, brake, turn and navigate connected road
intersections. Solid buildings constrain their swept hulls; local vehicle
queries provide headway and clearance for passing. A failed maneuver can brake,
reverse and replan while retaining the same vehicle and world position.

![Actual car PIT contact in WebGPU](previews/police/pit.png)

The lead unit can match a car's speed, approach its rear quarter and attempt
a side contact when alignment, speed and road clearance permit. Hull contact
produces a short yaw/slip impulse and speed loss. The player retains steering
and braking; grip returns gradually. Cooldowns prevent one sustained overlap
from repeatedly applying spin or damage. Occupied parked cars report their
actual velocity for this calculation. Continuous inward motion is constrained
separately from impact cooldowns, so holding the accelerator against a blocking
cruiser cannot drive through its hull. This also applies while reversing.

Supporting units try to pass and move ahead for a rolling block. Motorcycles
receive interception/rolling-block tactics. Pedestrians and stopped targets
receive containment positions with braking clearance.

Each of the six cruisers has one persistent uniformed officer. Up to three
crews can respond at once. Within 14 metres of an observed pedestrian or nearly
stopped vehicle, the cruiser brakes to a stop. A clear side door opens and the
officer steps out, closes it, and approaches on foot. Doors stay closed during
a high-speed chase. Buildings, vehicle hulls and other officers constrain foot
movement; a bounded local route search handles detours. If traffic blocks the
original door on return, the officer walks to the other clear door.

The cruiser remains parked until its officer walks back and finishes boarding.
A fleeing vehicle, cleared warrant or lost observation sends the officer back.
The same vehicle then resumes the road pursuit or patrol. Rooftop and interior
coordinates cannot trigger a ground-level baton attack. Downed officers do not
reappear nearby; offscreen recovery also requires a cleared warrant. Street
officers resume patrol by walking, without snapping to a route coordinate.

![Officer stepping out through the open cruiser door](previews/police/officer-exiting.png)

Police carry a visible steel baton with a rubber grip, both on patrol and in
combat. Its three one-handed attacks have readable windup and recovery, shorter
reach than the katana, and distinct blunt impact sounds. The existing swept
weapon-contact simulation handles baton/katana clashes, held blocks, timed
parries, counters and guard breaks in either direction. Damage requires contact;
the former distance-based police damage tick is removed. Vehicle hulls block
weapon strikes, and occupants cannot take baton damage through the cabin.

Equip the katana with **3**; hold **right mouse / Q** to guard. Raise it just
before contact to parry, then release and attack with **left mouse / X** to
counter. These controls retain their existing remapping. Police use the same
guard and attack rules, with at most three simultaneous AI attackers. Nearby
hostile armed characters take priority over spectators in the combat budget.

![Katana guard meeting an officer's baton](previews/police/baton-guard.png)

This extends the single-player warrant system. Arrests, forced vehicle
extraction, squad commands and ragdoll door entry are not implemented; entry
and exit use a short authored body/door transition.

![Cruisers intercepting a motorcycle](previews/police/intercept.png)

Dispatch shares observed positions. Once sight is lost, cruisers approach the
last observation. Entering an interior cannot reveal its local coordinates to
the chase controller. When the warrant clears, managed cruisers use road
waypoints for patrol; they remain excluded from the old looping traffic system.

Active pursuit units remain visible beyond ordinary background-actor distance.
Wrecks remain at the collision location while nearby. Replacement waits until
both the wreck and its recovery location are out of range, including after the
existing recovery timer expires. Pause and graphics-quality changes preserve
the chase state.

The driving controller uses a cached road graph, spatial collision lookup and a
maximum of three assigned units. The six officer models, hinged doors and duty
batons are allocated once; combat reuses the existing 13 presentation slots.
Foot route searches are capped at 224 nodes and cached for 0.8 seconds. Batons
and doors use shared geometry/materials, without new textures or dynamic lights.
Original procedural baton effects share the existing ten-voice audio pool.
Existing sirens, light bars, warrant UI and minimap markers are reused.
This is a lightweight driving/impulse model, with a maximum cruiser speed of
49 world units per second. Street pursuit uses ground-level roads; the existing
aerial patrol controller remains separate.

A short 1280×800 Performance-mode comparison in the same Lower Grid view retains
201 draws and a 16.7 ms median frame interval on both local WebGPU and WebGL.
Resident scene resources grow by 24 geometries and five materials for the crew
equipment and cabin detail. Deploying, fighting and reboarding preserves the
geometry inventory. The timing comparison is a two-second street sample;
it does not measure sustained multi-unit pursuit on other hardware.

Targeted unit checks cover acceleration, PIT setup/contact/cooldown,
motorcycle tactics, collision margins, routing around buildings, last-seen
search, close-range continuity, headway and frame-rate variation. Eight browser
cases exercise near-player rendering, quality/pause, interior entry, expired
wreck timers, sustained blocking contact, car PITs and motorcycle interception
on local WebGPU and forced WebGL. They record actual position/render traces,
verify no position reset and
check geometry reuse. Eleven additional unit cases cover crew transitions,
obstructed/alternate doors, lost observation, bounded foot navigation, vehicle
overlap recovery, baton reach/contact, all three directional blocks/parries,
clashes, guard breaks and
finite procedural audio. Six new browser cases cover visible exit, native guard
and counter inputs, pause/quality continuity, real driving/braking, fleeing and
boarding the same cruiser on WebGPU and forced WebGL. Existing katana and
vehicle-pursuit suites are also run. Local results are from macOS Chromium;
hosted compatibility runs remain separate.
