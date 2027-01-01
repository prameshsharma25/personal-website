# FLATLINED

Fatal damage now cuts to the courier in third person. The body buckles, rolls
onto its side and settles while nearby traffic, pedestrians and rain slow down.
The city loses color and the FLATLINED title appears below the body. The old
opaque, blurred death card is gone.

![The courier’s collapse in the actual game](previews/flatline/collapse.png)

The sequence takes 4.2 seconds at normal rendering rates: a brief impact hold,
22% world speed, then a taper to a still frame. Its presentation clock is separate
from gameplay time and pointer capture, so releasing the mouse does not freeze
the animation. Frames stop rendering once the sequence settles. Returning to a
hidden tab or losing focus pauses it; Continue sequence resumes it.

Press **R** (or the remapped Recover key) or click **Return to checkpoint** at
any time. **Esc** pauses/resumes the sequence. The OS/browser reduced-motion
preference shows the settled body and title immediately, without an orbit or
slow-motion wait. Respawn removes the body and color filter and restores the
normal camera, equipment and controls.

![The settled courier inside Ameyu](previews/flatline/bathhouse.png)

Falls, combat damage and fatal car/motorcycle wreck trauma share the sequence.
Wreck trauma retains its existing 22 HP cost but can now exhaust health; a
healthy courier survives it. Ejection searches for clearance near walls. Wrecked
vehicles no longer steal the interaction prompt from a usable vehicle nearby.

The courier uses an original articulated mesh with ten moving joints and an
authored collapse, rather than a general ragdoll physics solver. Ground samples
keep the pose above the supporting floor. Camera selection checks solid boxes
and nearby residents, and the camera boom is clipped against the scene’s collision
volumes. Very crowded or confined spaces can still limit framing.

Four shared geometries, nine shared materials and one 64×64 contact-shadow
texture are allocated once and reused across deaths. A small unshadowed fill
light helps the courier read at night. The effect uses a CSS color filter on the
existing canvas; it adds no full-screen render targets, video, soundtrack or
third-party assets. The presentation is compatible with both existing renderers.

Validation: five unit checks cover the timeline at 15/30/60/144 Hz, pauses,
invalid deltas, reduced motion and camera clipping. Browser checks cover actual
fatal falls on WebGPU and forced WebGL, world-time scaling, changing body/camera
poses, held-frame rendering, repeated-death resource reuse, keyboard/button
recovery, bathhouse and underground deaths, blur, remapped Recover and fatal/nonfatal
vehicle wrecks. The separate movement recovery and katana regression suites are
also run. These captures are from local macOS Chromium; hosted compatibility
results remain separate.
