# The houses below the streets

The municipal corridors now connect three inhabited spaces. Enter a violet-lit
alley hatch in Lower Grid, Kabuki Ward, Neon Mile or the Federal District. The
underground map shows contacts, the current pickup/drop-off route and all four
working street exits. Follow the marked floor lanes and press **E** at a contact.

| House | People and places | What you can do |
| --- | --- | --- |
| Low Signal | Vesper Rook's office, Bishop at the door, Tala's bar, card players, lounge sofas and curtained bunks | Take syndicate jobs, buy restorative broth, change your owned blade and hide from a warrant |
| Drainage Six | Iona Vale's crew office, Moss's clinic, communal kitchen, laundry and sleeping bays | Run supplies, treat wounds, buy/repair armour and rest |
| Deadbolt Exchange | Nix Calder's weapon counter, repair islands, hanging cages, salvage stalls and courier stock | Inspect and buy blades, collect assigned packages and claim a one-time lockbox |

The houses are neutral ground. Street combat remains outside; drawn katana rigs
and attacks are suppressed by the existing interior rules. Residents include
brokers, crew bosses, door guards, hustlers, card players, exhausted couriers,
medics and scavengers, with eight named, individually dressed contacts. Five
background residents walk short routes and pause at their destinations. Existing
procedural crowd murmur follows nearby residents and respects mute/pause.

## In-game views

These are unedited captures of the running game, with the normal HUD.

![Vesper Rook in the Low Signal office](previews/underworld/low-signal.png)

![Patrons and a moving server in Low Signal’s bar](previews/underworld/low-signal-bar.png)

![Nix Calder’s counter and three available blades](previews/underworld/deadbolt.png)

![Drainage Six’s curtained sleeping bays](previews/underworld/drainage-bunks.png)

## A debt in amber

Rook wants the original debt register held at Deadbolt. Collect the physical
package, then deliver it to one of two bosses:

- **Rook:** 480 credits and two Low Signal trust. Families keep paying; Nix gives
  you a 10% blade discount.
- **Vale:** 320 credits and two Drainage Six trust. The interest pages disappear;
  Moss gives you a 25% vest/repair discount.

Either relationship unlocks Ghostwire stock. You can change the marked recipient
before handover; the original can only be delivered and paid for once. Dialogue
remembers the outcome. Vale also offers filter runs, and Rook offers signal-coil
runs after the register job. These repeatable jobs require a real pickup and
return trip, with a 60-second active-play cooldown for the client after delivery.

Pickup/drop-off distance is measured along the furnished underground layout,
including doors and corridor junctions. An unfinished job points back to an
alley entrance when you leave the underground. The existing surface route
planner does not price hidden underground shortcuts into ordinary city ETAs.

## Blades and services

| Blade | Base price | Combat effect |
| --- | ---: | --- |
| Streetsteel | 420 | 10% less damage; 20% less posture consumed per cut |
| Redline | 900 | 22% more damage; 30% more posture consumed per cut |
| Ghostwire | 880 | 5% more damage; 30% less posture consumed per cut; requires two trust with either house |

Blades have distinct steel/grip colors and share the existing katana reach,
collision, parry and combo mechanics. An owned blade occupies slot **3**; change
it at the locker or through Nix. Aya's licensed Monofilament remains available
and old saves retain it. No firearms are added by this update.

Moss sells a 60-point vest for 260 credits and repairs it for 60. The vest absorbs
25% of combat damage until exhausted; falls and wrecks retain their existing
damage rules. Remaining armour appears beneath health. Treatment costs 35;
Tala's broth costs 18 and restores 25 health. Full health/intact armour do not
incur a charge. Purchases require confirmation, and cancellation, duplicate
purchases, trust locks and insufficient funds do not spend credits.

Bunks restore up to 18 health with a 90-second cooldown per house. Rest also
restores stamina and activates the existing faster warrant decay while you stay
in a safehouse. Leaving the house removes that shielding. The old repeatedly
lootable cache now pays 85 credits once. Purchases, selected blade, armour,
faction trust, jobs, consequences, cache state and cooldowns survive save reload
and export/import.

## Rendering and verification

The scene uses 23 static fixture batches, one 4 MiB sign atlas, existing
character geometry and 28 residents. Performance shows 22 residents and one local point
light; other profiles show 28 and two. A hemisphere fill keeps faces readable.
Resident updates run at six or ten Hz only while the underground is visible.
The entrance, pause, modal and death/recovery flows retain their existing input
handling. There are no animated sign uploads or new soundtrack resources.

Unit checks cover connected floor geometry, both ledger outcomes, repeatable
work, transactional purchases, armour, cooldowns, legacy saves/export/import and
actual melee damage/posture effects. Browser checks exercise the furnished
collision plan, walking to contacts, both renderers, resident movement,
quality/pause budgets, the complete ledger route, purchases/cancellation,
clinic/rest/cache interactions and persistence. See the PR for recorded results.

Local macOS validation: **35 related unit checks and 17 browser cases pass**.
The five underground cases cover WebGPU/forced WebGL layout and progression,
all four exits, same-hatch re-entry, real keyboard walks between the three hubs,
cancellation/purchase/insufficient funds, armour wear, treatment, rest, one-time
loot, save reload and preserving the selected city delivery after shopping.
The other twelve cases cover existing katana contacts/guard/parry/audio,
fatal falls and vehicle wrecks, underground death/recovery, remapping and
portable saves, and automatic WebGL fallback. All pass without browser errors.
The production build and typecheck pass; lint retains the unrelated existing
PortfolioTransactions warning. Hosted Mac/Windows CI is separate from these
local results.
