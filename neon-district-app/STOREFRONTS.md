# Architectural storefronts

Replace the automatic rectangular building-name boards with 55 physical
frontages and one wall mark at the Kabuki blade counter. Building identity now
comes from canopies, window frames, door furniture, wall lettering and mounted
emblems. Large campaign screens and live news remain separate public displays.

![Afterglow in the running city](previews/storefronts/afterglow.png)

Afterglow has a ribbed brass canopy, serif lettering and a record/crescent mark.
Kabuki fronts use timber lattice, fabric doorway panels and lanterns. Federal
and Central entrances have piers and an entablature; Old Signal and VOID RADIO
use shutter slats, pipework and radio arcs. Glass and Neon fronts use metal fins
and different lighting colours. Residential entries include mailbox banks.
The ordinary district families and three named-business treatments share the
same compact construction system.

![The Kabuki frontage kit rendered in the review scene](previews/storefronts/kabuki-kit.png)

Names use transparent-background lettering attached to the wall above the
entrance, with an offset dark return. They are cutout faces, not extruded font
meshes. No canvas rectangle sits behind the text, and the reverse has no
mirrored lettering. Projected emblems have actual metal brackets. News boards
above the Federal and Lower Grid frontages move up to clear the new lettering.

## Movement and scope

Existing destination names and all eight building entry interactions remain.
Decorative businesses such as Afterglow remain closed scenery; this change
does not add new interiors. The original city seed and random draws are kept.

Canopies are above standing height and have solid, walkable collision tops.
Civic piers have collision outside the centre approach. Small window details
stay inside the player's clearance from the original building hull. Decorative
meshes are excluded from grapple raycasts so they do not steal building targets.
The armory's label moves to its actual counter, and the unused floating dojo
board is removed.

## Rendering budget

The complete set has 35,732 triangles in 35 city-block groups, with 103 geometry
batches sharing three materials. Only nearby groups render: 200 m in Performance,
275 m in Balanced and 330 m in Quality, also subject to city-block visibility.
There are no new lights, downloads, animations or per-frame texture uploads.

One immutable 2048×512 lettering atlas uses 4 MiB of base RGBA storage, plus
mipmaps and the retained source canvas. This replaces separate maps and glow
planes for the automatic name boards. Functional wayfinding and campaign maps
retain their own bounded caches. See [the advertising budget](ADVERTISING.md).

## Validation

Four new local Chromium cases pass on default WebGPU and forced WebGL. They
render eight frontage families, read actual GPU pixels to confirm blank letter
backs, verify all building approaches remain clear, drop the player onto an
Afterglow canopy and walk along it, and visit four city frontages without atlas
reuploads or browser errors. The eight existing advertising, sign-back and
building-landing regression cases also pass on both backends.

A short comparison in the same 1280×800 Performance-mode Lower Grid view keeps
the median frame interval at 16.7 ms on both backends. Scene geometries fall from
1,788 to 1,775 and materials from 700 to 639; the sampled scene uses 201 draws,
previously 204. This is a local, vsync-limited spot check, not a performance
guarantee for other views or devices.

The images are actual runtime captures: the first is in the game, and the second
isolates the same Kabuki geometry in a lit review scene. Local browser coverage
does not replace broader hardware testing; CI results are reported on the PR.
