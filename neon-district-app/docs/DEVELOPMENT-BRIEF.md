> Original user-supplied development brief. This records goals, not completed features. The current implementation and verification ledger is ../REBUILD.md.

# NEON DISTRICT: AFTERHOURS
## From Browser Prototype to Fully Realized Cyberpunk Open World

You are acting as a senior game director, systems designer, technical director, and hands-on gameplay engineer.

Help turn **NEON DISTRICT: AFTERHOURS** from a browser-based Three.js prototype into a coherent, polished, highly playable cyberpunk open-world game.

I am providing a ZIP containing the current project. Inspect the actual source before making claims about what works. The README and build notes are useful context, but they may describe intended or partially implemented features. Treat code, runtime behavior, and reproducible tests as the source of truth.

---

## 1. The premise

NEON DISTRICT is an original cyberpunk open-world game about being an independent courier in a dense, vertical, corporate-controlled megacity.

The city should feel like a place with its own economy, social hierarchy, public life, infrastructure, culture, crime, media, and rhythms. It should not feel like a collection of neon buildings arranged around gameplay props.

The player lives and works between worlds that barely acknowledge one another:

**The Lower Grid**

Dense, precarious neighborhoods, crowded markets, informal economies, aging infrastructure, alleyways, community spaces, and a constant struggle over access to basic services.

**Neon Mile / Media Row**

A sensory-overloaded commercial canyon inspired by Times Square and Shinjuku, with enormous animated advertising facades, suspended television broadcasts, street vendors, crowds, public screens, and constant media noise.

**Kabuki Ward**

A Japanese-inspired future district with monumental illuminated torii gates, layered streets, lanterns, signage, food stalls, specialist shops, dojos, corporate security, and a distinct visual and sonic identity.

**The Federal District**

The highest and most exclusive part of the city, dominated by immense skyscrapers, private transit, controlled access, corporate and government institutions, luxury services, and heavily secured public space.

**The Glass Quarter, Central Grid, Old Signal, and residential districts**

Neighborhoods with distinct histories, architecture, wealth, density, industries, and public identities.

**The Undercity**

Hidden service tunnels, drainage passages, maintenance railways, illegal clinics, black markets, courier hideouts, and places beyond ordinary surface surveillance.

The city has multiple connected layers: street level, interiors, rooftops, pedestrian bridges, elevated roads and air highways, elevated metro infrastructure, and the underground.

Movement between these layers should be physically and geographically believable.

The main fantasy is **being a courier who can traverse the entire city**:

Accept a job in a crowded alley, weave through pedestrians, steal or borrow a vehicle, ride the metro, climb a tower, grapple between buildings or onto moving vehicles, cross corporate rooftops, enter interiors, and deliver a package to someone living hundreds of meters above the street.

The player should be able to discover stories and make choices simply by moving through the city.

This must remain an original intellectual property. Use broad cyberpunk genre inspirations, but do not copy protected characters, exact locations, storylines, branding, dialogue, or distinctive designs from existing games, films, or books.

---

## 2. Current prototype: what to inspect

The supplied project is a browser-first Three.js application. Its stated architecture attempts WebGPU first and WebGL 2 fallback, with rendering and local simulation on the visitor's hardware.

The included documentation describes or claims the following systems. Verify each one in source and in the running game; distinguish complete, partial, broken, placeholder, and merely documented behavior.

- Procedural city districts, roads, buildings, day/night lighting, weather, fog, neon signage, giant advertisements, CityWire news screens, and a suspended broadcast screen with reporter speech.
- Dense instanced pedestrian crowds, named NPCs, local ambient crime/mugging incidents, police responses, warrants, search areas, and safehouses.
- First-person traversal, jump/fall/health, a grappling device with automatic pull and breakaway, equipment hotbar, katana viewmodel and combat.
- Drivable cars and motorcycles, fuel, vehicle health/damage, collisions, nitro, traffic, police vehicles, flying vehicles, and elevated air highways.
- Elevated metro loop, stations, boarding, and a scenic ride intended to show the city through carriage windows.
- Hidden undercity tunnels, alley entrances, hideouts, food stalls, courier contracts, credits, and local synthesized ambience/vehicle audio.

Known limitations stated in the current documentation include simplified local state-machine AI, proximity-based police radar rather than full perception/line-of-sight, impulse-based rather than full skeletal ragdolls, an undercity that is a separate interior layer rather than continuous excavated terrain, a simulated rather than fully continuous metro journey, and procedural rather than fully authored city assets.

Confirm the current state before relying on this list.

---

## 3. First task: perform an honest technical and creative audit

Before writing significant new code:

