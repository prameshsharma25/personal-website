# VEILRUN 0.13 — Night Dispatch, Kabuki temple skyline and the first shift

This update implements the six priorities selected after the 0.12 prototype.
The game remains a desktop playable alpha. Its current public URL is
`/games/veilrun`; source changes must be bundled with `build:neon-district`.

![Kabuki’s temple skyline, captured in the actual WebGPU game](../public/images/games/veilrun-kabuki.jpg)

## Smooth district transitions

Stop district streaming from replacing the render lights and rebuilding shaders
across the city. Six fixed light slots follow nearby fixtures, preserving their
colours, range, visibility rules and intensity changes. Prepare exterior geometry,
textures and material variants during loading, then restore normal culling.

On the same 25-second native walking route at Balanced/1280×800, the longest frame
falls from 3.28 seconds to 16.8 ms on WebGPU and from 3.98 seconds to 16.8 ms on
WebGL. Repeat visits also avoid the stalls. These short local samples add about
2.5–3.3 seconds of loading preparation and 36–37 MiB of earlier GPU residency; they are
not a universal FPS guarantee. See [the recorded comparison and regression
coverage](DISTRICT-STREAMING.md).

## Architectural storefronts

Replace automatic building-name boards with 55 physical frontages and one
wall mark at the Kabuki armory. Add district-specific canopies, windows, door
furniture, wall lettering and supported emblems. Afterglow gains brass ribs and
a record mark; Kabuki uses timber and lanterns; civic fronts have stone piers;
Old Signal has shutters and pipework. Move overlapping news boards higher.

Keep all existing building entries and destination labels. New canopies have
solid landing surfaces and decorative details do not intercept grapples.
Three shared materials, one 4 MiB lettering atlas and block/distance visibility
replace per-sign name maps and halos. There are no new lights or animation
updates. Four storefront cases and eight advertising/sign/rooftop regressions
pass locally on WebGPU and forced WebGL, including real canopy landing and
walking. See [design notes and actual captures](STOREFRONTS.md).

## Detailed district architecture and botanical kit

Rebuild the six simpler district families in Blender, keeping three variants
and three detail levels per district. Lower Grid gains framed window recesses,
fire escapes, shutters and colored storefront canopies. Neon Mile gains media
framing and service gantries; Glass Quarter gains sunshades and mullions;
Central Grid gains pilasters and faceted arches; Old Signal gains conduits and
louvered machinery; Eastern Stacks gains planted loggias and balcony rails.
Federal and Kabuki's existing building and landmark exports stay unchanged.

Replace spherical street crowns with nine district-specific botanical models,
including bonsai trays and trained pines in Kabuki, formal Federal cypresses,
Neon palms, birches, locusts, ginkgo, poplars and cherry trees. Shared instanced
meshes, one matte material and three LODs replace individually allocated crowns.
Trees remain outside grapple targeting. Planter and trunk collision are separate.

The editable `.blend` and both authoring scripts are included. The 114-model kit
is 13.78 MiB, up from 7.66 MiB, with no new textures, lights or animated foliage.
The largest building is 7,008 triangles and the largest tree is 928; geometry
and download budgets are enforced by asset tests. See [the asset guide](assets/README.md).

Validation: 12 targeted unit checks and 10 local browser checks pass, covering
WebGPU and forced WebGL, botanical resource reuse, rooftop landings, temple
access and vehicle re-entry. A 1280×800 Performance-mode Lower Grid spot check
retains a 16.7 ms median frame interval on both backends. Unique scene geometries
fall from 2,483 to 1,788. This is a short local comparison, not a cross-device
performance guarantee.

## Environmental city sound

Add spatial ventilation, electrical hiss near displays, market kitchen steam
and nearby passing vehicles to the existing environmental audio. Districts
change the balance; underground, bathhouse and metro interiors have their own
filtered mixes. Train rumble and door air follow the actual service state.
Announcements, combat and pursuits lower the extra background layers.

The saved City ambience slider leaves rain and gameplay cues available at zero.
Seven fixed sources reuse the existing crowd buffer, with no new audio files,
per-object sources or music. Sound was unable to generate the instrumental clip.
See [audio behavior and checks](AUDIO.md).

## Blank sign backs

Sign artwork renders only on the front. Underground wayfinding, market and
interior signs, temple placards, highway signs and metro boards have plain
opaque backs. Their existing atlases and geometry are reused; the backings
share one material and add no textures or lights. Framed storefronts, news
boards and advertisements retain their solid housings. The suspended CITYWIRE
screen now has a single broadcast face with a blank rear. Front-facing digital
glow stays intact.

Thirteen local browser checks pass across WebGPU and forced WebGL, including
GPU pixel checks of the actual underground sign atlas and CITYWIRE rear faces,
front presenter animation, advertising glow and speech controls. Localhost
front/back screenshots also confirm the reported underground sign is corrected.

