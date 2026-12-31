# Neon District: Afterhours — website edition

The supplied `neon-district-0.11.4-streets-safehouses-livecrime.zip` is integrated
at `/games/neon-district`. `/games` redirects there. The navigation and footer
link to the game. This is an integration of the supplied prototype, not a new
game engine or a completed open-world release.

## Run and build

From the website root:

```sh
sh scripts/local.sh ci
sh scripts/local.sh run dev
```

Open `http://localhost:3000/games/neon-district`. Click **Play Neon District**,
then **Enter the city**. Use a desktop browser with graphics acceleration,
a keyboard, and a mouse. Esc pauses and releases the mouse; R respawns; H
opens the full guide. The website's Exit city button unloads the game.

`predev` and `prebuild` generate `public/games/neon-district/`. Those generated
files are ignored by Git. After editing this directory while the dev server is
running, rebuild the game and refresh its frame:

```sh
sh scripts/local.sh run build:neon-district
```

The production website build includes this step automatically:

```sh
sh scripts/local.sh run build
```

To run a second preview without sharing another dev server's webpack output:

```sh
NEXT_DEV_DIR=.local/next-neon-preview sh scripts/local.sh run dev -- --hostname 127.0.0.1 --port 3817
```

## Integration boundaries

- `pages/games/neon-district.tsx`: the responsive website launch page, field
  guide, fullscreen controls, and native game dialog. No game engine is loaded
  until the visitor launches the game. Touch-only visitors receive a desktop
  requirement instead.
- `index.html`, `src/style.css`: the prototype's standalone document and HUD.
  It lives in a same-origin iframe so its global styles, listeners, and pointer
  capture do not become part of the website's React tree.
- `src/bootstrap.js`: loads the game and displays actionable recovery on
  graphics/module failures. Ready/error messages are validated by the host
  against both origin and frame source.
- `src/main.js`: the original procedural world and gameplay, with focused
  changes to loading, input, pause, diagnostics, and lifecycle handling.
- `src/preferences.js`: defensive, versioned graphics/audio preferences.
- `src/performance.mjs`: nearby crowd selection and timed background updates.
- `scripts/build-neon-district.mjs`: esbuild bundles the standalone game and
  copies its document, stylesheet, and Three.js license.

The game uses the exact original Three.js **0.188.0**, installed as the
`three-neon` npm alias. The website's existing `three` **0.170.0** dependency
is unchanged. The bundle contains its own engine; no CDN imports are needed.
Both game fonts use the site's existing local font files. The hero image is
a screenshot of the running prototype with the HUD hidden.

Three.js is MIT-licensed; its license is copied into the generated runtime as
`THREE-LICENSE.txt`. The prototype uses procedural geometry, canvas graphics,
and its supplied procedural audio. No external music or model assets were
added. The original build notes are preserved in `docs/`; they describe the
uploaded release and may differ from this website edition.

## Performance

Auto starts with a Balanced budget and switches to Low after sustained slow
frames. It adjusts crowd count, simulation frequency, visible range, billboard
refresh rate, and resolution together. Manual Low/Balanced/High choices retain
the existing `PERFORMANCE`/`BALANCED`/`QUALITY` save values.

Only nearby selected pedestrians are rendered, animated, and considered for
crowd interactions. Their instance buffers are compacted to the visible count;
the rest of the population is suspended until approached. Player input,
traversal, the driven vehicle, and an onboard metro camera still update every
frame. Background NPC/traffic work, the minimap, and audio have separate update
rates. Only visible nearby advertisements receive new textures, with at most
one screen job (two texture faces) uploaded in a frame.

See [PERFORMANCE.md](PERFORMANCE.md) for measurements, budgets, and the exact
profiling procedure. These changes reduce CPU work as well as visual activity;
they do not implement full world streaming or guarantee a frame rate on every
device.

## Saves and pause

The original `neon-district-*`, `neon-courier-*`, and `neon-katana-owned` storage
keys are retained. They save credits, reputation, story stages, rooftop signal
progress, courier completion counts, and katana ownership. Player position,
active courier runs, police state, and the generated world are not durable saves.
Browser storage is per origin: saves from a separate localhost prototype do
not automatically move to the website's domain. No cloud save or account is used.

Audio/graphics settings use `neon-district-settings-v1`; invalid or blocked
storage falls back to defaults. Clearing site data clears these saves.

Esc, the field guide, loss of focus, or a hidden tab pauses the simulation and
suspends audio. Time does not advance while a dialog has released mouse capture.
Resuming requires a click. Unloading the frame closes audio, cancels speech and
the animation callback, and disposes the renderer.

## Verification

The eight browser tests in `tests/browser/neon-district.spec.ts` cover launch
and exit, browser fullscreen, navigation, mobile layout and touch messaging, deferred engine loading,
movement, equipment changes, respawn on foot, pause/resume, preference persistence,
legacy save loading, both rendering backends, disabled graphics, failed chunks,
and blocked storage. They also check crowd caps, background update limits, and
movement after changing quality. Four unit tests cover elapsed-time accounting,
selection limits, neighborhood changes, and automatic budget reduction.
The standalone runtime made no external HTTP requests in
the gameplay test. The parent website retains its existing analytics/ads behavior.

```sh
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
  sh scripts/local.sh run test:browser -- tests/browser/neon-district.spec.ts --workers=1
```

Use `TEST_BASE_URL` to target a different preview. See
[AUDIT.md](AUDIT.md) for the distinction between runtime checks and systems
that remain unverified.

Optional read-only diagnostics are available at
`/games/neon-district/index.html?diagnostics=1` through
`window.neonDistrictDiagnostics()`. Add `&renderer=webgl` to exercise the
compatibility backend. These report actual render counts and frame timing;
the FPS calculation uses the unclamped frame delta, not the physics timestep.

## Website edition changes

- Added the website launch page, field guide, navigation, fullscreen and exit.
- Bundled the pinned engine, reused local fonts, and retained the original saves.
- Added graphics/module recovery, a clickable pause control, explicit Escape
  handling, safe mouse-capture failure handling, and frame cleanup.
- Paused the world and audio when input is released or the tab is hidden.
- Saved graphics/audio preferences and corrected FPS sampling.
- Clamped resume timing to prevent negative train-curve input after a clock reset.
- Removed a duplicate motorcycle `laneOffset` property (same value).
- Added browser integration tests and a review of the remaining prototype risks.
- Replaced full-population animation with compact nearby crowd batches, bounded
  display uploads, timed background systems, and adaptive simulation budgets.
