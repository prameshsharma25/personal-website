# VEILRUN architecture kit

These are original, script-authored Blender models, generated with Blender
5.3.1 through its official `bpy` Python package. The checked-in source is
`source/veilrun-district-kit.blend`, an editable gallery of 24 tower variants and
three Japanese street structures, two pagoda modules, three assembled temple
examples and nine botanical specimens. The browser loads the exported self-contained
`models/*.glb` files.
No external textures, models, or fictional landmarks were copied.

| Kit              | Design language                                                  | Base variant detail / medium / far triangles |
| ---------------- | ---------------------------------------------------------------- | -------------------------------------------- |
| Lower Grid       | Repair housing, framed bays, fire escapes, shutters, water tanks | 6,892 / 2,020 / 252                          |
| Neon Mile        | Media cassettes, service gantries, arcade columns, ribbed crown  | 2,824 / 1,476 / 288                          |
| Kabuki Ward      | Tiered hipped eaves with upturned lips and warm lantern rails    | 2,964 / 564 / 228                            |
| Federal District | Chamfered, tapered axial towers with ceremonial spires           | 2,956 / 580 / 252                            |
| Glass Quarter    | Faceted glazing, mullions, sunshades, diagonal braces            | 4,644 / 1,788 / 304                          |
| Central Grid     | Faceted archways, keystones, pilasters, recessed civic bays      | 5,428 / 2,580 / 268                          |
| Old Signal       | Metal shutters, banded conduits, louvers, relay crown            | 4,528 / 2,032 / 276                          |
| Eastern Stacks   | Loggia rails, planted balcony troughs, layered residential bays  | 5,424 / 2,112 / 208                          |

Kitsune Market retains its own neighborhood name and storefront gameplay,
sharing the Lower Grid mixed-use building kit. The district data also describes
economic roles, landmarks, security character, and busy hours. Those descriptive
fields are design data; they do not by themselves implement agent schedules.

Each district has a base, service-wing, and arcade variant with different upper
massing, setbacks, supporting galleries, and facade geometry. All three have
matching collision profiles generated from the same authoring data. The world
chooses variants deterministically from building position, so loading a save
does not change a building's physical footprint.

The Kabuki street kit adds a timber pavilion with a genuinely open porch,
ten 17 cm steps, deep tiled hipped roofs, lifted eaves, bracket details, and paper
screens; a machiya-inspired shop-house with a lit service counter and separate
awning; and a roofed lantern gate. These are original interpretations of the
provided atmospheric reference, not scans or replicas of an existing building.
They are modeled in metres and exported at three detail levels. The runtime
arranges six shops around Lantern Court, adding batched paving, planters,
benches, paper lanterns, and overhead wires. Three local lights are disabled in
Performance mode; individual lanterns use shared emissive materials.

The **114 GLBs total 14,446,176 bytes** (about **13.78 MiB**): 72 building
exports, 15 Japanese landmark exports and 27 tree exports. The highest-detail
building reaches 7,008 triangles; the largest tree reaches 928. The asset budget
increased from 8 to 16 MiB for the deeper façades and new botanical kit. All
models are loaded at startup; this increases the cold download by about 6.1 MiB.
There are no image maps, external buffers, skins or animation tracks. Ten shared
material identities supply architecture, district neon and matte vegetation.
Material export uses constant district emission because glTF does not have a
vertex emission channel. Federal and Kabuki's 33 existing tower/landmark exports
are byte-identical to the previous kit. The generated collision profiles are
unchanged; thin façade decorations sit close to the structural hull.

![The three revised Lower Grid variants rendered from the exported GLBs](../review/lower-grid.png)

## District planting

| District             | Tree design                                                              |
| -------------------- | ------------------------------------------------------------------------ |
| Lower Grid / Kitsune | Irregular honey-locust-inspired branching and light leaf pads            |
| Neon Mile            | Ringed fan palms with folded fronds                                      |
| Kabuki Ward          | Trained cloud pines, exposed roots and miniature bonsai in ceramic trays |
| Federal District     | Narrow formal cypresses                                                  |
| Glass Quarter        | Pale birch forks with dark bark marks                                    |
| Central Grid         | Gold-green ginkgo crowns                                                 |
| Old Signal           | Tall, sparse poplars                                                     |
| Eastern Stacks       | Broad, low cherry crowns with muted blossom colors                       |

![Nine botanical models rendered from the exported GLBs](../review/district-trees.png)

Every species has three detail levels with tapered trunks, branching and
irregular foliage. Leaf fans are opaque, double-sided polygons; no alpha cards,
wind simulation, per-tree lighting or per-frame mesh updates are used. Trees
share one matte material. The 27 botanical exports total 939,744 bytes.

`district-trees.js` instances trees by species and city block and switches only
one LOD on the existing visibility tick. Performance mode uses 75/160 m detail
thresholds, Balanced 100/240 m and Quality 135/240 m, with hysteresis. Placement
is deterministic. Kabuki has eight miniature bonsai in Lantern Court and six
large garden pines in the temple precincts, plus its street pines. The original
stone street planters remain, with separate low walkable boxes and narrow trunk
colliders; decorative leaves do not catch the grapple.

