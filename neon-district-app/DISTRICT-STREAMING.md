# District travel

Crossing streamed district boundaries used to add and remove the actual exterior
PointLight objects from the render list. Three.js includes their identities in
the lighting cache key, so even replacing one light with another could rebuild
shaders across many materials. The resulting pauses also occurred on repeat
visits; reducing building geometry alone did not address them.

The exterior now owns six permanent render lights. Existing street, shrine and
entry fixtures supply their positions, colours, ranges and intensities. Nearby
eligible fixtures take a slot, with a small preference for the current selection
and a fade when a slot changes. District visibility and quality restrictions
still control eligibility. Empty slots remain visible with zero intensity, so
the shader layout stays fixed. Interiors retain their independent lighting.
These fixtures have static positions; moving lights need a separate controller.

Before revealing Enter the city, `prepareExterior` prepares the existing city
materials, textures and geometry, including hidden building/tree detail levels,
air-patrol search beams, sky traffic, the loop train and courier equipment.
It uses the renderer's asynchronous compile scheduler and the actual scene and
light identities. It draws no frame, restores visibility and culling even after
failure, and shows progress in the loading screen. Normal distance culling and
simulation budgets resume unchanged during play. No new models or textures are
downloaded by this change.

## Measurements

Local macOS Chromium, 1280×800, Balanced, seed 42, no CPU throttling. Each sample
holds W for 25 seconds from the same street position through Kitsune Market,
Old Signal and Kabuki Ward; setup alone uses teleportation. Both builds retain
readable CPU profile names (`NEON_PROFILE=1`).

| Renderer / journey | Previous worst frame | Revised worst frame | Revised frames over 50 ms |
| --- | ---: | ---: | ---: |
| WebGPU / first visit | 3,283 ms | 16.8 ms | 0 |
| WebGPU / repeat visit | 2,400 ms | 16.8 ms | 0 |
| WebGL 2 / first visit | 3,983 ms | 16.8 ms | 0 |
| WebGL 2 / repeat visit | 3,350 ms | 16.8 ms | 0 |

The revised median is 16.7 ms and p99 is 16.8 ms in all four samples. None has a
reported long task or page error. The baseline's stalls prevent it reaching as
far along the route in the same wall-clock time. Reusing lights alone removes
the multi-second stalls, but first visits still have 233–317 ms spikes; preparing
materials before entry removes those in these samples.

Preparation takes 3.26 seconds on WebGPU and 2.48 seconds on WebGL here. It moves
work and resident resources earlier: the renderer reports about 186 MB after
travel versus 147 MB previously. That is about 36–37 MiB of additional early
residency, without new source assets. The six-slot cap also bounds local lighting
cost. These are short, vsync-limited local measurements, not a guarantee of
60 FPS on every computer or in every gameplay situation.

See [the recorded comparison](qa/district-travel-2027-01-01.json). Reproduce with:

```sh
NEON_PROFILE=1 node scripts/build-neon-district.mjs
TEST_BASE_URL=http://127.0.0.1:3817 node scripts/profile-veilrun-travel.cjs current
node scripts/build-neon-district.mjs # restore the normal production bundle
```

The profiler writes local JSON and Chrome `.cpuprofile` files. It supports
`VEILRUN_PROFILE_QUALITY`, `VEILRUN_PROFILE_CPU`, `VEILRUN_PROFILE_SECONDS` and
`VEILRUN_PROFILE_BACKEND=webgl`. Playwright Chromium must be installed.

## Regression coverage

Unit checks cover light identity, world-space fixture placement, live intensity
changes, hidden/distant fixtures, disposal, and preparation restoring visibility
on success and driver failure, including separate exterior roots and overlapping
root selections. Browser checks walk both district boundaries with
native keys on WebGPU and forced WebGL, verify no new shader builds during the
route, keep light identities and geometry stable, cycle detail settings, and
return from an interior. Frame timings are attached as evidence rather than
enforced as a hardware-dependent CI threshold.

Validation: 42 focused unit checks, six targeted local Chromium checks across
WebGPU and WebGL (including automatic fallback and shared district assets),
production build and standalone TypeScript check pass. Both new traversal
cases run against the production bundle. The standalone package is smoke-tested
separately. Collision callback type annotations also correct pre-existing test
type errors; they do not change melee or police behavior.
