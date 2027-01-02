# VEILRUN: Night Dispatch — 0.13 playable alpha

An original cyberpunk courier game rebuilt from the supplied Neon District
0.11.4 prototype. Play at `/games/veilrun`; `/games` and the old launch URL
redirect there. Keyboard and mouse are required. Touch controls are deferred.

## Run

```sh
sh scripts/local.sh ci
sh scripts/local.sh run dev
```

Development and production builds automatically bundle the local Three.js
0.188.0 engine and copy the Blender exports. The website's other Three.js
version is unchanged. No Blender installation is required to play or build
the website: the exported models are checked in.

```sh
sh scripts/local.sh run build:neon-district  # rebuild after runtime edits
sh scripts/local.sh run build              # complete production website
```

Click **Play VEILRUN**, then **Enter the city**. At the amber dispatch kiosk
near spawn, press E to accept FIRST LIGHT, resume, then E to collect. Walk north
along the avenue to the amber handover marker, and press E to deliver. Return
to dispatch for the next contract. The minimap and parcel panel show your target.

**FLATLINED:** fatal damage shows the courier collapse in third person while
the city slows down and loses color. R or Return to checkpoint skips the sequence
and respawns; Esc pauses it. Remapped Recover and reduced-motion preferences
are respected. See [the death sequence and validation](FLATLINE.md).

**Smoother district travel:** exterior fixtures now share six permanent render
lights, and city materials prepare during loading. Crossing district boundaries
no longer rebuilds the lighting shaders. See [the before/after measurements and
loading tradeoff](DISTRICT-STREAMING.md).

**George’s Night Out:** meet Ren, the tattoo artist at Kage Irezumi on Kabuki’s
Rain Alley. Find George, the tuxedo cat, pick him up and carry him home for a
one-time $1,000 reward. Both characters use original Blender models based on
family references; the photographs are not distributed. Progress survives
reloads and save export/import. See [the studio and rescue guide](GEORGE-AND-KAGE.md).

**The underground:** Low Signal, Drainage Six and Deadbolt now have gang bosses,
a bar, clinic, bunks, a weapon locker, salvage stalls and 28 residents. Take the
original debt-register job, choose a faction, run repeatable work, acquire three
blade variants and buy/repair a protective vest. Jobs, purchases and consequences
persist, and the map routes pickups and drop-offs through the furnished rooms.
All four alley hatches also work as exits. See [the underworld guide](UNDERWORLD.md).

**Police pursuits:** cruisers keep their position when they close on you, follow
roads, match speed and attempt car PITs or rolling blocks. Contact affects
handling, with steering and braking available to recover. Losing sight starts
a search at the last observed location. Nearby wrecks stay visible. See
[pursuit behavior and validation](POLICE-PURSUITS.md).

**City ambience:** ventilation, electrical hiss, kitchen steam and directional
passing traffic sit beneath the rain. Metro noise follows train and door activity;
interiors have quieter, filtered mixes. Use **Esc → City ambience** to adjust it
independently of rain and gameplay sounds. No music recording is included.
See [the environmental audio notes](AUDIO.md).

The game page is a night courier's dispatch desk: real Kabuki street/skyline
photographs, a first-delivery docket, client notes and a collapsible field guide.
The engine loads only after Play. Its window fills the viewport; Exit city and
Fullscreen return when Esc releases the mouse, without resizing the canvas.
The matching pause sheet scrolls as one panel, including controls and save tools
on shorter laptop screens. Mobile visitors can browse, but play requires a keyboard.

The separate **Night Dispatch** kiosk, a few steps east at (80,66), starts
**The Last Clean Litre**. Collect Mara’s fragile meter in Lower Grid, choose with
Jun whether to file a public record or private audit in Neon Mile, then reach
Inez at the Federal Annex rooftop. Street signs and the map trace the free
route to a working roof lift. Neighborhood metro portals cost 25 credits per
ride; four cyan grapple relays offer an exposed roof approach. Optional impact
packing costs 35 credits. Parcel damage and lateness reduce payment without
ending the mission. Repeat clients remember faction trust; public evidence
opens the service skybridge, while the private audit reduces later metro fares.

**City Loop metro:** press E at a marked Entrance A, then walk down the lit
stairs to Platform 01. The board counts down the next available train. Wait
beside the doors, walk into a stopped carriage, and choose a destination to pay.
WASD and mouse remain available inside the moving train. At arrival, walk through
the platform-side doors and follow the amber stairs to Exit A. Cancel the ticket
panel to leave without paying. Waiting commuters, boarding/alighting passengers,
seats, poles, windowed sliding doors and crowd ambience fill the station.