## Terminal-style newscaster

The newscaster now prioritizes available Natural/Enhanced voices, restores
normal pitch and uses measured public-address phrasing. Add a persistent voice
selector and preview to the pause menu, handle late or missing voices, stop
previews on resume/mute, retain captions without speech support, and align
estimated mouth timing with the speaking rate. Six unit and seven local browser
checks pass. This uses browser/OS voices; the unavailable Sound catalog prevented
a new recording, and actual terminal reverb remains outside this implementation.

## Digital city advertising

Add campaign-coloured LED glow to street ads, tower panels and the Octant, plus
accent-matched glow on storefront and news billboards. Share one 256×256 mask
and cached materials, instance facade halos at near/middle LODs, preserve the
image centre and respect depth occlusion. Keep glow out of grapple raycasts.

Replace the repetitive glowing text-box ads with eight fictional campaigns,
four original photographic assets and layouts for tall, wide, square and ribbon
screens. Rebuild 22 street cabinets and the four-face Octant display; cover the
48 blank Blender tower ad panels with instanced artwork. Clean up storefront
and entrance typography. Share 32 immutable campaign maps, rotate at 19–28-second
intervals and stop hidden/paused scheduling. Keep live CITYWIRE feeds working.
See [ADVERTISING.md](ADVERTISING.md) for actual captures, asset provenance and
the bounded texture budget.

Four new advertising browser cases, five CITYWIRE regressions and sixteen
related unit checks pass locally. Both WebGPU and forced WebGL are covered,
including actual rendered pixels, stable texture reuse and pause/visibility
gating. Production build and typecheck pass; lint retains its unrelated warning.

## Clear city projections

Remove all eight decorative hologram advertisements, including the Kabuki koi
cone, floating rings and wireframe figures, plus three rooftop hologram beacons.
Delete their geometry construction and animation updates. Preserve the legacy
random sequence so later city placement stays stable for existing world seeds.
The runtime rebuild passes; local Chromium visits all eight cleared locations
on WebGPU and forced WebGL without browser errors. Kabuki and Neon Mile captures
confirm the cleared view.

## Civilian street cars and instruments

Replace the repeated civilian body with six original models: Sable coupe,
Mica hatchback, Regent sedan, Morrow taxi, Tender van and Forge pickup. Each has
two finishes and distinct handling. Fit the driver inside each cabin, move the
cockpit camera behind the windshield and hide the avatar when the chase camera
is forced too close. Move vehicle instruments to a compact lower-left dial,
calibrate MPH to actual motion, and add fuel, direction, trip miles and warnings.

Four geometry/readout unit cases and four local browser cases pass on WebGPU
and forced WebGL, covering all six cabins, actual acceleration/braking/reverse,
recovery and responsive instrument placement. Shared geometry, two LODs and
bounded wheel/HUD updates keep the added detail controlled. See
[STREET-CARS.md](STREET-CARS.md) for actual captures, design and rendering bounds.

The targeted suite totals 17 unit cases and 20 local browser cases, including
the existing long-drive, police pursuit and flatline recovery checks. All pass.
Production build, typecheck and the refreshed standalone-package smoke pass;
lint retains its existing unrelated warning.

## The underground houses

Replace the two sparse safe rooms with Low Signal's gang lounge and office,
Drainage Six's shelter/clinic and Deadbolt's weapon/salvage exchange. Eight named
contacts and 28 residents populate the rooms. Add an original branching ledger
job, repeatable supply runs, persistent faction trust, three purchasable blade
variants, armour, medical services, a weapon locker and bounded rest rewards.
All four underground street exits work. Pickup/drop-off routing follows real
openings and furniture collisions. Fix repeatable cache payouts and save all
new progression through the existing export/import flow.

See [UNDERWORLD.md](UNDERWORLD.md) for locations, choices, prices, combat effects,
performance bounds and validation coverage.

Underground validation: 35 related unit checks and 17 local browser cases pass,
including the complete job/economy/save flow on WebGPU and forced WebGL, all
four exits, repeated entry, quality budgets, city-route preservation, combat,
death/recovery and portable saves. The fixture renderer uses 23 static batches
and a 4 MiB atlas; resident updates stop when hidden or paused. Production build
and typecheck pass; lint retains its existing unrelated warning.

## Persistent police pursuits

Police now carry visible batons. Six persistent cruiser officers can stop,
open a clear door, step out and approach on foot, with a three-crew response cap.
Cars wait until their officers return and board; a blocked door redirects the
return to the other side. Street officers also carry batons and walk back to
their patrol route after a chase. Short-reach baton strikes use the katana's
physical contacts, held blocks, timed parries, counters, clashes and guard breaks,
with one-handed poses and original procedural blunt-impact effects. Vehicle
hulls block strikes, and occupants are protected from foot melee. Shared meshes,
cached foot routing and the existing combat/audio pools bound the added work.

