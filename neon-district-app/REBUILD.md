# VEILRUN 0.12 — historical rebuild and release ledger

This document records the previous build. See [UPDATE-0.13.md](UPDATE-0.13.md)
for the subsequent Kabuki, story-route, activity, controls and compatibility work.

The central fantasy is route mastery: an independent courier carries other
people's urgent needs through a city divided by wealth, infrastructure, and
access. This build keeps the existing world and its systems, introduces original
Blender architecture and a complete beginner delivery, and repairs several
failures that made the prototype difficult to play.

The supplied [development brief](docs/DEVELOPMENT-BRIEF.md) is the full product
vision. This ledger distinguishes implemented behavior from remaining work.
The working title is now **VEILRUN: Night Dispatch**, as selected by the user.
Desktop keyboard/mouse is the current target; mobile is a later phase.

## World and architectural direction

The coordinate convention stays Y-up, with street axes spaced 132 units apart.
The Federal District occupies the northeast; Lower Grid the southwest; Kabuki
the northwest. The commercial avenue runs north/south near X=66. The existing
street topology is retained: distinct assets do not by themselves constitute
newly authored street layouts or functioning district economies.

| District | Architecture delivered | Economic/design intent |
| --- | --- | --- |
| Lower Grid | Stacked repair housing, offset modules, exposed service details | Mutual aid, independent repair and street trade |
| Neon Mile | Media slabs and integrated luminous facade frames | Broadcasting, advertising and night retail |
| Kabuki Ward | Layered, sloped eaves and lantern colors | Fabrication, craft and dining |
| Federal District | Axial towers, tapering crowns and restrained lighting | Private governance and executive services |
| Glass Quarter | Chamfered glass shells and structural braces | Research, clinical work and data exchange |
| Central Grid | Civic colonnades and stepped concourses | Transit and distribution |
| Old Signal | Reused industrial masses and relay crowns | Communications repair and independent media |
| Eastern Stacks | Planted terraces and balcony bands | Housing and neighborhood services |

Eight Blender-authored kits provide three LODs each. Models share geometry and
materials in per-chunk instance batches. Explicit stepped collision proxies and
landing decks remain separate from decorative surfaces. This is a modular
architecture kit, not 196 individually hand-sculpted buildings.

```mermaid
flowchart TB
  subgraph Skyline
    F[Federal towers and rooftop decks]
    R[Rooftops and grapple routes]
    M[Elevated metro loop]
  end
  subgraph Street
    K[Kabuki and Old Signal]
    N[Neon Mile: dispatch to public clinic]
    G[Glass Quarter and Central Grid]
    L[Lower Grid and Kitsune Market]
    E[Eastern Stacks]
  end
  U[Undercity service layer]
  N --- K
  N --- G
  N --- L
  G --- E
  N -->|station entrance| M
  M -->|station exit| G
  G -->|building entrance and roof access| F
  N -->|grapple| R
  R --- F
  L -->|marked service entrance| U
```

This diagram explains existing connections; it is not a surveyed guarantee that
all combinations of traversal modes have passed complete route playthroughs.
The undercity and most interiors still use separate local-coordinate layers.

![The rebuilt media avenue and residential skyline](../public/images/games/veilrun.jpg)

## Implementation ledger against the brief

| Brief area | Delivered in this rebuild | Remaining production work |
| --- | --- | --- |
| District identity | Original silhouettes/materials, district data, architectural landing-page guide | Unique street plans, populated schedules/economies, authored district soundscapes and service access rules |
| Blender pipeline | Editable .blend, reproducible exporter, 24 checked-in GLBs, manifest and provenance | More building families, authored interior kits, visual polish across every route |
| Courier loop | Starter plus medical, confidential, fragile, urgent and neighborhood contracts; time/condition/discretion/route bonuses; persistent active parcels | Branching contracts, richer economic expenses and balancing, long route playtests |
| Traversal | Fixed 60 Hz player substeps with bounded catch-up; existing grapples retained with visible-LOD/instance-normal fixes; collision volumes for interiors; recovery cancels metro state | Comprehensive moving-anchor/edge/landing regression, camera polish, authored connected rooftop routes |
| Vehicles | Existing cars/bikes, fuel/nitro/cameras and visible chase rider retained; repairs at service points; parcel damage on impacts | Traffic junction arbitration, lane merging, ramps and all vehicle/camera transition tests |
| NPCs | Existing bounded nearby crowd and scheduled named actors retained | Destination navigation, local avoidance, needs, faction relationships, full role schedules and statistical distant simulation |
| Crime and police | Witness/solid-volume sight checks; shared event identifiers and lifecycle state; unobserved crimes do not immediately generate heat or news | Hearing, evidence investigations, faction/jurisdiction rules, arrests and complete crime scenario tests |
| CityWire | Actual incident reports plus clearly separate service notices; removal of fabricated crime fallback scripts | Authored broadcast transitions, richer subtitle/audio direction, full lifecycle playthrough coverage |
| Combat | Existing optional hands/katana combat retained | Telegraph/animation overhaul, richer recovery/downed states, full melee regression and nonviolent balancing |
| Transit/interiors | Interior solid-volume collision, metro boarding correction, respawn recovery, retained actual scenic city loop | Continuous underground excavation, convincing platform passenger movement, every station/door accessibility playthrough |
| Renderer/performance | WebGPU + WebGL2; three architecture LODs; instancing/shared materials; existing adaptive crowd/resolution/rain/range budgets; scheduled display uploads | Actual geometry unloading/streaming, measured occlusion work, sustained cross-device tuning |
| Save/settings | Version 2 validation, migration, stable world seed, active parcel/checkpoint save; local graphics/audio settings | Export/import UX, cloud accounts only if desired, migrations across future city-layout changes |
| Public usability | Renamed launch, direct beginner task, quieter HUD, pause settings, help keyboard focus, failure recovery, unloaded idle game | Touch/gamepad, localization, remapping and broader accessibility/device testing |