**City characters:** residents and commuters have varied faces, skin tones,
hairstyles and layered clothing. Kabuki mixes kimono and haori/hakama formalwear
with contemporary outfits. Police wear navy uniforms with readable insignia,
caps, radios and duty belts; federal officers, private security, medics, couriers
and shopkeepers have distinct work clothes. See [character design](CHARACTERS.md).

**CITYWIRE television:** Mira Vex presents the Neon Mile streetcast with an
original cyan-and-ink portrait, expressive eyes, speaking mouth shapes and a
tailored broadcast jacket. Clear headlines and a lower third replace the boxed
prototype layout; the rear is plain and opaque. Nearby system speech follows the
same report; a cached expression atlas keeps the presenter moving even on Low.
See [the presenter artwork and rendering notes](CITYWIRE.md).
The newscaster now favours available natural/enhanced voices, uses normal pitch
and calm terminal-announcement phrasing. Under **Esc → Newscaster voice**, preview
and save a preferred system voice. Its quality depends on the voices installed
on the player's device; this is browser speech, without recorded terminal reverb.

**Digital advertising:** original fashion, drink, ramen and electronics artwork
fills the city's LED displays, including the former blank pink tower panels.
Neon Mile mixes tall posters, wide campaigns and ribbon screens, with realistic
cabinet mounts, restrained screen detail and cleaner storefront lettering.
Soft LED glow follows campaign colours, with matching light around news
displays. The artwork and text stay clear inside the illuminated edge.
Shared campaign textures rotate without per-frame canvas uploads. See
[the advertising design and rendering budget](ADVERTISING.md).

**Architectural storefronts:** automatic building-name boards are replaced by
55 physical frontages with canopies, window frames, door details, wall lettering
and mounted emblems. Afterglow has a brass listening-room entrance; Kabuki uses
timber lattice and lanterns; civic, industrial and residential fronts have their
own treatments. Canopies support landing and walking, and existing entrances
remain clear. See [the storefront design and checks](STOREFRONTS.md).

**District architecture and trees:** Lower Grid has fire escapes and shuttered
shops; Neon Mile has framed media towers; Glass Quarter has glazing and sunshades;
Central Grid has civic arches; Old Signal has service machinery; Eastern Stacks
has planted balconies. Each uses three Blender variants and three detail levels.
Street planting follows each district, with bonsai and trained pines in Kabuki,
formal cypresses in Federal, palms in Neon Mile and six other botanical designs.
See [the Blender asset guide](assets/README.md) for design, budgets and rebuilding.

**Kabuki’s Lantern Court** is centered at (-264,-264), northwest of Neon Mile.
Walk through its lantern gate to six timber shops, tiled eaves, and a pavilion
with shallow steps and an open porch. Residents visit the shops and courtyard. Above it, six pagodas cascade across
the skyline: seven-tier **Thousand Eaves** (-396,-396), **Amber Bell**
(-396,-264), **Sky Mirror** (-264,-396), and **Lantern Crown** behind the pavilion.
The three large temples have signed southern entrances, shallow stairways,
walkable terraces, tea and craft houses, stone lanterns, pines and raked gardens.
Temple icons mark the minimap. The halls are closed; the exterior galleries and
terraces are physical spaces.

**Rain Alley and Cinder Lane** flank Lantern Court, connected by two walkable
cross passages. Rain Alley leads north to **AMEYU / Rain Baths** at (-229,-280).
Press E at its signed entrance, walk past reception and the lockers to the
wash stations, hot bath and cool bath. The 30-credit bath restores health; a
full-health visit or cancelled purchase costs nothing. Cinder Lane has two
enterable bars, **Cinder izakaya** and **Blue Hour**, with food and counter seats.
Eighteen additional market hatches sell food or offer neighborhood browsing,
among stacked apartments, balconies, overhead lanterns and utility cables.
The bathhouse has a 湯 minimap marker; each interior shows its own floor plan.
See [the neighborhood layout and implementation notes](KABUKI-NIGHTLIFE.md).

WASD moves, mouse looks, Shift sprints, Space jumps, F fires/releases the grapple,
E interacts, 1/2/3 selects equipment, C changes vehicle camera, and R recovers to
a street checkpoint. Esc pauses and exposes graphics/audio settings. H opens the
guide. Under **Controls & save files**, choose an action and press a new key;
occupied keys swap and Esc remains reserved for pause. Download a JSON backup
or preview and load an imported save. Exit city unloads the game completely.

Cars and motorcycles remain visible in chase view across district boundaries.
The civilian street fleet has six distinct models: coupe, hatchback, sedan,
taxi, cargo van and pickup, each with its own handling. Drivers fit inside their
cabins. A compact lower-left instrument cluster shows calibrated MPH, fuel,
direction, trip miles and vehicle condition. See [street cars](STREET-CARS.md).
Their distance culling follows their current location, including after parking
and returning, rather than the building block where they originally spawned.