Fix the close-range pursuit transition that could return cruisers to an old
traffic coordinate. Cruisers now retain their position, follow connected roads,
match speed, attempt rear-quarter PIT contact and coordinate interception or
rolling blocks. Contacts use oriented hulls and relative velocity; steering
remains available during recovery. Lost-sight searches retain the last observed
position. Nearby wrecks remain visible and cannot respawn in front of the player.

See [POLICE-PURSUITS.md](POLICE-PURSUITS.md) for actual game captures, performance
bounds, current limits and acceptance coverage.

## FLATLINED death sequence

The static death card is replaced by a 4.2-second third-person courier collapse,
slow city motion, a desaturated scene and a delayed title. Fatal falls, combat and
vehicle trauma use the same transition. R/button recovery works throughout;
reduced motion shows a still pose immediately. Pause, focus loss, remapped
controls and respawn cleanup are covered. Shared geometry is retained across
deaths, and settled frames stop drawing. Wreck ejection checks wall clearance,
and destroyed cars no longer block entry prompts for usable vehicles.

See [FLATLINE.md](FLATLINE.md) for actual captures, implementation limits and
targeted acceptance coverage.

## What changed

Kabuki now also has an enterable AMEYU bathhouse, Cinder izakaya and Blue Hour
counter bar, plus 18 market fronts along Rain Alley and Cinder Lane. The lanes
connect through physical openings in Lantern Court's boundary walls. They add
food, shopkeepers, pedestrian destinations, stacked housing and street clutter.
The baths include reception, lockers, wash stations, two pools, steam, a ceramic
mountain mural and a dry lounge. All three interiors have local floor maps and
working exits. [Layout, controls and rendering notes](KABUKI-NIGHTLIFE.md).

Nightlife validation: 23 related unit checks and five local browser cases pass
across WebGPU and forced WebGL. They cover physical market connections, all
three interiors, bath payments/cancellation, health restoration, quality budgets,
real market visitors, stable geometry, exits and recovery, plus the existing
Lantern Court activity and pagoda traversal. The city retains 1,760 crowd agents;
24 are reassigned from Kabuki arterials into the market lanes. Shopkeeper detail
is capped at 8/12/18. All four new static sign atlases use 9 MiB of base RGBA
storage. The bath uses 20/48 steam billboards in one draw, with no offscreen
updates. The images in the neighborhood notes are actual game captures.

1. **A connected story route.** Night Dispatch → Mara’s Lower Grid water co-op
   → Jun’s Neon Mile exchange → Inez’s Federal roof registry. A marked street
   route reaches a nine-second exterior lift. Three neighborhood metro portals
   connect to the existing scenic loop, and four cyan grapple relays reach the
   roof. The lift has an open shaft and explicit floor collision.
2. **Movement and recovery.** Bounded movement sweeps, small stair risers,
   overhead collision, grapple target preview and forgiving authored anchors,
   landing feedback, smoothed vehicle steering/camera and swept vehicle motion.
   The existing R recovery path clears transit, interior, grapple and lift state.
3. **Purposeful city activity.** Residents have destinations and dwell periods,
   wait at crossings, visit shops and avoid nearby people and walls. Cars maintain
   headway, reserve junctions, respect crossing pedestrians and wait for a clear
   exit. Spatial buckets and coarser distant decisions bound detailed work.
4. **Consequences.** The original story, _The Last Clean Litre_, follows a
   neighborhood water dispute. Packing, transit fares, fragile cargo and reduced
   late payment create route choices. Public evidence builds community trust and
   opens a service skybridge; a private audit pays more and unlocks discounted
   transit. Mara, Jun and Inez remain recurring clients. Progress survives reload.
5. **Architecture.** Each of eight districts has three structural variants and
   three LODs. Kabuki adds an authored lantern alley, six timber shops, overhead
   cables, wet paving, service lanes, and an open pavilion with ten shallow steps.
   The expanded Blender kit contains 114 GLBs totaling 14,446,176 bytes; the largest
   model has 7,008 triangles. Editable `.blend` source and exporter are included.
6. **Public-player tools.** Beginner onboarding and the field guide explain the
   story route. Pause settings support remappable controls and validated JSON
   save export/import with a preview before replacement. An imported save cannot
   be overwritten by the old session’s pagehide autosave.

## Dispatch desk and game window

The website's game page now uses a cream-paper courier docket, red ink,
large typography and real street-level/skyline captures from Kabuki. The page
introduces the actual first delivery and Mara, Jun and Inez's route, with controls
in a compact expandable guide. It replaces the previous slogans and repeated
district cards. No game engine is downloaded before Play.