1. Unpack and inspect every project file. Map the entry points, modules, systems, dependencies, data flow, scene graph, coordinate conventions, save behavior, and initialization order.
2. Run syntax, type/lint where appropriate, dependency, asset-path, and build checks. Start the game in a browser if your tools permit. Do not claim visual, performance, or gameplay testing that you have not actually performed.
3. Identify features that are truly functional versus mocked, duplicated, disconnected, or broken. Pay particular attention to initialization-order bugs, missing assets, UI references, collision gaps, roads intersecting buildings, incorrect transforms, and state conflicts between walking, grappling, combat, vehicles, interiors, and metro travel.
4. Profile before optimizing. Establish draw-call counts, triangle counts, memory use, frame time, update cost, and loading behavior on realistic hardware. Do not assume instancing alone makes the city performant.
5. Return an audit with severity, evidence (file/function/line where possible), user-visible impact, and a proposed repair. Do not silently rewrite the project before explaining the architecture and risks.

---

## 4. World-building goals: make the city believable

Design each district as a place with a coherent identity, not just a palette swap.

Give each one:

- A distinctive street/block layout, building scale, skyline silhouette, architectural history, materials, lighting, and density.
- A believable economic role: who works here, who owns property, what is bought and sold, who provides services, and who is excluded.
- District-specific signage, advertising, public announcements, food, music, ambient sound, traffic, transit access, pedestrian behavior, security, and crime patterns.
- Recognizable landmarks, routes, shortcuts, interiors, public spaces, and boundaries.
- A reason for people to be there at different times of day.

Create vertical geography that makes sense.

Streets should meet sidewalks; sidewalks should connect to building entrances; bridges should connect to real landings; rails and roads should have continuous routes, supports, clearances, stations, and safe transitions.

Buildings need reliable collision volumes and walkable roofs. Alleys, entrances, safehouses, and tunnel mouths must never be visually blocked or inaccessible.

The Federal District should feel physically and socially elevated over the Lower Grid. Show the contrast through height, access control, infrastructure quality, surveillance, maintenance, lighting, and public behavior—not only taller buildings.

The Lower Grid should feel crowded and improvised but lived-in, with community life and distinct places, not a generic misery backdrop.

---

## 5. Gameplay goals: make the world playable

### Core courier loop

Build a systemic courier loop with multiple job types, parcel properties, delivery constraints, routes, time windows, reputation, payment, expenses, and consequences.

Examples include medical cold-chain deliveries, confidential corporate packages, fragile goods, urgent documents, fictional contraband, and neighborhood-to-neighborhood errands.

Let players choose routes by street, vehicle, metro, rooftops, grapple, skybridge, or undercity.

Reward discovery and route mastery, not only speed.

### Traversal

Make walking, sprinting, jumping, falling, grappling, and landing feel consistent.

Grapples need clear targeting, valid anchor rules, moving-anchor support, attachment feedback, automatic pull, collision-aware motion, breakaway momentum, and reliable release.

Do not allow the player to pass through solid walls or become stuck in geometry. Provide an unstuck/respawn action and safe checkpoints.

### Vehicles and traffic

Cars and motorcycles need coherent handling, steering, braking, collision, damage, fuel, repair/refueling, enter/exit behavior, and camera modes.

The third-person camera should show the player character and vehicle, while cockpit view should be constrained and stable.

Traffic should obey signals, lanes, junctions, road direction, and other vehicles.

Elevated highways need ramps/merges, supports, guardrails, clearance, and visible destinations.

Flying cars should have understandable routes and be valid grapple anchors where appropriate.

### NPCs and simulation

Move beyond random wandering.

Build scalable agent behavior with roles, schedules, navigation, local avoidance, personal space, destinations, needs, faction relationships, perception, and reactions to incidents.

Examples: workers commute, vendors operate stalls, residents socialize, couriers travel, tourists photograph billboards, guards patrol controlled areas, police investigate incidents, and passengers enter/exit transit.

Use different simulation detail by distance: full behavior near the player, simplified movement/decision updates at medium range, and lightweight statistical or route-level simulation far away.

Do not instantiate a heavy independent agent object for every visible person if a batched or hybrid approach works better.

### Crime, police, and CityWire

Create a coherent event system for fictional crimes such as mugging, theft, assault, vehicle theft, sabotage, and courier-related incidents.

Incidents should have participants, locations, witnesses, evidence, timestamps, severity, dispatch status, and lifecycle.

Police should respond based on perception, line of sight, sound, witnesses, and jurisdiction—not magical omniscience.

Warrants should have clear rules for detection, pursuit, last-known location, hiding, decay, arrest, death, and reset.

CityWire should report events that actually occurred in the simulation.

Headlines, billboard content, presenter dialogue, minimap markers, and police activity must all derive from the same event data, so they cannot contradict one another.

Use original fictional stories. The reporter should feel like a real broadcaster with a schedule, transitions, concise scripts, subtitles, and proximity-based street audio.

### Combat and consequences

Design combat as a readable game system, not merely damage numbers.

NPC health, reactions, faction response, attack telegraphs, hit detection, cooldowns, recovery, and death/downed states should be consistent.

Katana animations need clear anticipation, a fast strike, follow-through, hit pause/feedback, recovery, and proper third-person representation.

Keep combat optional where possible, with meaningful nonviolent courier and exploration paths.

### Transit and interiors

