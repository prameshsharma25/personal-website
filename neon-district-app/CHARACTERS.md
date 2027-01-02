# Character design

VEILRUN's streets, named contacts, security patrols and metro passengers now use
the same original low-poly character kit. Sixteen authored fictional portraits
combine different skin tones, face proportions, hair textures and age cues.
Hair options include cropped, parted, bobbed, tied, curly, coiled and locked
styles, plus a head wrap. Body proportions, glasses, facial hair and bags add
variation. Named contacts keep a consistent portrait. Appearance is deterministic
from identity and the saved world seed, so moving between districts or changing
graphics settings cannot randomly replace a person's face.

The cast includes Japanese, Korean, Chinese, South Asian, African, Caribbean,
Latine, Middle Eastern, North African, European and mixed-heritage people.
These are individual fictional designs, not templates for what a whole ethnicity
looks like. Heritage is descriptive metadata and has no effect on occupation,
hostility, ability or rewards. Wardrobes follow occupation and neighborhood.

## Wardrobes

![Production character meshes in a neutral lighting preview](docs/character-wardrobes.png)

| Wardrobe | Readable details |
| --- | --- |
| Kabuki kimono | Overlapping collar, rectangular sleeves, obi and rear knot, patterned hem, tabi and sandals |
| Kabuki haori/hakama | Open jacket over a wrap collar, ties and simple original round crests, wide pleated trousers, tabi |
| City police | Navy uniform, peaked cap, POLICE lettering, badge, epaulettes, radio, vest, gloves and duty belt |
| Federal officers | Slate uniform, gold insignia, FED lettering and service equipment |
| Private security | Dark tailored uniform, SEC lettering, red insignia and earpiece |
| City civilians | Suits, technical jackets, raincoats, workwear, courier packs, medical coats and shop aprons |

Kabuki mixes formal and contemporary dress. Shops retain work aprons and police
retain their uniforms regardless of district. Kimono collars overlap wearer's
left over right. The clothes simplify construction for small game silhouettes;
they are contemporary fictional designs rather than historical reconstructions.
Construction references: [V&A, Kimono](https://www.vam.ac.uk/articles/kimono)
and [Tikotin Museum, Kimono](https://www.tmja.org.il/eng/Exhibitions/676/Kimono).
No museum imagery, third-party meshes or real police insignia are embedded.

## Rendering and animation

`src/npc-design.mjs` defines portraits, palettes and wardrobe selection.
`src/npc-characters.js` builds the shared meshes and their articulated shader.
These are procedural Three.js models; the building Blender sources are unchanged.

Twelve garment meshes (1,576–3,284 triangles each) and nine hair meshes
(288–756 triangles each) are built once. Each crowd pool uses
at most 21 body/hair draw batches, independent of how many people are active.
All outfits share the pool’s person cap.
Skin and fabric colours, face proportions, accessories and limb poses are
instance attributes. Static vertices and instance attributes each share an
interleaved buffer to fit WebGPU's vertex-buffer limits. Articulation happens
before the instance transform, with matching transformed normals. The same
material runs on WebGPU and the WebGL fallback. There are no per-person textures,
additional dynamic lights or geometry allocations during pose updates.

The existing street budgets remain 100 / 220 / 400 nearby residents for Low /
Balanced / High, from the same 1,760-person population. Off-screen simulation
continues to use the existing scheduling. Metro crowds update at 10 Hz and stop
outside stations. Low shows up to 34 platform/concourse people and 48 passengers
across three cars; High allows 64 and 72. The ride cabin holds 16 / 24 passengers,
matching the selected car's identities. Through passengers retain their outfits
across stations. Walking, sitting, falls and duels use the shared character kit;
combat sleeves and hands follow the opponent's appearance and size.

These additional silhouettes cost more vertices than the original block people.
Instancing limits draw calls; it does not make the added geometry free. The
automatic graphics profile and local crowd limits remain important on slower
hardware. Character proportions and faces are stylized, with no facial animation
or cloth simulation in this version.

## Checks

`tests/veilrun-characters.test.ts` covers stable identity, bounded proportions,
portrait variety and occupation-driven uniforms without consuming simulation RNG.
`tests/browser/veilrun-characters.spec.ts` checks the production meshes on both
renderers. It compares actual GPU pixels before and after a large world-space
translation in standing, walking and seated poses, catching missing pipelines
and detached limbs. Integration checks cover returning to culled residents,
Kabuki attire, police uniforms, metro graphics budgets and stable scene geometry.
The local wardrobe preview is an isolated lit view using those production models;
it is not a new player-facing customization screen.
