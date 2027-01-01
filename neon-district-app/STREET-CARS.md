# Street cars and driver instruments

The civilian street fleet now uses six original bodies, including the parked
cars players can take. Each has two paint finishes, its own proportions and
different acceleration, steering and maximum speed.

| Model | Character | Maximum speed |
| --- | --- | --- |
| Sable K2 | Low coupe, rear wing and louvered deck | 98 MPH |
| Mica 3 | Short, upright city hatchback | 72 MPH |
| Regent 8 | Long sedan with a separate trunk | 87 MPH |
| Morrow TC | Ochre city taxi with checker trim and a roof lamp | 76 MPH |
| Tender C6 | Tall cargo van with panels and a roof rack | 65 MPH |
| Forge U4 | Utility pickup with an open bed and rails | 74 MPH |

These are gameplay caps, rounded from metres per second. Handling remains an
arcade model with collision sweeps, braking and recoverable police contact.
There is no simulated transmission, suspension or deformable bodywork.

![Sable K2 in the actual game](previews/street-cars/sable-street.png)
![Tender C6 cargo van](previews/street-cars/tender-street.png)
![Forge U4 pickup](previews/street-cars/forge-street.png)

Other actual game captures: [Mica](previews/street-cars/mica-street.png),
[Regent](previews/street-cars/regent-street.png) and
[Morrow](previews/street-cars/morrow-street.png).

## Driver and camera

The old seated avatar extended above the car roof. Its new scale and seat
position fit below each model's cabin ceiling. The opaque roof, separate glass
panes, seats and dashboard provide a physical interior. C switches between
cockpit and chase view. The driver is hidden in cockpit view and whenever an
obstructed chase camera gets too close to the cabin.

The cockpit camera sits behind the windshield at the driver's seat. Existing
camera smoothing, wall clearance, vehicle-location culling and motorcycle
rider placement remain in use.

![Chase view and lower-left instruments](previews/street-cars/sable-chase.png)
![Regent cockpit view](previews/street-cars/regent-cockpit.png)

## Instruments

The central vehicle strip becomes a compact lower-left instrument panel, with
an analog 0–160 MPH dial, digital speed, fuel needle, trip miles and body condition.
It also shows the vehicle name, camera mode and low-fuel/damage warnings.
Motorcycles retain their boost meter. The panel shrinks on shorter windows;
the minimap stays at the right and the driving view's center remains clear.
On-foot equipment and vitals return when the player exits or recovers.

Speed uses the actual simulation value multiplied by `3600 / 1609.344`;
the old inflated KM/H multiplier is removed. Reverse shows positive speed with
an R indicator. D/R/N/P indicate direction, neutral and the stationary parking
brake, rather than pretending to simulate individual gears. Trip distance sums
actual displacement and resets on entry. W accelerates, S brakes/reverses,
A/D steer, Space brakes, C changes view and E interacts/exits.

## Rendering bounds

The models are authored in `src/street-cars.js`, with dimensions and tuning in
`src/street-car-designs.mjs`. They reuse 12 geometry kits: six designs at two
detail levels. The new kits share 18 materials and 62 geometries. Each base
model uses six draws, excluding the existing alarm and driver; distant models
have 900–1,020 triangles, and the geometry
check caps each detailed model below 6,500 triangles. Paint changes reuse the
same geometry. No texture download or dynamic light is added.

Detailed wheels roll and steer. Parked wheels stop uploading matrices, hidden
cars stop model updates, and distant wheels use a static pose. Driven cars
retain their detailed model. Geometry is retained across LOD transitions.
The SVG instrument dial is created once; readings update at most 12.5 times
per simulation second, with cached text. Pausing stops those updates.

## Acceptance

Four geometry/readout unit cases cover unique finite bodies, shared resources,
LOD reuse, stopped/hidden wheel updates, exact MPH conversion, reverse, trip
distance and warning thresholds. Four local Chromium browser cases pass on
WebGPU and forced WebGL: all six real entry/camera/recovery flows, driver
clearance below the roof, visible rendered bodies, acceleration/braking/reverse,
and HUD placement at 1280×800, 1024×768, 800×600 and 640×480.

Captures above come from the game, using the inspection fixture to place each
car on a clear street. They are not concept art. This verifies the available
local hardware; hosted compatibility results are reported separately in CI.

Seventeen related unit cases and twenty local browser cases pass in total for
this change. The sixteen existing browser regressions cover sustained car and
motorcycle drives beyond the original streaming block, parking/re-entry,
quality changes, police blocking/PIT/interception/search and fatal/nonfatal
wreck recovery. Both rendering backends are included.

Production build and typecheck pass; lint retains the existing unrelated
`PortfolioTransactions.tsx` warning. The refreshed standalone archive passes
its Chromium smoke check, including six model IDs, driver clearance, actual
MPH, movement, metro travel, combat, broadcasts, recovery and underground
purchasing. Localhost port 3817 serves the rebuilt HTML and instrument CSS.