Stations should be navigable spaces with entrances, concourses, gates, platforms, arriving trains, destinations, and passenger movement.

Metro rides should travel through the actual city when above ground, with free camera look through windows.

Interiors should have believable transitions, navigation, doors, lighting, props, and a reason to enter.

---

## 6. Technical direction

Keep the browser-native/local-rendering strategy unless profiling proves it cannot meet the goals.

Prefer a modular Three.js architecture, data-driven district definitions, deterministic simulation where practical, and clear system boundaries.

Recommended areas to evaluate:

- Split the monolithic main module into systems such as `world`, `districts`, `rendering`, `streaming`, `player`, `physics`, `traversal`, `vehicles`, `traffic`, `agents`, `crime`, `police`, `missions`, `economy`, `transit`, `audio`, `ui`, `save`, and shared data/configuration.
- Add a robust world-coordinate and transform convention, district chunk system, streaming boundaries, LODs, occlusion/frustum culling, instancing, texture atlases, shared materials, and asset budgets.
- Use authored modular assets from Blender where they materially improve identity. Prefer optimized glTF/GLB delivery, baked/trim textures where appropriate, and multiple LODs.
- Audit licensing for every third-party asset; never package or redistribute an asset without permission.
- Use collision primitives/mesh proxies intentionally. Keep visual geometry and collision geometry separate where useful.
- Add automated checks for road/building intersections, inaccessible doors, floating props, disconnected navigation routes, and invalid transit/vehicle links.
- Separate simulation update rates from rendering. Use fixed or semi-fixed physics steps, interpolation, spatial queries, pooling, and distance-based activation.
- Use WebGPU with a graceful WebGL2 fallback. If a feature is unsupported in the fallback renderer, degrade it deliberately rather than fail the whole game.
- Save player progression, inventory, money, missions, unlocks, and settings safely. Version the save schema and support migration.
- Keep audio local where feasible, with district soundscapes, crowd beds, vehicles, sirens, transit, storefronts, and proximity-based broadcasts. Provide volume controls and respect browser autoplay restrictions.

---

## 7. Performance and quality targets

The target is a public browser game that runs locally on the visitor's hardware, including Apple Silicon Macs and mainstream Windows laptops.

Do not depend on a per-player cloud GPU for normal play.

Propose and measure quality tiers (Low / Balanced / High), including resolution scaling, crowd density, shadow distance, reflections, traffic population, foliage/props, and effects.

Use the M2 Mac as an important baseline, but do not optimize only for one machine.

Establish realistic frame-time and memory budgets after profiling, then report measured results by device/browser. Provide a graceful lower-spec mode.

Do not add hundreds of visible systems at once if they make the game unstable. Prioritize a dense, polished, coherent district over a huge but hollow map.

---

## 8. How I want you to work

Work like a disciplined game-development team. Be ambitious about the world, conservative about unsupported claims, and incremental in implementation.

### Stage A — Audit and design response

- Summarize the game's strongest premise in one paragraph.
- Identify what is currently real, partial, broken, or missing.
- Propose a world map/district layout and vertical transport diagram.
- Explain the most important realism and playability improvements.
- Recommend a modular architecture and identify risky rewrites.
- Propose a prioritized roadmap: critical fixes, first polished vertical slice, alpha, beta, and public release.
- Define acceptance criteria and performance tests for each phase.

### Stage B — First vertical slice

Choose one contiguous, representative area—ideally a section connecting Lower Grid, Neon Mile, and a vertical route toward the Federal District.

Make it genuinely playable:
- One courier mission.
- One interior.
- One alley/undercity entrance.
- One transit connection.
- A living pedestrian crowd.
- Traffic.
- Police response.
- CityWire coverage.
- At least two traversal route choices.

Ensure all geometry connects and collisions work.

### Stage C — Build iteratively

After agreeing on the architecture, implement in small, testable increments.

For each increment:

1. State the specific change and files affected.
2. Make the change in the supplied project rather than creating an unrelated replacement.
3. Run syntax/build checks and relevant automated tests.
4. Start the app and test the actual interactions when tools permit.
5. Report exactly what was tested and what remains unverified.
6. Package a clean, versioned project with setup instructions and a concise changelog.

Never claim a feature works merely because code was written or syntax passes.

Distinguish static validation from runtime, visual, audio, performance, and gameplay testing.

Preserve working systems and save compatibility unless a migration is intentional and documented.

---

## 9. What I want from your first response

Do not immediately add another long list of features.

First give me:

1. Your understanding of the game's premise and the emotional/player fantasy at its center.
2. A candid assessment of the supplied codebase and the largest architectural risks.
3. A proposal for a more believable city layout and district identities.
4. The five highest-impact improvements to realism and moment-to-moment playability.
5. A practical plan for the first polished vertical slice, with measurable acceptance criteria.

Then collaborate with me on priorities before undertaking a major rebuild.

The goal is not to claim this is already an AAA game. The goal is to turn a promising prototype into an original, cohesive, performant, deeply explorable cyberpunk world that feels alive and gives the player compelling reasons to move through it.