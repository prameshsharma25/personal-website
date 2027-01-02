# Rooftop traversal

Ordinary building grapples now distinguish a reachable rooftop from a wall
anchor. A hit within 14 metres below a roof lip can plan a landing. The full
player body must fit at the destination, along the outside approach, over the
edge and down onto the roof. Higher tiers, parapets and rooftop equipment
exclude occupied landing positions. The cable releases once the courier is
over the clear patch; it never snaps the player to the roof. F or Space can
interrupt the approach. Mid-wall latches retain their swing behavior and an
explicit release prompt.

The previous tapered-tower collision hulls were wider than their supported
roof rectangles. A fall through that band could leave the player inside a
solid volume. Ordinary towers now have visible service-deck caps covering
the hull, with matching collision heights, flush edge markings and panel
seams. One shared cube geometry and material are instanced per city block.
The static decks use the existing chunk visibility, add no textures or lights
and do not rebuild during play. Existing Kabuki galleries remain authored
spaces; no rectangular service decks are added to the landmark pagodas.

All solid tops catch a descending body, including beams that are not intended
grapple destinations. Contact includes the player's footprint at an edge.
Gravity resolves deck contact before rope projection; invalid combined
displacements restore the full previous position, including height. Roof plant
rooms on the lift-accessible towers now have physical collision volumes.

Checks cover body clearance, blocked and undersized landings, roof equipment,
parapets, disabled surfaces, edge contact and thin-wall sweeps. Browser
acceptance uses native grapple and movement input on ordinary towers, tapered
roof corners, wall release, Kabuki galleries and the four mission relays.

Local validation: 17 unit checks and six browser scenarios pass, including
WebGPU and forced WebGL rooftop traversal. The production build and typecheck
pass. The seeded city adds 556 deck caps in 45 static block batches using one
shared geometry/material. No Mac/Windows hardware matrix result is claimed.