The skyline kit adds a curved, tiled pagoda storey and a nine-ring finial.
The storey measures 32 × 30 m at its eaves, with timber brackets, galleries
and illuminated screens; successive tiers shrink to 88%. Six assembled towers
use 28 instanced storeys, rising from 30 to 225 m. The three precincts add
walkable terraces, tea/craft houses, stone lanterns, pines and raked gardens.
The additional skyline introduces no dynamic lights and no extra population.
Each tower uses at most four model draw calls and preserves its distant LOD
after nearby street chunks are hidden. Shared geometry and material identities
work on both renderers. The editable Blender gallery includes the assembled
seven-tier landmark and two five-tier companions.

## Runtime conventions

Tower models use glTF Y-up coordinates, base Y = 0, highest landing Y = 1, and an
approximately unit X/Z footprint. `architecture.js` scales them to each
building's width, height, and depth. This keeps the world coordinate system and
existing street placement intact. The manifest records actual bounds, triangle
counts, byte sizes, and SHA-256 checksums. Landmark models use metre dimensions;
their front is positive Z. `kabuki-quarter.js` and `kabuki-skyline-plan.mjs` own placement and
collision proxies, together with explicit pedestrian and player paths.

Architecture is instanced by district, variant, city chunk, and detail level.
Only one LOD per batch is rendered. Geometry and materials are shared; static instance
matrices are uploaded once. LOD changes happen on the existing visibility tick,
with a small deadband to avoid rapid switching. Hidden LOD meshes are also
excluded before grapple triangle tests. Both WebGPU and WebGL use the same
standard glTF materials.

Collision proxies are intentionally separate from visual geometry. The kit
provides stepped AABBs, including the Lower Grid offsets, and conservative
landing rectangles inside the tapered/chamfered caps. Small decorative details
and sloped facades do not have triangle-level physics. The pavilion stair treads
and open porch have separate walkable proxies; the hipped roofs are solid
overhead without pretending their slopes are flat landing platforms. The source city still
allocates its scene at startup; these LODs are not geometry streaming/unloading.

## Validation

Twelve asset/skyline/traversal unit cases and ten local Chromium browser cases
pass. The browser suite renders all six new families and all nine trees, checks
stable shared tree geometry across district visits, and repeats ordinary tower
landings, wall release, Federal relays, temple stairs and vehicle re-entry on
WebGPU and forced WebGL. A camera switch no longer briefly reveals the driver
before the chase camera has cleared the cabin. The production build, typecheck
and refreshed standalone-package gameplay smoke check also pass.

A local 1280×800 Performance-mode spot check in the same Lower Grid view samples
120 animation frames after a four-second settle. Before and after medians are
16.7 ms on both backends; p95 is 16.8 ms on WebGPU and 16.7 ms on WebGL. This is a
short, vsync-limited local comparison, not a guarantee for other hardware.
Unique scene geometry falls from 2,483 to 1,788 after replacing individual tree
crowns. The city now has 194 botanical placements in 84 species/block batches.
The architecture download cost is documented above; these assets still preload.

## Rebuild

With Blender installed:

```sh
blender --background --python scripts/generate-veilrun-assets.py
```

Alternatively, use Blender's official Python distribution in an isolated
project environment (Python 3.13 on the development machine):

```sh
python3 -m venv .local/blender-python
.local/blender-python/bin/python -m pip install bpy==5.3.1
.local/blender-python/bin/python scripts/generate-veilrun-assets.py
```

The exporter imports the adjacent `scripts/veilrun_asset_details.py`; include
both scripts when rebuilding outside this repository.

Then run the website's `build:neon-district` script to copy the runtime models.
The build does not ship the Blender tool or editable `.blend` source to visitors.
Asset integrity tests parse the actual GLBs and check all eight districts and
three variants, decreasing LOD triangle counts, self-contained buffers, file
sizes, nine distinct tree silhouettes, stable LOD heights and the 16 MiB download
budget. Browser checks render all six revised families and the tree gallery,
visit district plantings on both backends and repeat rooftop/temple traversal. The generator also writes
`src/architecture-profiles.mjs`; do not hand-edit those generated tower profiles.

The editable source is generated geometry. Editing `.blend` manually requires
re-exporting matching normalized GLBs and updating the manifest; re-running the
script replaces those manual edits. See `LICENSE.txt` for provenance, without
adding a public license grant to the project's assets.

## Kage Irezumi residents

`models/george.glb` and `models/ren-irezumi.glb` are separate character exports,
outside the architecture manifest. Their editable scene is
`source/kage-irezumi-and-george.blend`; regenerate it with
`scripts/generate-veilrun-george.py` using Blender’s Python API. The user’s
family photos informed the stylized models but are not shipped. See
[the rescue and studio guide](../GEORGE-AND-KAGE.md).