The loading screen, introduction and pause sheet share the dispatch identity.
The canvas fills the game window. The website toolbar hides during native mouse
capture and returns on Escape; its visibility never changes the canvas dimensions.
Pause settings, remapping and save tools scroll together on shorter displays.
The homepage responds to desktop and mobile widths, while touch-only devices
receive the existing keyboard-and-mouse requirement before any engine download.

Local browser verification covers the real embedded launch, photo switching,
laptop layout, mouse capture, toolbar visibility, fullscreen, exit/focus return,
short-screen settings access, remapping, save export/import, WebGL fallback,
blocked storage and loader recovery. Typecheck and lint pass, with one existing
unrelated lint warning. These interface checks do not claim new platform or GPU
performance qualification.

## CITYWIRE presenter and television

Mira Vex now has an original cyan-and-ink portrait with shaped facial planes,
detailed eyes, a tailored jacket, earpiece and lapel microphone. Five speaking
mouth shapes, blinking, breathing and a small tilt replace the prototype's
continuously flapping oval. A larger portrait, quiet studio, clear headlines and
lower third make the suspended Neon Mile screen legible from the street. The
broadcast appears on the front; the rear is a plain opaque panel.

The screen uses one layout texture and one cached expression atlas.
Expression changes use UV uniforms at up to 12 Hz and never reupload the atlas.
Low retains its one-second layout interval; Balanced and High retain their
existing limits. Offscreen and paused animation stops. On both local WebGPU and
WebGL runs, 4.02 seconds produced 43 expression updates and four layout uploads,
with the atlas texture version unchanged. Mouth and blink changes alter hundreds
of rendered pixels; front/rear checks now verify the rear is opaque and blank.

Screen, captions and nearby system speech now select the same report. Pending
speech holds a resting mouth; actual start, available word boundaries, end and
cancellation update it. New reports cancel old speech and ignore stale callbacks.
Text-driven mouth timing is approximate and depends on the OS voice; muted or
distant screens retain a silent performance. No music or show assets were added.

The five TV browser cases pass locally, covering both renderers, actual pose
pixels, upload budgets, offscreen/pause suspension and controlled speech events.
Twenty targeted unit checks cover performance scheduling, game state and the
new presenter timing/headline logic. Existing incident/recovery and normal-URL
isolation browser regressions also pass. The refreshed standalone package passes
its TV, movement, architecture, combat and metro smoke checks with no browser
errors. Production build and typecheck pass; lint has its existing unrelated
warning. Hosted Mac/Windows checks remain separate from these local results.
See [artwork and implementation notes](CITYWIRE.md).

## Skyline vehicle artwork

Sky traffic now uses four original manufactured silhouettes: Kestrel coupe,
Morrow taxi, Haul cargo carrier and Aegis police interceptor. Tapered bodywork,
framed glass, mirrors, door seams, wipers, grilles and recessed lights replace
the old stacked cuboids. Four ducted lift fans have rotating blades, intake lips,
outlet grilles and attached pylons. The underside has battery cases, rails,
cooling ribs, power conduits and folded landing skids. Police have AIR SUPPORT
markings, stabilizing fins, a lightbar and a physical searchlight housing; the
search cone now remains attached to the lamp during idle sweeps as well as pursuit.

Civilian aircraft face their direction of motion, fixing the sideways model
orientation, and cruise movement is reduced to a subtle 12 cm displacement.
The nine civilian sky cars, four aerial police and 64 elevated-road vehicles
retain their existing simulation and population budgets. Elevated-road traffic
uses wheeled versions of the body kit with its working brake lamps.

Shared near/far geometry uses six draws for nearby civilian aircraft, eight for
police, and four/six at distance. Near aircraft have 3,348–3,608 triangles and far
aircraft 528–552. There are no added dynamic lights, shadow maps or animated
textures. Existing actor culling, pause and quality tiers remain active.

Twenty-seven related unit checks and 17 distinct local browser cases pass,
including both graphics backends, underside render checks, repeated LOD changes,
stable city geometry, heading, pause, searchlight/grapple and highway regressions,
delivery guidance and automatic WebGL fallback. Production build and typecheck
pass; lint retains its existing unrelated warning. Hosted desktop CI is separate.
See [the model gallery and rendering notes](SKY-VEHICLES.md).

## Vehicle visibility during long drives

Parked cars and motorcycles previously remained children of their original
building chunk. Driving beyond that chunk's streaming radius hid the whole
vehicle despite its own visibility flag remaining on. Both now live alongside
moving street traffic, where the existing actor budget culls them by their
current position. Distant parked vehicles still disappear at the normal actor
radius and return where they were left; no city-wide visibility override is used.

The regression drives each vehicle more than 400 metres using normal controls
on default WebGPU and forced WebGL, verifies actual mesh draws after the original
block hides, switches cameras, parks and returns, re-enters, and changes graphics
profiles. Setup selects a collision-clear perimeter route; driving, braking,
damage and native mouse capture remain real. The pre-fix car case reproduced
the invisible-but-undamaged vehicle after 444 metres.

