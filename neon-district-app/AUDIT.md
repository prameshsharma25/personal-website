> Historical audit of the 0.11.4 integration. For changes and remaining release gates in VEILRUN 0.12, see [REBUILD.md](REBUILD.md). Findings below describe the earlier prototype.

# Website integration audit

Scope: the supplied 0.11.4 prototype, integrated into the existing Next.js
website. The attached design document is a long-term brief. Its proposed
districts and systems are not treated as completed features or authorization
for a wholesale rewrite.

The strongest premise is a courier who understands the city's overlooked
connections: service doors, rooftops, public transit, alleys, and the routes
between rich and poor neighborhoods. A small, legible delivery route with
interesting choices will express that premise more clearly than adding more
disconnected systems to the full map.

## Architecture observed in source

`index.html` provides HUD nodes. The bootstrap loads `main.js`, which initializes
the renderer before constructing the scene, procedural materials, districts,
buildings, clipped road segments, vehicles, named actors, instanced crowds,
interiors, undercity, and metro. Player/equipment/state definitions follow, then
input handlers and the animation loop. The monolith relies on this initialization
order and on many shared mutable variables. The website edition extracts boot
recovery, preferences, and performance budgets; the gameplay remains in its
original source.

World Y is vertical; street motion uses X/Z; the starting eye position is
`(66, 1.8, 66)`. Blocks use 132-unit spacing. The scene contains the exterior
`world`, the camera and its equipment, lighting, and reusable interior roots.
Most interiors switch scene visibility and reuse local coordinates. The
undercity uses a separate plane at Y = -18. The visible metro and scenic cabin
follow curve paths; station transitions remain separate interiors.

`updateChunkStreaming()` changes visibility within a fixed radius. All chunks
are constructed up front; this is not streamed loading/unloading of geometry.
The animation loop keeps player/traversal motion at render rate and schedules
traffic, crime, police, NPC, crowd, audio, weather, billboard, and UI work at
separate rates. Distant background NPCs are suspended. Player physics still uses
a clamped variable timestep. Saves are individual localStorage keys, not a transactional
world snapshot or a versioned progression schema.

## Verified versus present in source

| Area | Evidence and current confidence |
| --- | --- |
| Website integration | Runtime-tested launch, exit, browser fullscreen, game-only deferred loading, navigation, focus return, desktop/mobile layouts, and touch requirement. |
| Rendering | Both WebGPU and explicitly forced WebGL2 initialized and rendered in local Chrome. The screenshot comes from the actual city. |
| Input and lifecycle | Runtime-tested walking, selecting hands/grapple, R on foot, Esc pause/resume, H guide pause, and graphics/audio preferences across reload. |
| Persistence | Existing credits/story keys loaded correctly; settings survived reload; blocked storage still allowed startup. No completed delivery or shop purchase was tested. |
| Courier contracts | Three templates and pickup/delivery/reward handlers are present. A full delivery route has not been played end to end. |
| Grapple, combat, vehicles | Source contains anchors, collision checks, equipment transitions, attacks, fuel/damage, and camera modes. Full combat, driving, collisions at speed, and moving-anchor grappling remain unverified. |
| Crowds and traffic | Instanced pedestrians and traffic are visible. Roles/schedules and navigation are limited local logic, not a complete social simulation. |
| Crime and news | Ambient incidents select existing crowd agents, assign officers, and generate reports. General CityWire stories also come from a static table; not every headline represents an actual event. Full incident/police/broadcast consistency remains untested. |
| Transit and interiors | Metro curves, cabin movement, separate stations, interiors, and undercity targets exist. Route connectivity and complete station/hideout visits remain untested. |
| Audio | The supplied Web Audio/speech code is retained and participates in pause/teardown. Audible quality, speech intelligibility, and spatial balance were not assessed. |

## Findings and priorities