## Verification

Fifteen browser checks and twelve unit/asset checks passed. TypeScript, lint,
and the production website build passed; lint retains one existing unrelated
React-hook warning in `PortfolioTransactions.tsx`. Asset checks inspect real GLB containers, triangle budgets,
self-contained buffers, descending LOD complexity, distinct geometry, and the
presence of the editable Blender source. Systems tests cover frame-rate
independence, deterministic generation, wall/range visibility, corrupted saves,
legacy migration, parcel roundtrips, and financial consequences.

Browser checks distinguish a genuine walked route from fixture-assisted tests:
FIRST LIGHT is accepted, collected, walked from spawn to handover, delivered,
and reloaded using normal controls. All six contracts are exercised through
real E/dialog/payment handlers, using fixture teleports between destinations;
that is not evidence that every long route has been traversed. Interior and
metro setup helpers test collision and recovery transitions. The normal runtime
has no fixture-manipulation API.

Additional browser acceptance covers real vehicle entry, visible chase avatar,
paid repair/refueling, driving and exit; undercity recovery; and a staged
ambient incident whose news/event identifiers and lifecycle remain consistent
through closure. The world audit reports zero inaccessible building entry
points and zero road/building footprint overlaps for the default seeded world.
These checks do not replace full physical traversal of every route.

The final architecture download is **2,182,836 bytes (2.08 MiB)** for all 24
GLBs; the largest individual model contains 3,372 triangles. Assets were
generated by executing Blender 5.3.1 through its official Python API, and the
editable `.blend` scene is included. The runtime needs no Blender installation.

## Current rendering sample

Local macOS headless Chrome 159.0.8154.59, WebGPU, 1440 × 900, device scale 1,
seed 42, Auto quality, audio off. Each sequential run used a 2.4-second warmup
and a 10-second stationary sample at spawn. Readable, unminified runtime code
was used for the CPU profiles; the production runtime is minified.

| CPU slowdown | Mean frame interval | 95th percentile | Draw calls at end | Triangles at end | Effective tier |
| --- | ---: | ---: | ---: | ---: | --- |
| 1× | 16.6 ms | 16.7 ms | 845 | 260,535 | Balanced |
| 4× | 17.9 ms | 33.3 ms | 639 | 219,799 | Low |

Neither run logged a browser error. These are animation-frame intervals,
not GPU timestamps or a guaranteed frame rate. The earlier optimized prototype
sample was 22.9 ms mean at 4× slowdown, but the new seeded world generator and
architecture change the scene, so that is context rather than a controlled
same-scene comparison. No sustained Windows/M2/Safari compatibility claim is
made. Full city geometry still loads at startup; LOD and visibility control
rendering, not asset unloading.

Raw summaries are in [benchmarks/0.12-webgpu.json](benchmarks/0.12-webgpu.json).
Reproduce with `scripts/profile-neon-district.cjs` as described in
[PERFORMANCE.md](PERFORMANCE.md), targeting the running preview with
`TEST_BASE_URL`. The profiler now seeds the versioned game save as well as the
browser random stream. Rebuild without `NEON_PROFILE=1` afterward.

## Remaining release gates

1. **Polished connected slice:** walk two complete routes for one longer contract,
   including a station, interior, rooftop landing and undercity entrance. Test
   every transition, obstruction and recovery with physical controls. Add route
   connectivity checks that understand clipped roads and vertical clearances.
2. **Alpha breadth:** destination-aware NPC navigation, traffic arbitration,
   district-specific activity and consequences; authored interior/route content;
   consistent combat and police lifecycle scenarios.
3. **Beta:** repeat ten-minute routes on identified Apple Silicon and mainstream
   Windows devices, WebGPU and WebGL2, collecting p50/p95 intervals, memory,
   startup and thermal behavior; long-session saves, errors and leak checks;
   audio listening and accessibility review.
4. **Public release:** complete the above gates, publish supported hardware/browser
   requirements and known issues, and verify deployment asset paths and upgrade
   saves. Mobile/touch remains a separate implementation phase.

The monolithic orchestration module remains the largest maintenance risk.
Extracted modules now own assets/districts, saves, mission rules, visibility math,
physics timing and budgets. Future extraction should follow these tested
boundaries rather than replace the entire engine simultaneously.