With the katana equipped (**3**), **left mouse / X** cuts and **right mouse / Q**
holds guard. Face the attacking blade; raising guard just before contact parries
and opens a brief counterattack. Repeated blocks exhaust guard strength. Release
guard and step back to recover. Three cuts form a short combo; one follow-up can
be queued during recovery. City opponents use the same blade contact rules and
can defend or clash with your swing. These are single-player NPC duels.
The guard key is remappable, and earlier saved bindings are retained.

Police carry batons and use those same contact, block/parry and counter rules.
Nearby pursuing cruisers brake, open a clear door and deploy a uniformed officer
against a pedestrian or stopped vehicle. Officers return and board before their
car moves again when the courier drives away or the warrant clears. Up to three
existing crews respond; the car stays in place while its officer is outside.
See [police response and limits](POLICE-PURSUITS.md).

Active pickups, deliveries and research tasks now show routed distance and an
estimated fastest walking/transit route beside the minimap. Amber segments follow
clear streets, cyan follows a paid metro connection, and violet marks authored
grapple relays. The route recalculates as you move, includes roof lifts, excludes
unaffordable transit, and switches to an interior map when the next action is
inside. Times estimate walking, boarding and travel; they do not predict traffic
or guarantee the quickest arbitrary rooftop or vehicle maneuver.

The grapple attaches to fixed architecture and authored anchors. Searchlight
cones are visual effects, and vehicles cannot become grapple targets. Aerial
patrols accelerate, bank, climb ahead of roofs, orbit a visible courier and search
the last reported position before continuing their patrol without snapping.

**Skyline vehicles:** civilian coupes, taxis, cargo carriers and police
interceptors have shaped hulls, framed windows, detailed trim and ducted lift
fans. Police carry readable AIR SUPPORT markings, beacons and a physical
searchlight housing. Elevated-road traffic uses wheeled versions of the same
body kit. Shared geometry and distance LODs keep the fleet bounded. See
[vehicle design and rendering notes](SKY-VEHICLES.md).

## Architecture and assets

- `src/main.js`: existing gameplay orchestration, repaired transitions, interiors,
  vehicles, witnessed incidents, courier interaction, and audio. This remains a
  large module; the rebuild does not claim a complete engine rewrite.
- `src/architecture.js`, `src/districts.mjs`: district identities, GLB loading,
  shared materials, chunk instancing, LOD selection, and collision profiles.
- `assets/source/veilrun-district-kit.blend`: editable Blender source.
- `assets/models/`: eight districts × three structural variants × three detail levels,
  plus five Japanese landmark modules and nine tree designs × three detail levels
  (114 GLBs).
- `scripts/generate-veilrun-assets.py`, `scripts/veilrun_asset_details.py`:
  reproducible Blender authoring/export.
- `src/district-trees.js`: botanical placement, instanced batches and detail selection.
- `src/simulation.mjs`: seeded world randomness and bounded fixed physics steps.
- `src/navigation.mjs`: solid-volume line-of-sight tests.
- `src/metro-service.mjs`, `src/metro-station.js`: shared station geometry, walkable
  stairs and carriages, service clock, arrival boards and instanced commuters.
- `src/missions.mjs`: six contracts, five job classes, payout rules.
- `src/first-shift.mjs`, `src/first-shift-world.js`: story choices, client rewards,
  physical route, lift, metro access, and grapple relays.
- `src/kabuki-skyline-plan.mjs`, `src/kabuki-skyline.js`: shared temple dimensions,
  physical terraces, batched pagoda tiers and independent skyline LODs.
- `src/kabuki-quarter.js`: Lantern Court placement, paths, steps, shops and lights.
- `src/kabuki-nightlife-plan.mjs`, `src/kabuki-nightlife.js`: market layout,
  passages, vendors, pedestrian destinations, service prices and venue entrances.
- `src/kabuki-interiors.js`, `src/kabuki-scene-kit.js`: bathhouse and bar rooms,
  collision, floor maps, bounded steam, shared fixtures and static sign atlases.
- `src/city-activity.mjs`: destinations, crossings, spatial avoidance, traffic
  queues, junction reservations and bounded local simulation.
- `src/npc-design.mjs`, `src/npc-characters.js`: deterministic character identities,
  original wardrobe/hair meshes, per-instance palettes and articulated crowd poses.
- `src/save.mjs`: validated versioned saves, portable backups and legacy migration.
- `src/controls.mjs`, `src/player-tools.js`: remapping and export/import UI.
- `src/performance.mjs`: crowd selection and scheduled background updates.
- `src/melee.mjs`: swept blade contacts, timed guard, posture, counters and NPC AI.
- `src/melee-presentation.js`, `src/melee-audio.mjs`: shared katana/baton weapon
  poses, pooled contact sparks and original positional procedural sound effects.
