# Ground police pursuits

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
receive containment positions with braking clearance. This extends the existing
warrant pursuit rather than adding a separate arrest or detention sequence.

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

The controller adds no meshes, textures, particles or dynamic lights. A cached
road graph, spatial collision lookup and a maximum of three assigned units bound
the work. Existing sirens, light bars, warrant UI and minimap markers are reused.
This is a lightweight driving/impulse model, with a maximum cruiser speed of
49 world units per second. Street pursuit uses ground-level roads; the existing
aerial patrol controller remains separate.

Eight targeted unit checks cover acceleration, PIT setup/contact/cooldown,
motorcycle tactics, collision margins, routing around buildings, last-seen
search, close-range continuity, headway and frame-rate variation. Eight browser
cases exercise near-player rendering, quality/pause, interior entry, expired
wreck timers, sustained blocking contact, car PITs and motorcycle interception on local WebGPU and forced
WebGL. They record actual position/render traces, verify no position reset and
check geometry reuse. Existing driving and FLATLINED recovery suites are also
run. Local results are from macOS Chromium; hosted compatibility runs remain
separate.