All four long-drive cases passed locally, alongside the existing avatar reuse,
vehicle services/recovery and normal-runtime isolation checks (seven browser
cases total). The game build, typecheck and lint passed; lint retains its existing
unrelated warning.

## Kabuki temple skyline

Six pagodas now cascade across four authored Kabuki blocks, replacing twelve
procedural towers. The seven-tier Thousand Eaves rises to 225 m, above the
five-tier Amber Bell and Sky Mirror. Lantern Crown rises behind the existing
pavilion; two smaller votive towers complete the district silhouette. Original
Blender modules interpret the supplied pagoda reference through tapering roofs,
lifted eaves, timber brackets, illuminated screens and ringed finials.

Three signed southern approaches lead up 16 cm stairs to public terraces,
with tea/craft houses, stone lanterns, pines and raked gardens. Existing residents
adopt tea and temple walks within the same population budget. Minimap temple
icons give the precincts a recognizable position. Halls remain closed; the
terraces and exterior galleries have physical collision. Conservative roof
bands stop clipping without pretending sloped tiles are flat landing platforms.

Skyline LODs persist beyond the street chunk radius, with a maximum of four
model draw calls per pagoda. Static props are instanced, signs share one atlas,
and no dynamic lights are added. The expanded architecture and botanical kit is now 13.78 MiB (see above).
The `.blend` includes editable assembled examples; the exporter provides all
three module LODs.

Skyline validation includes four additional unit/asset checks, real keyboard
ascents and descents at all three terraces, ground-route collision clearance,
resident route adoption, distant LOD visibility, stable scene geometry and
physical grapple attachment on WebGPU and forced WebGL. All 75 unit/asset checks passed. The complete local run passed all 32
existing gameplay cases, including both 180-second renderer traversals with
no browser errors and a stable 2,202 scene geometries after warm-up. Its new
route audit exposed two pedestrian clearances; after moving the small west
pagoda and routing the courts around gate pillars, both shrine cases passed
on WebGPU and forced WebGL. The game build, typecheck and lint also passed
(lint retains one unrelated existing warning).

Mac/Windows CI is being rerun for the final update. The preceding melee
commit passed locally but its hosted run exposed a Windows skybridge traversal
failure and two Mac WebGPU combat timing cases. Hosted compatibility is not
claimed until the new run finishes; see the PR for its current status.

## Katana duel follow-up

The player's blade and nearby city opponents now share wind-up, active contact,
and recovery phases. Swept blade segments determine hits and weapon contacts;
clicking no longer applies immediate damage. Crossing active blades can clash.
Holding right mouse or Q raises a directional guard, including a high guard for
descending cuts. Raising it within 160 ms of contact can parry, deflect the
opponent and open a short, faster counterattack. A 560 ms rearm delay prevents
guard spam from continuously renewing that window. Guard strength is separate
from sprint stamina: blocking drains it, exhaustion breaks guard, and resting
without guard restores it. A recovery input buffers at most one follow-up cut.

Both sides render the contact pose using two articulated arms, a shared curved
blade, draw/sheath motion, a brief impact hold and recoil. Small pooled sparks
appear at steel contacts. Original procedural swing, cloth/impact, steel ring and
scrape sounds vary between hits, pan and attenuate by position, and respect master
volume, mute and pause. They are synthesized effects, not recorded Foley.
Combat supports the existing NPCs; online multiplayer is outside this change.

Detailed combat is limited to the player and twelve nearby actors, with at most
three AI attackers winding up at once. The simulation uses substeps of at most
1/120 second, shared geometry, thirteen preallocated rigs, thirty-six spark slots,
and no new dynamic lights. Audio caps concurrent voices at ten and caches three
variants per cue. Pausing, switching equipment, entering travel and recovering
clear held inputs or pending attacks as appropriate. The new guard binding
migrates existing control layouts, including layouts that already use Q.

Dedicated unit checks cover contact timing, all three guards, rear attacks,
parries/counters, crossing blades, wall/range rejection, guard breaks, input
buffering, frame-rate consistency, AI limits, control migration and audio bounds.
Browser cases exercise mouse/keyboard duels, crowd opponent AI, playback/mute,
pause, equipment switching and recovery on default and forced-WebGL renderers.

## Live guidance and patrol follow-up

Active courier pickups/drop-offs and research objectives have a live minimap
route, remaining path distance, walking/transit ETA, destination and next action.
A collision-aware grid and explicit metro/lift/grapple links minimize estimated
travel time. Fare availability changes the available connections; the dispatcher
and Kitsune rack are both pickup choices. Indoor objectives use a local map.
Route fields are computed in bounded cooperative slices and reused as the player
moves. Estimates cover mapped walking/transit connections, not arbitrary driving,
parkour or unpredictable traffic delays.

