# City environmental audio

The city adds location-aware environmental effects beneath the existing rain:
building ventilation, electrical hiss near digital displays, kitchen steam,
and three nearby moving vehicle voices with distance, height and stereo panning.
District profiles adjust the local mechanical, electrical and market balance.
Station rumble and pneumatic door noise follow the actual metro service state;
carriage travel, underground service pipes and bathhouse water use interior mixes.

**Esc → City ambience** changes these effects plus the background crowd and
traffic wash. Zero leaves rain, vehicle controls, police sirens, combat and the
newscaster available. Master volume and City audio still control the whole game.
The ambience setting is remembered in this browser. Speech, active melee and
pursuit reduce the added layers to leave room for important cues.

`src/city-soundscape.mjs` filters the existing crowd noise buffer. It creates
seven looping sources once after a user gesture, shares that one buffer, and
updates gains, pan and filters at the existing 10 Hz audio cadence. It never
allocates a source per car or building. Source ranking is bounded to three
passing vehicles. Pausing clears its gain and suspends the shared AudioContext;
page hiding and flatlining use the same pause path. Page exit stops and
disconnects the soundscape. No external audio requests or extra decoded buffers
are required by these effects.

Sound could not generate the requested instrumental ambience clip. No music
recording was added or substituted. This update develops the game's existing
environmental sound system; the effects contain no musical sequence, vocals,
borrowed soundtrack or generated audio file.

Checks cover distance/height attenuation, stereo direction, vehicle selection,
district and interior mixes, actual metro phases, ducking and mute. Browser
checks render the real Web Audio graph to measure audibility, headroom and
silence, count actual source allocations across repeated updates, and exercise
the game controls, pause/resume, saved settings and WebGL fallback.

Four environmental unit cases, six announcer unit regressions, three soundscape
browser cases and seven CITYWIRE browser regressions pass locally. In the
isolated passing-car render, the nearer channel measures 0.00748 RMS and the
peak is 0.0288; reversing the listener swaps the channels. Zero ambience gives
digital silence. Repeating 600 updates creates only seven source nodes. These
are automated rendering/level checks, not a subjective listening-quality review.
