# NEON DISTRICT — Afterhours 0.11.4 / Live City Crime

Browser-native Three.js cyberpunk city. WebGPU is attempted first, with WebGL 2 fallback. All rendering and gameplay simulation run on the visitor's local hardware.

## Run on macOS
1. Extract this ZIP into a new folder.
2. Double-click `start.command`.
3. The launcher starts a local Python HTTP server on port 8039 by default (or the next available port).
4. Click **ENTER THE CITY**.

An internet connection is required for the pinned Three.js CDN and Google Fonts.

## New Build 0.11.1 systems
- Added a perimeter elevated air-highway ring at approximately 88m, multiple cross-city east-west, north-south and diagonal expressways, guardrails, lane lights, support pylons and 72 autonomous flying cars distributed across the network.
- Flying air-highway cars and aerial police interceptors are valid grapple anchors. The grapple stores a moving vehicle-local anchor, so the tether follows the target while it moves.
- Added a police warrant system triggered by vehicle theft, katana assault and vehicular assault. Warrant heat rises to five levels.
- Police officers, cruisers and aerial units detect and pursue the player while within radar coverage. Leaving every police radar switches the status to SEARCHING; after a short lost-signal grace period, the warrant dissolves.
- The minimap displays police radar circles, a last-known-position search zone, and the player's red/amber wanted marker.
- Player-driven cars and motorcycles have chassis health. High-speed impacts with buildings, vehicles and pedestrians damage the vehicle; zero health triggers an explosion, wreck state and later recovery replacement.
- Vehicle impacts test a swept segment along the vehicle's movement, apply per-pedestrian health damage, and launch pedestrians with gravity, friction, spin and a timed ragdoll recovery state. This is a lightweight local gameplay simulation, not a full rigid-body physics engine.

## New controls
No new controls are required. Existing controls remain: WASD to move/drive, Shift to sprint/nitro, F grapple, Space to break away, E interact/enter/exit, C vehicle camera, 1–3 equipment hotbar, R respawn.

## Previous systems
Preserves the city districts, Neon Mile advertising canyon, Kabuki Ward torii, Federal District, crowds, combat NPCs, cars, motorcycles, metro loop, panoramic metro ride, food stalls, CityWire displays, rain/crowd ambience, day/night cycle, weather, fuel, nitro, katana and courier contracts.

## Notes and limitations
- Warrant detection uses local proximity radar around simulated officers, patrol cruisers and aerial units. It is not a line-of-sight perception or networked police dispatch simulation.
- Crowd and named pedestrian knockback are impulse-driven approximations with gravity, bounce, drag and spin; they are not a full skeletal ragdoll solver.
- Air-highway cars follow a closed procedural route and are grappleable moving anchors; they are not player-drivable in this build.
- The project uses local browser CPU/GPU resources. No cloud AI or per-player GPU streaming is required.

## Validation
JavaScript ES-module syntax, HTML ID references, import-map JSON, launcher syntax and ZIP integrity are checked during packaging. Actual visual GPU playtesting still needs to be performed on the target Mac.


## Build 0.11.1 updates

- Warrants clear immediately on player death (combat or fatal fall) and on manual respawn.
- Aerial police searchlight beams now aim at the courier's current world position. They do not use the grapple anchor, so grappling a moving car cannot drag the searchlight target away from the player.
- Elevated road network expanded with multiple cross-city east-west, north-south and diagonal expressways; each route has its own two-way live traffic stream.
- Local Web Audio synthesis adds vehicle engine/rev sounds, motorcycle engine pitch that follows speed, pursuit police sirens with spatial panning, and a low city-traffic ambience. Audio begins after the user clicks ENTER THE CITY and follows AUDIO ON/OFF.

Controls and gameplay systems are described in the Field Guide. No external sound files are required.


## Highway rendering optimization

Repeated roadway decks, barriers, lane guides, center markers and support pylons are now InstancedMeshes. Cross-city road expansions therefore add a small fixed number of draw calls per route rather than one draw call per segment.


