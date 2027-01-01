# City directory and courier board

Press **M**, or select **NAVIGATE** above the minimap. The directory pauses the
city, including delivery clocks. M, Escape or Back to city closes it. M can be
changed in the existing Controls & save files menu; older custom layouts keep
their bindings, even if M was already assigned to movement.

**Places** searches by name, district and category. Entries include public
building doors, Kage Irezumi, AMEYU, bars, shrine approaches, metro entrances,
safehouse hatches, service stations and the Federal rooftop registry. Selecting
one sets a destination pin, travelled distance, estimated time and turn/transfer
instructions on the existing minimap. Clear place route removes the detour;
Resume active task restores the current delivery, rescue or story objective.

**Courier jobs** lists the six Guild contracts with destinations, briefs, base
pay and deadlines. Accept any available contract to route to pickup. The clock
starts when the parcel is collected; guidance then changes to drop-off. A live
contract cannot be replaced or restarted by selecting it again. Other Guild
contracts become available after completion. The Last Clean Litre card routes
to Night Dispatch or tracks that story's current objective.

Routes reuse the collision-aware, time-weighted city planner, including mapped
street, affordable metro, lift and rooftop connections. Indoor guidance leads
to an exit first; underground exits are compared with the remaining surface
journey included in their cost. Arrival at a selected building is acknowledged
inside. ETAs remain estimates of mapped foot/transit travel, not predictions of
traffic or player driving speed. Navigation pins are session-only; accepted
contracts continue to use the existing persistent save.

The directory is DOM-only, rendered on opening/filtering, with no new lights,
models, textures or per-frame list updates. Keyboard tabs, search, focus trapping
and Escape work without sending movement or combat input to the simulation.

Checks: `tests/veilrun-directory.test.ts` covers catalog targets, search, job
selection guards and control migration. `tests/browser/veilrun-directory.spec.ts`
exercises both rendering backends using real menu clicks, pickup/drop-off,
detours, pause, remapping, reload and indoor/underground guidance.
