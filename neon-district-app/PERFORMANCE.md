> These measurements cover the earlier 0.11.4 CPU-budget work. The 0.12 measurements are preserved in [REBUILD.md](REBUILD.md); the current update and sustained-test scope are in [UPDATE-0.13.md](UPDATE-0.13.md).

# Performance follow-up

The original prototype animated all 1,760 pedestrian agents and updated many
canvas advertisements every frame. Its quality selector mainly reduced pixel
density. The website edition now budgets simulation, visible population, and
texture uploads together.

## Measured comparison

Local macOS, headless Chrome 159.0.8154.59, WebGPU, 1440 × 900, device scale 1,
Auto quality, audio disabled. Both versions used random seed 42, the same
stationary spawn `(66, 1.8, 66)`, a 2.4-second warmup after pointer lock, and
a 10-second sample. The baseline is the integrated 0.11.4 prototype before
these performance changes. Both bundles were unminified for readable CPU
profiles. Each configuration was measured once, sequentially.

| Chrome CPU slowdown | Metric | Before | After |
| --- | --- | ---: | ---: |
| 1× | Mean frame interval | 17.2 ms | 16.6 ms |
| 1× | 95th percentile interval | 16.8 ms | 16.7 ms |
| 1× | Draw calls at sample end | 1,414 | 1,062 |
| 1× | Triangles at sample end | 1,711,253 | 1,083,345 |
| 4× | Mean frame interval | 65.8 ms | 22.9 ms |
| 4× | 95th percentile interval | 83.4 ms | 33.4 ms |
| 4× | Draw calls at sample end | 1,384 | 783 |
| 4× | Triangles at sample end | 1,710,793 | 864,005 |
| 4× | Animated crowd at sample end | 1,760 | 100 |

At 4× slowdown, Auto selected the Low budget. Average frame interval fell by
65%, and the 95th percentile fell by 60%. The original CPU profile spent
approximately 2.6 seconds of the 10-second sample in `setFromEuler` and
`writeCrowdPart`. Neither remained among the top 18 sampled functions after
the change. Canvas texture upload time fell from approximately 1.1 seconds
to 0.54 seconds. Scene matrix updates now account for more of the remaining
CPU time.

These are browser animation-frame intervals, not GPU timestamps. CPU slowdown
is a synthetic stress test, not a claim about a particular laptop. Startup,
long routes, combat, audio, battery usage, and long-session memory behavior
were not benchmarked. The source still allocates the full city and population
at startup. The existing clamped physics timestep also means the baseline's
simulation advances more slowly under load. Moving scenes and real devices
will produce different results.

## Budgets and behavior

| Setting | Nearby pedestrian cap | Crowd updates | Crowd radius | Scene radius | Screen refresh interval |
| --- | ---: | ---: | ---: | ---: | ---: |
| Low | 100 | 15 Hz | 110 | 245 | 1 second |
| Balanced | 220 | 20 Hz | 155 | 295 | 0.5 second |
| High | 400 | 30 Hz | 210 | 345 | 0.25 second |

Distances are world units. Auto starts Balanced and reduces to Low after two
slow samples. Returning to Balanced requires sustained fast samples and a
cooldown, avoiding rapid switching. The saved setting values remain
`PERFORMANCE`, `BALANCED`, and `QUALITY` for compatibility.

- Only selected nearby crowd agents have active render slots. Their matrix and
  color uploads cover the compact visible count. Very close pedestrians and
  active incident participants receive selection priority. Distant crowd
  agents are suspended; this is a deliberate simulation-density tradeoff.
- Player input, traversal, the driven vehicle, and onboard metro camera remain
  at render rate. Background traffic runs at up to 30 Hz, named NPCs at 20 Hz,
  crime/warrants at 10 Hz, and HUD/minimap/interactions at 8 Hz. Weather and
  maintenance run at 2 Hz. Each job receives accumulated simulation time and
  runs at most once per frame, without a burst of catch-up calls.
- Visibility and nearby selections refresh every 0.35 seconds. Exterior NPC
  and traffic updates stop while the player is indoors. Render distance and
  distant motion are reduced at lower settings; transitions may be visible.
- Screen updates require nearby visible geometry in the camera frustum.
  At most one screen job runs per frame, with up to two texture faces for
  the suspended broadcast. News textures update only when their story changes.
  Decorative flashing, scanning, and bobbing were reduced.
- Esc, help, focus loss, and hidden tabs pause gameplay/audio. Leaving the game
  unloads its iframe. The website does not load the engine before Play.

## Reproduce and inspect

From the repository root, build readable runtime code and start a preview:

```sh
NEON_PROFILE=1 sh scripts/local.sh run build:neon-district
NEXT_DEV_DIR=.local/next-neon-profile NEON_PROFILE=1 \
  sh scripts/local.sh run dev -- --hostname 127.0.0.1 --port 3821
```

In another terminal:

```sh
TEST_BASE_URL=http://127.0.0.1:3821 \
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
  sh scripts/local.sh exec -- node scripts/profile-neon-district.cjs current
```

Use the Chrome path for your platform, or omit the executable override if
Playwright Chromium is installed. The script writes summary JSON and Chrome
CPU profiles to ignored `.local/neon-current*` files. Open the `.cpuprofile`
files in Chrome DevTools. `NEON_RUNTIME_PATH` can point to a separately served
baseline build; run comparisons sequentially with no other game tabs active.

The script fixes the random seed only in the measurement browser. Normal
gameplay retains the supplied prototype's random world generation. Diagnostics
are opt-in at `/games/neon-district/index.html?diagnostics=1`; inspect
`window.neonDistrictDiagnostics()` for effective quality, active crowd, render
counts, and background job counters.

Four unit tests cover elapsed-time accounting and crowd selection. Browser
checks cover budget caps, bounded background work, and movement after quality
changes, alongside the launch/input/lifecycle/backend checks. Run the normal
build after profiling to restore minified production bundles.
