# Metro Loop implementation notes

The visible elevated loop is built as two offset TubeGeometry rails, instanced sleepers and instanced support piers. The elevated three-car train follows a Catmull-Rom loop and pauses at four route points.

Each station has a ground-level entry, an underground concourse, a lower platform and a reusable subway cabin scene. The train door interaction appears only while the train is docked. Choosing a destination sends the carriage along the real elevated loop while the streamed city remains visible through clear panoramic side and end windows. Riders can freely pan the camera around the moving carriage, then arrive on the destination platform.

The city loop runs locally; it does not require a server-side transit service.

The minimap station markers are redrawn above building footprints so they stay visible; the HUD legend now includes METRO.


## Panoramic city-view ride (0.10.9)

The carriage now follows the real `metroLoopCurve` between the selected stations. During travel the city `world` remains visible and chunk streaming follows the train position, so buildings, advertisements, traffic and districts are rendered outside the clear panoramic side and end windows. Mouse movement provides 360-degree horizontal panning and limited vertical tilt. The minimap tracks the moving carriage while in transit. On arrival, the exterior world is hidden again and the player is placed on the destination station platform.


## Build 0.11.1 additions
- Elevated air-highway perimeter loop with three feeder lanes and autonomous flying traffic.
- Air-highway vehicles and aerial police craft are grappleable moving anchors.
- Five-level wanted/warrant state, police pursuit and off-radar dissolution. Minimap radar discs and last-known search zone visualize detection.
- Player vehicle health, collision damage, pedestrian impact knockback/ragdoll-style motion, explosions and recovery replacement.
