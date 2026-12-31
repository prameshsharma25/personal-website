# Build 0.10.7 implementation notes

- The CITYWIRE bridge presenter is generated as a CanvasTexture, so it adds no external media downloads. The character is a stylized fictional cyberpunk news anchor, not a copy of a copyrighted television character.
- The broadcast is fictional in-world news based on the existing crime/civic story table; it does not fetch actual current events.
- Player-driven fuel is finite. To refill, drive to a glowing SYNFUEL stand and press E without exiting. Nitro on bikes is finite and refilled with fuel at a service point.
- Chase view adds a simple low-poly courier driver model parented to the vehicle. It is shown only while CHASE is active.
- Grapple retraction speed is increased but remains subject to existing collision-aware player movement and rope constraints.


Build 0.11.1 adds procedural air-highway geometry and local procedural vehicle/impact effects. No third-party external model assets were added.
