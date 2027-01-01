# VEILRUN architecture kit

These are original, script-authored Blender models, generated with Blender
5.3.1 through its official `bpy` Python package. The checked-in source is
`source/veilrun-district-kit.blend`, an editable gallery of 24 tower variants and
three Japanese street structures, two pagoda modules and three assembled temple
examples. The browser loads the exported self-contained
`models/*.glb` files.
No external textures, models, or fictional landmarks were copied.

| Kit              | Design language                                               | Base variant detail / medium / far triangles |
| ---------------- | ------------------------------------------------------------- | -------------------------------------------- |
| Lower Grid       | Offset repair housing, service modules, rooftop water tanks   | 2,848 / 448 / 84                             |
| Neon Mile        | Media slabs with supported neon panels and a commercial crown | 2,328 / 288 / 204                            |
| Kabuki Ward      | Tiered hipped eaves with upturned lips and warm lantern rails | 2,964 / 564 / 228                            |
| Federal District | Chamfered, tapered axial towers with ceremonial spires        | 2,956 / 580 / 252                            |
| Glass Quarter    | Faceted glass shell, diagonal braces, narrow setback crown    | 2,832 / 432 / 192                            |
| Central Grid     | Civic colonnades, shaded concourse, broad structural bands    | 2,712 / 336 / 156                            |
| Old Signal       | Reused industrial blocks, service ribs, stepped relay crown   | 2,692 / 316 / 108                            |
| Eastern Stacks   | Inhabited terrace bands, planter bays, neighborhood scale     | 3,372 / 540 / 96                             |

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

The **87 GLBs total 8,027,940 bytes** (about **7.66 MiB**), with a maximum of
3,488 triangles per individual asset. There are no image maps,
external buffers, skins, or animation tracks. Vertex colors supply architectural
materials; nine shared material identities supply surfaces and district neon.
Material export uses constant district emission because glTF does not have a
vertex emission channel. All three LODs preserve their main silhouette.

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

Then run the website's `build:neon-district` script to copy the runtime models.
The build does not ship the Blender tool or editable `.blend` source to visitors.
Asset integrity tests parse the actual GLBs and check all eight districts and
three variants, decreasing LOD triangle counts, self-contained buffers, file
sizes, and the 8 MiB download budget. The generator also writes
`src/architecture-profiles.mjs`; do not hand-edit those generated tower profiles.

The editable source is generated geometry. Editing `.blend` manually requires
re-exporting matching normalized GLBs and updating the manifest; re-running the
script replaces those manual edits. See `LICENSE.txt` for provenance, without
adding a public license grant to the project's assets.