## Build 0.11.2 — Hidden Undercity & Alley Hideouts
- Added four disguised access hatches hidden in alleys across Lower Grid, Kabuki Ward, Neon Mile and the Federal District. They are discoverable by walking close and using E; subtle violet marks are shown on the surface map.
- Added a separate below-ground service network at -18m: connected east-west and north-south maintenance corridors, branching passages, pipe runs, drainage chambers, cable trays, emergency lights, and two concealed hideout rooms.
- The Low Signal Safehouse and Drainage 6 shelter can be used to hide. Entering the undercity blocks surface police radar; activating a hideout marks the courier as signal-shielded, restores a little health and stamina, and increases warrant dissipation once the search grace period ends.
- The minimap switches to a local undercity plan while underground, showing the corridor network, hideout rooms, surface exits and current player position.
- Use E at the ladder prompt to return to the same alley access point. R remains the manual respawn/unstuck key.

## Undercity controls
- Explore with WASD and mouse as usual.
- Press E at a concealed municipal hatch to enter.
- Press E at a hideout to activate the signal shield.
- Press E at the surface ladder marker to return to the street.
- The grapple remains disabled underground, like other interiors.

## Notes and limitations
- The underground is a separately rendered, locally simulated interior layer rather than a fully continuous voxel excavation beneath every building. It is connected to the surface by four alley access points.
- Police radar is blocked while below ground; warrant heat continues to dissolve after the existing off-radar grace period, faster after using a safehouse.
- Tunnel wall collision is handled by explicit rectangular wall volumes, while floor support uses the undercity level plane.


## Build 0.11.3 — CITYWIRE Streetcast Audio
- Added proximity-triggered reporter speech for the suspended CITYWIRE news bridge above Neon Mile. The fictional broadcast script follows the active on-screen CityWire crime/civic story, with Mira Vex identified as the night anchor.
- The reporter voice becomes audible within approximately 168m of the screen, with utterance volume attenuated by distance. The caption panel displays the matching headline and anchor identity while in range.
- Speech starts only after the player enters the city and the audio system is enabled. It uses the browser/operating-system SpeechSynthesis voice locally; no remote TTS service or audio downloads are used. Available voice quality and accent vary by browser and installed system voices.
- Speech is cancelled when the player leaves the broadcast area, enters an interior, dies, or mutes audio. New stories are spoken once after the previous report finishes.
- If browser speech synthesis is unavailable, the nearby caption panel explains the limitation rather than silently pretending the voice is playing.

## CITYWIRE audio notes
- Recommended browser: current Chrome on macOS or Windows with an English system voice installed.
- Click ENTER THE CITY to satisfy browser audio activation, and keep AUDIO ON enabled.
- The Web Speech API does not expose a Web Audio node for true 3D positional panning. This implementation uses distance-based speech volume and a matching on-screen subtitle; it is not a binaural/spatialized recorded voice.


## Build 0.11.4 — Streets, Safehouses & Live City Crime
- Road surfaces, guide strips, lane paint and crosswalks are generated after the building footprint pass and clipped to actual building geometry; road markings are clipped by their full rectangle extents. This prevents roads and street paint from visually running into façades.
- Alley hatch frames are narrowed and cleared of obstructing props; district labels, stair treads and lighting make the surface access points readable. Undercity branches and safehouse openings are widened and aligned, with brighter doorway frames.
- A local ambient mugging system stages incidents between existing crowd agents in Lower Grid, Neon Mile and Kabuki Ward. Victims raise their arms and lose a bag, suspects flee, and nearby police officers respond.
- Each incident creates a live CityWire headline and reporter script. The giant suspended news bridge and district news boards refresh immediately; Mira Vex reads the incident when the player is near the broadcast screen. Crime locations pulse red on the minimap.
- All incidents are fictional, simulated locally and not sourced from real-world news.
- Fixed a suspended CityWire startup reference (`storyIndex`) and restored the missing `src/style.css` referenced by the HTML.
- Added the macOS launcher for port 8039.