| Severity | Evidence | User impact / next repair |
| --- | --- | --- |
| High, fixed for integration | The old entry imported an external CDN before displaying any recoverable error. | Offline/failed dependencies or unsupported graphics could leave a permanent loader. Engine assets are now bundled; bootstrap failure offers retry and WebGL actions. |
| High, fixed for integration | Original `animate()` advanced all simulation systems while `isLocked` was false. | Menus and released input could consume delivery time or allow damage. The simulation and audio now pause with input/focus loss. |
| Medium, fixed for integration | Original `updatePerformance()` received the clamped physics delta. | Slow rendering could be reported as faster than reality. FPS now uses the actual sampled frame interval. |
| High, remaining | `collides()` returns false for interiors other than the undercity. | Most interior walls lack general collision enforcement. Add authored floor/wall proxies and test every door/stair landing in the first slice. |
| High, remaining | `respawnPlayer()` resets exterior/player state but does not reset `metroRiding`; `updateMetroTransit()` independently moves the player. | Respawn during a ride may retain transit state. Centralize transitions, then test walking → vehicle → interior → metro → death/respawn combinations. |
| Medium, remaining | `createAmbientMugging()` directly relocates its pair and moves fleeing agents without the surface collision query. | Incident staging/fleeing can intersect scenery. Constrain placement and movement to valid walkable routes. |
| Medium, remaining | `updateWarrantSystem()` uses distance/radar; CityWire also reads a fixed story table. | Detection can appear omniscient and reports need not describe events. Introduce shared incident records and test line-of-sight/witness rules before expanding crimes. |
| Medium, remaining | World generation uses `Math.random()`; courier storage accepts arbitrary numeric indices; progression is spread across keys. | Reload changes geometry, and corrupted values can select an invalid contract. Introduce seeded world generation and a validated, migrated save record. |
| High, addressed in performance follow-up | The original loop animated all 1,760 crowd agents and refreshed offscreen billboards; quality presets only changed resolution/rain. | Nearby instances are compacted, background updates are scheduled, screen uploads are bounded, and Auto adjusts scene/simulation budgets. See `PERFORMANCE.md`. |
| Medium, remaining | All world geometry is still allocated at startup. | Visibility budgets reduce active rendering, but there is no actual geometry streaming/unloading yet. Profile long routes before a chunk/LOD rewrite. |
| Medium, remaining | Core systems share a roughly 7,400-line module and variable-step simulation. | Changes have a wide regression surface; low frame rates can affect movement/time. Extract state transitions and a fixed-step simulation boundary incrementally. |

## Measurements and limits

The initial integration observations below predate the performance follow-up.
For the current reproducible before/after comparison, see
[PERFORMANCE.md](PERFORMANCE.md).

Short local macOS Chrome headless WebGPU checks at 1440 × 900 reached the title
screen in approximately 1.5–5.1 seconds. Stationary samples after entering the
city reported roughly 16.6–19.3 ms per frame, 1,421–1,447 draw calls, and
1.60–1.68 million triangles. Tracked GPU allocations were about 85–87 MB;
these are renderer resource estimates, not total process memory or peak usage.
The diagnostic world reported 197 building footprints and 1,760 crowd agents.
Random generation changes counts between runs.

These short observations are not sustained traversal benchmarks, GPU timing
captures, or an M2/Windows compatibility claim. No long-session leak test,
audio listening test, Safari/Firefox test, touch controls, or full mission/metro
playthrough was completed. Both rendering backends, eight browser checks,
TypeScript, lint, and the production build passed. Lint reports an unrelated
existing React hook warning in `components/PortfolioTransactions.tsx`.

## Next playable slice

Keep the current coordinate convention. Author one connected route from a
Lower Grid dispatch point through Neon Mile to a clinic, with a side alley
into the undercity and a deliberate elevator/roof connection toward the Federal
District. Give each layer a visible entrance and a physically reachable exit.
Do not expand the map until both a street route and a rooftop/transit alternative
can complete the same delivery without clipping or dead ends.

The highest-impact work is: reliable collision/landings; coherent mode
transitions and recovery; a readable pickup/delivery loop; navigable crowds and
incidents; then measured scene/simulation budgets. Extract these into `player`,
`traversal`, `transit`, `missions`, `save`, and shared world data as each gains
tests. Avoid a simultaneous engine, asset, AI, and save rewrite.

Acceptance for that slice: complete a contract via two routes; enter/exit its
interior, undercity hatch, and transit stop; recover from death/respawn in every
mode; reload earned rewards; and trace one incident to matching news/police
state. Run repeatable ten-minute routes at each quality level on identified
Apple Silicon and mainstream Windows hardware, recording p50/p95 frame time,
load time, draw calls, triangles, and memory. Set final budgets from those
measurements. Later alpha work can expand districts and missions; beta should
focus on compatibility, save migration, input/accessibility, and sustained
performance before a public release.