Patrol searchlight cones no longer intercept grapple rays. Fixed building
surfaces and authored anchors are hookable; vehicle hulls remain occluders but
cannot take the grapple lock. Interceptors use bounded acceleration, braking,
turning and climbing, bank through turns, orbit instead of hovering directly
over the player, and retain a last-seen search before smoothly resuming patrol.

`veilrun-routing-flight.test.ts` checks collision detours, transfer costs,
vertical connectivity, pickup selection, boundary handling and flight limits.
`veilrun-guidance-flight.spec.ts` checks live pickup/drop-off distance, real
searchlight interference, independent aircraft motion, rooftop guidance and
interior tasks on the actual renderer. The searchlight regression confirms the
original cone geometry intersects the aim ray before verifying the real grapple
attaches to the building relay instead. The tracked objective follows the most recent task
interaction, so an existing story does not take over a newly collected parcel.
Kira now stands on the market pavement rather than inside its exterior volume.

The follow-up passes 49 unit/asset checks, typecheck and nine new browser cases;
the existing relay, skybridge and vehicle regressions also pass locally.
A browser audit sampled 8527 positions along routes to all six courier
destinations in seeds 731204 and 42, with no player-capsule collisions or browser
errors. Routing uses the same 0.72m clearance radius as the player. Lift and metro
distance include the unfinished ride; the remaining rail line follows the train’s
actual eased progress. Indoor transfer directions explicitly show the next step.

## District expressways

The disconnected overhead strips are replaced by a four-lane District Orbital,
the Neon Mile Express and Federal Spine, and eight directional ramps. Four outer
flyovers carry the opposing movements above the ring. The two expressways cross
at 70m and 82m; the ring runs at 64m. Ramps stay below an 8% grade and share exact
positions and tangents at their graph joins. Acceleration lanes remain level
until they separate, and descending ramps return to road level before merging.

Continuous deck ribbons, concrete medians, shoulders, lane arrows, expansion
joints, box girders, reflective barriers, Kabuki noise screens and eight signed
approaches replace the floating planks. Portal and cantilever supports avoid
street lanes, entrances, towers and lower decks. Procedural buildings reserve
the overhead right of way before their district models are placed. The minimap
draws the actual road and ramp paths. Decks support walking, landing and grappling;
barriers and undersides participate in the player collision sweep. Patrol flight
also includes highway and gantry clearance in its roof lookahead.

A fixed population of 64 cars and vans follows directed lane connections rather
than wrapping open curves. Traffic accelerates, brakes for bends, holds headway,
shows brake lights and reserves a gap before entering a merge. These are ambient
motorway vehicles; street vehicle driving remains a ground-level system.
Static road geometry is grouped into spatial sectors and three shared material
batches per sector. Signs share one immutable atlas; the network adds no dynamic
lights or shadow maps. Traffic uses bounded substeps under the existing activity
gate, while vehicle rendering is limited to the nearby actor radius.

`veilrun-highways.test.ts` verifies lane continuity, grade and city bounds,
clearance, ramp/median collision, and ten simulated minutes without vehicle
overlap or gridlock. `veilrun-highway.spec.ts` exercises real deck landings,
keyboard movement up a ramp, barriers and live traffic on WebGPU and WebGL.

## Acceptance and reproducibility

`tests/browser/veilrun-route.spec.ts` walks routes with keyboard input and uses
an orientation-only camera helper. It never teleports between delivery goals.
The Kabuki test sets up once at its gate, then walks the lane, pavilion steps,
porch and both service passages. The metro route uses actual entrance, stair,
boarding, fare and exit handlers before firing at every grapple relay.

`veilrun-activity.spec.ts` observes real residents moving and dwelling at shops.
`veilrun-public.spec.ts` exercises remapping, export, invalid imports and restore,
then repeats district traversal/pause cycles for 180 seconds per renderer.
It captures diagnostics and browser errors, with a post-warmup geometry check.
The default renderer may fall back to WebGL on machines without WebGPU; the
second run explicitly forces WebGL2. A passing default run alone does not prove
hardware WebGPU availability.

The GitHub workflow runs this acceptance suite on macOS and Windows and uploads
the JSON and failure artifacts. Inspect the new PR’s checks for results. Local
and CI compatibility tests are separate from consumer-hardware qualification.
On hosted Windows, a real-browser probe records adapter identity and compares
the default, SwiftShader and D3D11 WARP drivers at 1280×800 with Low detail.
The acceptance run uses the fastest valid driver with native mouse capture and
actual keyboard movement. The artifact retains every measurement; gameplay
timing, collision limits and test assertions are unchanged. Software-rendered
CI is a functional compatibility check, not a consumer-GPU performance result.
Existing starter-contract, vehicle, interior, undercity, event, storage failure
and loader recovery tests remain part of the local regression suite.

