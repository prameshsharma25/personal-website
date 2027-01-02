# NEON DISTRICT 0.11.4 — Street Geometry, Safehouse Access & Live City Crime

## Fixed street/building intersections
- Rebuilt the ground-road pass after procedural building generation so every road segment is clipped against the actual building footprints.
- Removed asphalt deck and guide-light segments where a building podium or façade intersects the road corridor.
- Clipped lane paint and crosswalk rectangles by their full extents, not just their centre points, so markings do not bleed through walls.
- Repeated road pieces remain batched in instanced meshes.

## Repaired alley entrances and undercity safehouses
- Reduced the surface utility-hatch frames to fit the narrow alley gaps between block buildings.
- Removed entrance-side clutter that occluded the hatch openings.
- Added readable district labels, recessed black doorways, lit thresholds, stair treads, jambs and entry lighting.
- Moved the Neon Mile entrance into the actual alley gap at (132, 132).
- Widened the undercity side branches and safehouse door openings, aligned the rooms with their branch corridors, and added bright doorway frames.
- Corrected the entrance-facing yaw so the player faces the hatch on entry.

## Live local street-crime simulation
- Added ambient NPC-on-NPC mugging incidents in Lower Grid, Neon Mile and Kabuki Ward while the player is near populated areas.
- Mugger and victim are selected from existing instanced pedestrians; no extra per-person mesh objects are created.
- The mugger approaches and threatens the victim, the victim raises their arms, the mugger takes the victim's bag, and the suspect flees.
- Two nearby police officers are assigned to investigate and secure the incident scene.
- Active incidents receive pulsing red minimap markers.
- Each mugging generates a new fictional CityWire report with district, location sector, incident category and reporter script.
- Public CityWire screens redraw immediately with the live incident; Mira Vex reports the same story when the player is within broadcast range.
- Live reports expire after a short in-game lifetime and the daily civic/crime feed resumes.
- All crime events are generated locally by the game simulation. This is not a real-world crime feed and does not contact external services.

## Runtime correction
- Fixed a startup-time undefined reference in the suspended CityWire display: `display.lastStory` now uses the active story ID/base index rather than an undefined `storyIndex` variable.
- Added the missing `src/style.css` stylesheet referenced by `index.html`; this also removes the stylesheet 404 and restores the intended HUD, menus, health bars, hotbar, minimap, interaction prompts and responsive layouts.
- Added a macOS `start.command` launcher on port 8039 (or the next available port).

## Controls
- E: enter an alley hatch, activate a hideout, or use nearby interactions.
- WASD: move through the surface and undercity.
- R: respawn / unstuck.
- Existing combat, grapple, vehicle, metro and CITYWIRE controls are unchanged.

## Validation
- JavaScript ES-module syntax checked with Node.
- HTML direct-ID references checked against the document.
- Import map validated as JSON.
- macOS launcher checked with `bash -n`.
- Local HTTP requests to `/`, `/src/style.css` and `/src/main.js` returned HTTP 200.
- ZIP archive integrity checked after packaging.
- Visual WebGPU playtesting remains required on the target Mac; this environment could not initialize Chromium's GPU context.
