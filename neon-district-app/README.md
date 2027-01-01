# VEILRUN: Night Dispatch — 0.12 playable alpha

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

WASD moves, mouse looks, Shift sprints, Space jumps, F fires/releases the grapple,
E interacts, 1/2/3 selects equipment, C changes vehicle camera, and R recovers to
a street checkpoint. Esc pauses and exposes graphics/audio settings. H opens the
guide. Exit city unloads the game completely.

## Architecture and assets

- `src/main.js`: existing gameplay orchestration, repaired transitions, interiors,
  vehicles, witnessed incidents, courier interaction, and audio. This remains a
  large module; the rebuild does not claim a complete engine rewrite.
- `src/architecture.js`, `src/districts.mjs`: district identities, GLB loading,
  shared materials, chunk instancing, LOD selection, and collision profiles.
- `assets/source/veilrun-district-kit.blend`: editable Blender source.
- `assets/models/`: eight original architectural kits × three detail levels.
- `scripts/generate-veilrun-assets.py`: reproducible Blender authoring/export.
- `src/simulation.mjs`: seeded world randomness and bounded fixed physics steps.
- `src/navigation.mjs`: solid-volume line-of-sight tests.
- `src/missions.mjs`: six contracts, five job classes, payout rules.
- `src/save.mjs`: validated versioned saves and legacy migration.
- `src/performance.mjs`: crowd selection and scheduled background updates.
- `src/bootstrap.js`, `src/preferences.js`: error recovery, accessibility, settings.
- `pages/games/veilrun.tsx`: deferred launch, field guide, fullscreen and exit.

See [asset provenance and regeneration](assets/README.md). Only GLBs, the
manifest, and provenance text are served; Blender sources are not downloaded
by players. No third-party models, external music, or protected fictional
characters/locations were added. The existing supplied procedural audio remains.

## Saves and compatibility

`veilrun-save-v2` stores progression, credits, equipment ownership, world seed,
active parcel status/time/condition/routes, and a safe street checkpoint.
Legacy `neon-district-*` and courier saves migrate on the same origin. Settings
retain their existing key. Invalid values are clamped or replaced; inaccessible
storage does not stop the game. Saves are local to this browser and domain.
Clearing site data removes them. There is no account or cloud save.

The internal runtime URL `/games/neon-district/index.html` and frame-message
identifier remain stable for compatibility. The public game name and canonical
launch URL are VEILRUN. Original supplied notes live in `docs/` and describe
historical builds, not current acceptance results.

## Validation and release scope

[REBUILD.md](REBUILD.md) records implemented changes, runtime checks, the district
map, and outstanding parts of the full design brief. [PERFORMANCE.md](PERFORMANCE.md)
contains the earlier CPU-budget comparison; current measurements are in the
rebuild ledger. The game is a playable desktop alpha, not a claim of universal
hardware support or a completed production open world.

```sh
sh scripts/local.sh exec -- node --import tsx --test tests/neon-performance.test.ts tests/veilrun-assets.test.ts tests/veilrun-systems.test.ts
TEST_BASE_URL=http://127.0.0.1:3817 \
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
  sh scripts/local.sh run test:browser -- tests/browser/neon-district.spec.ts tests/browser/veilrun-world.spec.ts --workers=1
```

The executable override is optional when Playwright Chromium is installed.
`?diagnostics=1` exposes read-only renderer/game state through
`window.neonDistrictDiagnostics()`. `&renderer=webgl` exercises compatibility.
An explicit `&test=1` adds fixture setup helpers used by acceptance tests; those
helpers are absent from normal game URLs. No helper awards a delivery reward:
browser acceptance uses the actual interaction and payment handlers.
