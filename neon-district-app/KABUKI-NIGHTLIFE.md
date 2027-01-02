# Kabuki after hours

The new streets occupy the previously reserved land beside Lantern Court.
They preserve the pagodas, public roads, existing pavilion approach and central
shop walk. Two openings in each boundary wall connect the court to the markets.

| Place              | Street entrance            | What is playable                                                                                                                                      |
| ------------------ | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| AMEYU / Rain Baths | Rain Alley, (-229,-263)    | E to enter; walk through reception, lockers, dry lounge and wash area to the baths. E beside the hot bath opens the 30-credit bath and towel service. |
| Cinder izakaya     | Cinder Lane, (-300.5,-280) | Enter, walk to the counter and order a mushroom supper.                                                                                               |
| Blue Hour          | Cinder Lane, (-295.5,-280) | Enter the small counter bar; order yuzu soda and late supper.                                                                                         |
| 18 market fronts   | Rain Alley and Cinder Lane | Seven food/tea stalls restore health; the other eleven offer neighborhood browsing without charging for nonexistent inventory.                        |

The original six Lantern Court shops remain. Together the lanes have 24 shop
fronts, two bars and one bathhouse. The new frontage uses timber posts, cloth
noren, tiled eaves, warm lattice windows, lantern strings, balconies, air
conditioners and projecting shop signs. Mixed roof heights and shop goods break
up the rows. Original ceramic mountain shapes overlook the main bath.

The three entrances use the existing E-to-enter system and separate interior
spaces. Walking inside is continuous, with physical furniture, pool rims, open
aisles and a labelled exit. Baths restore health instantly through the service
menu; there is no swimming or animated bathing sequence. Market hatches are
counter interactions, not 18 extra interiors. Bath patrons wear existing
kimono/haori clothing in the dry lounge and washing area.

## Actual game views

Captured from the running WebGPU game on Balanced, with the HUD hidden.

![Rain Alley, market hatches and the AMEYU entrance](previews/nightlife/rain-alley.jpg)

![AMEYU hot bath, ceramic mural and rising steam](previews/nightlife/ameyu-baths.jpg)

[Reception and lockers](previews/nightlife/ameyu-reception.jpg) ·
[Cinder Lane](previews/nightlife/cinder-lane.jpg) ·
[Cinder izakaya](previews/nightlife/cinder-bar.jpg) ·
[Blue Hour counter bar](previews/nightlife/blue-hour.jpg)

## Activity and rendering

Twenty-four existing Kabuki arterial pedestrians are reassigned to the new
lanes, preserving the city’s 1,760-person crowd. They can select two destination
loops, with stops for food, browsing, meeting and the bathhouse. Stationed shopkeepers use persistent
character designs. Their visible count is bounded at 8 on Low, 12 on Balanced
and 18 on High. The three interior casts are fixed; only the current room renders.

Repeated architecture and merchandise use instanced material batches. Each
space has one static sign atlas rather than a live canvas for every shop.
All four sign atlases together occupy 9 MiB of base RGBA texture storage; the
exterior atlas is 7 MiB. Near street fixtures and vendors disappear at distance.
Low disables the two additional exterior lights. Interior lights have no shadows. Water uses a cheap
opaque surface and animated rings, avoiding reflections/refraction and alpha
sorting through the held equipment. Bath steam uses one instanced billboard
draw, with 20 particles on Low, 48 on other modes, updated at most 10 Hz only
while that interior is active. Closing
or pausing the room stops its effects; returning does not allocate new geometry.

## Acceptance

`tests/veilrun-nightlife.test.ts` checks road clearance, doorway and cross-passage
clearance, and service transactions. `tests/browser/veilrun-nightlife.spec.ts`
checks the paths against **all** city colliders with the actual 0.72 m player
radius, then walks both passages and all three interiors using keyboard input.
It exercises E entrance/exit, fall-damage recovery through a bath purchase,
cancellation, full-health payment rejection, maps, bounded steam, far culling,
stable geometry and R recovery on default WebGPU and forced WebGL.
