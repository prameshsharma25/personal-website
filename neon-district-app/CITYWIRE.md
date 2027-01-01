# CITYWIRE / Night Desk

![Mira Vex presenting CITYWIRE](docs/citywire-presenter.png)

Mira Vex is an original illustrated news anchor with an asymmetrical bob,
silver hair streak, shaped cheekbones and jaw, almond eyes, a tailored jacket,
earpiece and lapel microphone. Cyan studio light and ink shadows give the
streetcast a restrained animated noir look. The user's reference informed the
lighting and graphic contrast. The drawing, character and broadcast branding
are original; no show footage, character artwork or music is included.

The drawing lives in `src/citywire-art.js` as editable Canvas paths. Five mouth
shapes and two eyelid states produce ten cached portraits. Breathing and a small
tilt give the held drawing motion. A larger portrait, quiet studio backdrop,
readable headlines, lower third and reserved breaking-news color replace the
prototype's floating face, neon outline, waveform and grid.

## Runtime budget

`src/citywire-screen.js` gives both faces of the suspended screen one shared
1280 × 640 layout texture and one immutable 1920 × 768 expression atlas. Rear
geometry rotates 180 degrees; the canvas is never mirrored. A gutter around
each pose prevents neighboring atlas cells bleeding into the image.

Expressions change at up to 12 Hz through texture UV uniforms, without canvas
redraws or GPU texture uploads. The existing visible-display scheduler uploads
the layout at most once per second on Low, twice on Balanced or four times on
High. Each scheduled display job uploads one layout, including this two-sided
TV. Offscreen and paused presenter updates stop. The atlas has no mipmaps and
uses linear filtering; the layout retains normal mipmaps for street viewing.

## Speech

The announcer uses calm public-address phrasing, a measured speaking rate and
the voice's normal pitch. Automatic selection ranks available voices labelled
Natural/Neural, Enhanced or Premium ahead of basic voices, and avoids novelty
voices. These labels are a selection heuristic, not an audio-quality guarantee.
English voices can also be selected explicitly under **Esc → Newscaster voice**.
Use **Preview voice** to hear the terminal-style delivery on your own device.

The selected voice is remembered in this browser. Voices that load after the
game starts populate the menu; a temporarily missing saved voice falls back to
the best available option without forgetting the preference. Previews stop on
resume, mute, volume changes or another selection. Master volume zero prevents
new speech from being queued. Without speech support, the report still appears
as captions. Routine reports have a longer slot to fit the measured delivery.

The screen, captions and nearby system voice use the same story selection.
A new report cancels the previous utterance. Visible reports wait for their
scheduled layout update before speech starts. Pending speech holds a resting
mouth; `onstart`, available word-boundary events, completion and cancellation
drive the performance. Stale callbacks cannot affect a replacement report.

Mouth timing is an approximation from text and optional system word boundaries,
not phoneme detection. The browser/OS supplies the voice. Muted or distant
screens retain a silent performance, like a television outside hearing range.
The mouth's estimated timing also follows the configured speaking rate.

The Sound voice catalog was unavailable during this update, so no new recorded
announcer was produced. This implementation improves the existing system voice.
Actual terminal reverberation and speaker filtering need a controllable audio
recording; browser speech does not expose that signal to the game's audio graph.
The preview is the way to audition the voices installed on the player's device.

## Checks

- Unit checks cover delayed speech, word boundaries, completion, story changes,
  silent performance, blinking and headline wrapping.
- WebGPU and forced WebGL pixel comparisons verify the two faces match and the
  mouth/eye poses actually change rendered pixels.
- Full-city checks verify Low's upload budget, an unchanged atlas texture
  version, visible expression updates and offscreen/pause suspension.
- Controlled speech callbacks exercise delayed starts, completion, report
  replacement and stale cancellation callbacks. This checks integration, not
  the quality or exact timing of every operating system voice.
- Voice checks cover natural-voice priority, explicit choices, missing voices,
  late catalog arrival, preview/stop/resume, mute, persistence, an 800×600 pause
  panel and caption-only playback when the speech API is absent. Six unit cases
  and seven local Chromium browser cases pass, including existing WebGPU and
  forced-WebGL presenter checks. The speech cases use controlled callbacks;
  no listening-quality pass is claimed for an unavailable generated voice.

The `?test=1` development harness can export the exact broadcast artwork for
review. Normal game URLs expose no development manipulation hooks.