Unit checks cover traffic conflicts and stopped queues, crossing changes, shop
dwell, wall/neighbor avoidance, saved choices, payment, one-time completion,
key swaps and invalid saves. Asset tests inspect the real GLB bytes, distinct
geometry, LOD ordering, checksums, bounds and download budget.

Local acceptance passed all 29 browser cases across the feature and targeted
regression runs, plus 38 unit/asset cases, including
both continuous delivery routes, Kabuki access from the public street, the
unlocked skybridge and repeated vehicle entry. The skybridge test was corrected
to await native mouse capture before sending movement. Two additional checks
passed with the exact full Chromium distribution used by CI. CI uses Chromium’s
full-browser headless mode after the separate headless shell failed initial
mouse capture on its Mac runner; no pointer-lock or gameplay state is faked.
The delayed-frame regression blocks the browser for four seconds, then requires
real keyboard movement to finish. Its short stuck check measures simulation
time; unchanged wall-clock route deadlines still detect permanent freezes.
Failure reports include browser errors, visibility, pause state and physics
counters, with screenshots from the dedicated compatibility configuration.
Automatic WebGL fallback is also exercised with WebGPU unavailable, requiring
native keyboard movement and a renderer initialized without multisampling.
The staircase controller brakes and settles with real key releases before
checking its final position. It also passed a local 12× CPU-slowdown run without
changing its position tolerances or collision rules.

## Walkable City Loop stations

Entrance A now leads into one connected vestibule, stairway and platform.
Sixty 20 cm treads descend 12 m; the player walks them in both directions.
Platform edges block falls onto the rails, and carriage seats, columns and
closed doors are solid. Teal lighting leads to Platform 01; amber signs and
stair rails lead back to the street. The station minimap shows both levels and
active delivery guidance follows the stair opening and train door.

A 48-second service cycle controls train arrival, deceleration, door opening,
a 14-second boarding window, door closing and departure. World-space boards and
the compact HUD use that same clock. Platform-side doors open after the train
stops; occupied doorways hold them open. Walk through any of the three car doors
to choose a destination. A confirmed trip charges once, closes its doors before
moving, and leaves WASD/mouse available inside the carriage. Arrival opens onto
the destination platform, facing its exit. Cancelling or lacking the fare keeps
the passenger free to walk back out. The estimated route cost includes the new
stairs and typical wait.

Station geometry and passenger body parts are instanced. Low uses up to 34
waiting/concourse commuters and 48 train passengers; High uses up to 64 and 72.
The ride cabin has 16–24 passengers. Some passengers sit; others wait beside the
doors, alight, or board after the exit lane clears. Pose updates run at 10 Hz,
boards upload only when their displayed text changes, and station activity stops
outside the metro. Existing procedural crowd ambience now follows the station
and carriage, including the audio mute and volume settings. No soundtrack was
added. Entrance transitions and the scenic rail journey still use the game's
separate interior spaces; this does not excavate the entire city terrain.

`veilrun-metro.test.ts` covers service timing, doorway obstruction, all 60 treads,
every carriage's continuous capsule-clear doorway, obstacles and route guidance.
`tests/browser/veilrun-metro.spec.ts` uses keyboard input for the full descent,
boarding, cabin walking, arrival and street exit on WebGPU and WebGL. It also
checks board/crowd update limits, pause, ticket cancellation, an unaffordable fare,
held doors and graphics changes. The existing first-shift metro/grapple journey
now walks the stairs and carriage threshold instead of invoking stair transfers.

Local validation passed 82 unit/asset checks and seven focused browser cases:
complete trips on WebGPU and WebGL, held doors and insufficient fares, the full
first-shift metro/grapple route, in-transit guidance, recovery and normal-runtime
isolation. The production build, typecheck and lint passed (one existing
unrelated lint warning). The refreshed standalone package passed its asset,
movement, combat and metro smoke checks. Hosted compatibility remains separate.

## Character wardrobes and identity

Named residents, street crowds, shopkeepers, patrol officers and metro passengers
now share sixteen fictional portrait designs and twelve clothing silhouettes.
The kit varies skin tones, facial proportions, hair texture/style, stature,
glasses, facial hair and bags. Kabuki mixes kimono and haori/hakama with modern
clothes. Police have navy uniforms, caps, readable insignia, radios and duty belts;
federal officers, private security, medics, couriers and shopkeepers have their
own outfits. Occupation selects uniforms; heritage does not drive gameplay.

Appearance is keyed to identity and the saved world seed. Culling, graphics
changes and boarding a particular train car preserve the person's design. Walking,
sitting and falls use shared articulated meshes; katana sleeves and hands match
the opponent. Twelve garment and nine hair geometries are cached and instanced,
with at most 21 body/hair batches per crowd pool. Existing street simulation and
population limits remain in place. Details, art references, limits and the model
preview are in [CHARACTERS.md](CHARACTERS.md).

