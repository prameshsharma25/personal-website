# George’s Night Out — Kage Irezumi

Ren owns Kage Irezumi on Rain Alley in Kabuki Ward, south of AMEYU bathhouse.
The entrance is at world (-225.75, -218), marked INK on the city map. Press the
Interact key at the door, then walk down the central aisle to Ren.

George roams Rain Alley and the two passages through Lantern Court. His black
coat, white bib and paws, blue collar, and white chin follow the supplied
references. He pauses near the player. Get within 2.3 metres at street level
and press Interact to pick him up. You can meet him before accepting Ren’s
request. A nearby white map pip helps locate him; the search route points to
his neighborhood rather than tracking him through walls.

While carrying George, both hands hold him and equipment and driving are
unavailable. Walk or use the metro. The minimap routes you to Kage Irezumi,
then to Ren inside. Speak to Ren and choose **Return George · Collect $1,000**.
The game adds 1,000 to the existing credit balance and saves George as home
in the same snapshot. He stays in his bed by the workbench. Later visits do
not pay again. Ren and George are non-combat residents.

Save version 2 gains an additive `george` record (`wandering`, `carrying`, or
`home`, plus `metRen`). Older saves start the quest untouched; export/import
preserves it. Respawning with George returns him safely to his Rain Alley
starting point and retains the search objective. Wandering positions are
session-local, so reloading also starts him on this safe route.

## Art and performance

- `assets/source/kage-irezumi-and-george.blend` contains the editable models.
- Regenerate with Blender/Python: `python scripts/generate-veilrun-george.py`
  from the repository, in a Python environment with `bpy` installed.
- `george.glb` uses seven animated parts; `ren-irezumi.glb` uses four. Each model
  uses one vertex-color material. Geometry is shared between the street,
  carried, and home views. No geometry or texture is allocated during animation.
- Family photographs are visual references only and are not distributed. Ren
  is a stylized likeness with a white head wrap, beard, sleeveless studio apron,
  and an original wave-and-cloud irezumi sleeve, rather than an exact scan.
- George simulates only within 160 metres, on a collision-checked authored
  circuit. The studio replaces one existing market tenant, retaining the same
  city footprint. Its fixtures are instanced, with one interior light and no
  extra exterior lights or shadow maps.

## Verification

`tests/veilrun-george.test.ts` covers migration, pickup limits, safe recovery,
portable saves, one-time payment, roaming and model budgets. The browser
acceptance test walks the route and studio, picks up and returns George using
normal interactions, and checks carrying after reload, flatline recovery,
completion after reload, and duplicate-payment prevention on WebGPU and WebGL.
