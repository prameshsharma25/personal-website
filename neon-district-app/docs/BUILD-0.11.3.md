# Build 0.11.3 — CITYWIRE Streetcast Audio

The suspended CityWire television now has a local reporter voice when the player walks near it. Mira Vex reads a short report matched to the current fictional CityWire headline. Voice volume is attenuated by player distance, and a matching on-screen caption appears nearby.

The implementation uses browser `speechSynthesis` and the operating system's installed voices. It does not stream audio, call a remote service, or download recordings. Speech is gated by the existing AUDIO ON control and starts after the player has clicked ENTER THE CITY. It stops when the player leaves the screen's broadcast radius, enters an interior, dies, or mutes audio.

The Web Speech API does not expose speech output as a Web Audio source, so this version provides distance-based loudness rather than true 3D stereo positioning. Use a current Chrome build with an English system voice for the most reliable result.