Local validation passed 85 unit/asset checks and 19 distinct browser cases for
characters, activity, katana combat, metro trips, fallback, recovery and normal-URL
isolation. Both 180-second district traversals
finished without browser errors and retained 2,407 scene geometries after warmup.
At 1280×800 on this Mac, Low detail recorded a 16.67 ms median of 37 rolling
frame-time samples on each backend. These are local smoke measurements, not a
promise of 60 fps on other hardware or a substitute for per-frame latency
percentiles. [Recorded sample summary](benchmarks/0.13-characters-smoke.json).
Production build, typecheck and lint passed, with the existing unrelated lint
warning. The refreshed standalone package passed movement, combat, character and
metro smoke checks. Hosted Mac/Windows checks remain separate.

## Measured rendering sample

The measurements below predate the character wardrobe update. See
[CHARACTERS.md](CHARACTERS.md) for its additional geometry and batching limits.

Apple M2, 16 GiB RAM, macOS 27.3, Chrome 159.0.8154.59, WebGPU, 1440×900,
seed 42, Auto detail, audio off. Each sequential run used a 2.4-second warmup
and one ten-second stationary sample at the Neon Mile spawn. Runtime code was
unminified for readable CPU profiles. No other game browser was running.

| CPU slowdown | Mean frame interval | 95th percentile | Draw calls | Detail   |
| ------------ | ------------------: | --------------: | ---------: | -------- |
| 1×           |            16.64 ms |         16.7 ms |        908 | Balanced |
| 4×           |            19.63 ms |         33.4 ms |        697 | Low      |

Caching immutable tower world matrices reduced the 4× sample mean from
24.65 to 19.63 ms with the same ending detail and draw-call count. The 95th
percentile stayed 33.4 ms. These are short animation-frame samples, not GPU
timestamps or guaranteed performance on other devices. The three-minute local
traversal runs recorded a stable scene geometry fingerprint on both WebGPU and
WebGL2, with uploaded geometry increasing from 1,061 to 1,069 after warmup as
previously unseen actors entered view. Neither run logged a browser error.

Raw summaries and method details: [benchmarks/0.13-webgpu.json](benchmarks/0.13-webgpu.json).
Reproduce using `scripts/profile-neon-district.cjs` as described in
[PERFORMANCE.md](PERFORMANCE.md); set `NEON_PROFILE_LOCATION=kabuki` to sample
Lantern Court instead of spawn. Restore the normal minified game build afterward.

## Performance boundaries and remaining release work

WebGPU and WebGL use the same assets. Instancing, shared materials, LODs,
scheduled display updates and capped nearby activity remain in place. Kabuki
uses three local lights at most, disabled on Low; lanterns share emission
materials. Human, equipment and wheel meshes share geometry; vehicle entry
reuses its driver avatar. The sustained tests record both rendered resource
counts and the scene geometry fingerprint to distinguish first-time GPU uploads
from new allocations. WebGL compatibility initializes without multisampling to
reduce software-rendering cost; WebGPU retains its existing anti-aliasing. This
policy is selected before scene setup and does not mutate live framebuffers.
Low, including Auto's Low tier, adapts backing resolution between 36% and 72%
after sustained slow frames, then restores detail gradually. Auto only promotes
back to Balanced after recovering Low's full resolution. The HUD remains at
viewport resolution, and simulation uses its normal fixed steps. Diagnostics
and CI samples record actual rendering dimensions alongside the backend.
Geometry is still allocated at startup rather than streamed out of
memory. Three variants increase visual variety but do not make every tower
unique. Interiors use separate coordinate spaces, and shopfronts are service
counters rather than complete explorable homes.

Before a general release, qualify sustained play on identified Mac and Windows
consumer hardware, including memory/thermal behavior and browser-specific GPU
support; extend route coverage across every procedural entrance and seed;
balance the economy and faction progression; and review audio/accessibility.
Touch, controller support, accounts and cloud saves are outside this desktop
iteration. The broader design brief remains a product roadmap, not a list of
features silently claimed complete by this update.

## Solid rooftop landings

- Regular roof and terrace grapples approach outside the wall, clear the lip,
  then release above a clear landing patch. Wall anchors retain manual release.
- Instanced service decks cover ordinary tower collision caps, with flush edge
  markings and panel seams. This closes the unsupported band on tapered towers.
- Falling body contact resolves before rope correction. Solid beams and roof
  edges catch the player, and an invalid move restores all three coordinates.
- Lift-roof plant rooms have colliders; landing selection avoids obstructions.
- Details and acceptance scope: [TRAVERSAL.md](TRAVERSAL.md).
