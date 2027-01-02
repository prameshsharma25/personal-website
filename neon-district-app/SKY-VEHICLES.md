# Skyline vehicle design

![VEILRUN aerial vehicles](docs/sky-vehicles.png)

Four original silhouettes replace the flying cuboids:

- **Kestrel S4:** low-roof civilian coupe with a long hood and tapered tail.
- **Morrow City Cab:** taller passenger cabin, warm paint and an illuminated roof sign.
- **Haul H6:** high cargo enclosure, solid side panels and roof ventilation.
- **Aegis P4:** police interceptor with a dark belt stripe, AIR SUPPORT markings,
  stabilizing fins, red/blue lightbar and a recessed searchlight housing.

Each has shaped body sections, a dark lower chassis, framed windscreen and side
glass, mirrors, door handles/seams, wipers, recessed headlights, rear lamps and
heat exchangers. Aerial models add four ducted lift fans on short pylons, rotating
blades, intake lips, downward outlets and red/green navigation lamps. The police
search cone starts at its lamp, including during its idle sweep.

![Battery cases, bracing and lift-fan outlets seen from the street](docs/sky-vehicles-underside.png)

The underside includes separate battery housings, structural rails, cooling ribs,
power conduits, folded landing skids and outlet grilles, so the common street
view has mechanical detail rather than an empty slab.

The existing nine civilian aircraft and four patrols use these kits. Civilian
noses now face their direction of travel; the old models moved sideways.
Vertical cruise movement is restrained to 12 cm. This is a visual revision;
civilian sky lanes retain their existing autonomous loop simulation, and police
retain their acceleration, banking, climbing, pursuit and search flight model.

The 64 elevated-road vehicles share the body kit with wheeled running gear.
Their lengths still follow the traffic simulation, and brake lamps retain their
queue/yield response. Ground-level player cars and motorcycles are separate.

## Rendering

Editable mesh construction is in `src/sky-vehicles.js`. It uses tapered hull
sections and batched geometry, with shared meshes/materials across the fleet.
There are no downloaded car assets, extra vehicle lights, shadow maps or animated
textures. A single immutable atlas supplies the model and police markings.

Near aerial cars use six batches, including one instanced draw for their four
fans; police add two independently flashing beacon meshes. Distant models use
four batches and omit small trim, decals and moving fans. Wheels are baked into
the road model, which uses five batches nearby and four at distance. LOD changes
select existing geometry with hysteresis; they never build new meshes. The Low,
Balanced and High transition centers are 105, 145 and 190 metres respectively.
Existing distance/interior visibility controls remain active.

The final near aircraft have 3,348–3,608 triangles including all four fan
instances and police beacons. Distant aircraft have 528 triangles, or 552 for
police. Repeated LOD changes leave the geometry inventory unchanged.

## Verification

The vehicle render fixture draws the actual production meshes from above and
below using both WebGPU and forced WebGL. It checks rendered foreground pixels,
bounded geometry/draw counts and resource identity across repeated LOD changes.
Full-city checks cover fleet sizes, correct civilian heading, district traversal
and stable geometry. Existing highway, patrol/searchlight and grapple regressions
exercise the movement systems around the revised vehicles.

Locally, 27 related unit checks and 17 distinct browser cases passed, including
the four new vehicle cases, patrol/grapple and highway regressions, delivery
guidance, and automatic WebGL fallback. The final geometry revision was checked
again on both renderers, with pause suspension and searchlight-origin assertions.
The production build and typecheck pass, with the existing unrelated lint
warning in `PortfolioTransactions.tsx`. Hosted Mac/Windows checks are separate.