- `src/flatline.mjs`, `src/flatline-presentation.js`: separate cinematic/world
  clocks, camera clearance and a reusable articulated courier collapse.
- `src/police-pursuit.mjs`: persistent cruiser state, road routing, interception,
  PIT setup, hull contact, last-seen search and patrol steering.
- `src/police-response.mjs`, `src/police-equipment.js`: persistent cruiser crews,
  bounded foot routes, door transitions and shared duty/combat baton meshes.
- `src/bootstrap.js`, `src/preferences.js`: error recovery, accessibility, settings.
- `src/dispatch.css`: loading, dispatch introduction and scrollable pause sheet.
- `pages/games/veilrun.tsx`: deferred launch, field guide, fullscreen and exit.

See [asset provenance and regeneration](assets/README.md). Only GLBs, the
manifest, and provenance text are served; Blender sources are not downloaded
by players. No third-party models, external music, or protected fictional
characters/locations were added. Combat adds original procedural steel, scrape,
swing and impact sounds; these are synthesized effects rather than recorded Foley.

## Saves and compatibility

`veilrun-save-v2` stores progression, credits, equipment ownership, world seed,
active parcel status/time/condition/routes, story and faction progress, impact
packing, route unlocks, and a safe street checkpoint.
Legacy `neon-district-*` and courier saves migrate on the same origin. Settings
retain their existing key. Invalid values are clamped or replaced; inaccessible
storage does not stop the game. Saves are local to this browser and domain.
Clearing site data removes them. There is no account or cloud save.

The internal runtime URL `/games/neon-district/index.html` and frame-message
identifier remain stable for compatibility. The public game name and canonical
launch URL are VEILRUN. Original supplied notes live in `docs/` and describe
historical builds, not current acceptance results.

## Validation and release scope

[UPDATE-0.13.md](UPDATE-0.13.md) records this update’s acceptance scope.
[REBUILD.md](REBUILD.md) preserves the 0.12 implementation ledger and district
map, and outstanding parts of the full design brief. [PERFORMANCE.md](PERFORMANCE.md)
contains the earlier CPU-budget comparison; current measurements are in
[UPDATE-0.13.md](UPDATE-0.13.md) and its linked benchmark data. The game is a
playable desktop alpha, not a claim of universal hardware support or a completed
production open world.

```sh
sh scripts/local.sh exec -- node --import tsx --test tests/neon-performance.test.ts tests/veilrun-*.test.ts
TEST_BASE_URL=http://127.0.0.1:3817 \
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
  sh scripts/local.sh run test:browser -- tests/browser/neon-district.spec.ts tests/browser/veilrun-world.spec.ts tests/browser/veilrun-route.spec.ts tests/browser/veilrun-activity.spec.ts --workers=1
```

Keep the executable override for the generic browser-test command above on Mac;
its default headless shell did not capture the mouse in the compatibility run.
The dedicated VEILRUN configuration below uses full Chromium instead. Install
that browser with `sh scripts/local.sh exec -- playwright install chromium --no-shell`;
the dedicated configuration does not require an executable override.
`?diagnostics=1` exposes read-only renderer/game state through
`window.neonDistrictDiagnostics()`. `&renderer=webgl` exercises compatibility.
An explicit `&test=1` adds fixture setup helpers used by acceptance tests; those
helpers are absent from normal game URLs. No helper awards a delivery reward:
browser acceptance uses the actual interaction and payment handlers.

The `VEILRUN desktop compatibility` workflow runs public-player, physical route,
and activity checks on macOS and Windows, including sustained default-renderer
and forced-WebGL sessions. Run locally with
`sh scripts/local.sh exec -- playwright test --config=playwright.veilrun.config.ts`.
The config serves the built runtime on port 3838 without launching the website.
CI compatibility results do not qualify a specific consumer GPU or thermal budget.

**Grapple landings:** aim within 14 metres of a clear roof or terrace lip. The
winch approaches outside the wall, clears the edge and releases above solid
footing. Mid-wall latches remain swing anchors; F or Space releases them.
Ordinary towers have physical service decks with edge markings and panel seams;
Kabuki keeps its existing narrow galleries and roof forms. See
[rooftop traversal](TRAVERSAL.md) for collision and validation details.

## City navigation

Press **M** or select **NAVIGATE** above the minimap for searchable places and courier jobs. Choose a destination for the quickest mapped route; accept a job to track pickup and then drop-off. See [controls, routing and contract behavior](CITY-NAVIGATION.md).
