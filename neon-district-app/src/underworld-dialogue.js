import {
  BLADES,
  UNDERWORLD_JOBS,
  bladePrice,
  bladeUnlocked,
  buyBlade,
  equipBlade,
  buyUnderworldService,
  beginUnderworldJob,
  collectUnderworldJob,
  chooseLedgerRecipient,
  finishUnderworldJob,
  claimUnderworldCache,
  restUnderworld,
} from './underworld.mjs';
import { UNDERWORLD_CONTACTS, underworldGoal } from './underworld-plan.mjs';

// The host owns modal/pointer-lock and wallet/health state. Only confirmed
// actions reach transactions; closing a conversation has no economy effects.
export function createUnderworldDialogue({
  state,
  show,
  choice,
  toast,
  resources,
  commit,
  changed,
  hide,
}) {
  const notify = () => changed();
  function transact(action) {
    const { credits, health } = resources(),
      result = action(credits, health);
    if (result.ok) {
      commit(result);
      notify();
    }
    toast(result.message);
  }
  function locker() {
    show({
      type: 'COURIER LOCKER',
      kicker: `LOW SIGNAL ${state.syndicate} · DRAINAGE SIX ${state.shelter}`,
      title: 'WHAT YOU CARRY OUT',
      body: `Your selected blade occupies equipment slot 3. Blades share the same reach; their damage and posture costs differ.\n\nSELECTED: ${state.owned.length ? BLADES[state.equipped].name.toUpperCase() : 'NONE'}\nVEST: ${state.armourOwned ? `${Math.ceil(state.armour)} / 60 armour` : 'NOT OWNED'}\n\nThe houses keep neutral ground. Draw and duel on the streets.`,
      action: 'CLOSE LOCKER',
    });
    for (const id of state.owned)
      choice(
        `${id === state.equipped ? '✓ ' : ''}EQUIP ${BLADES[id].name.toUpperCase()}`,
        () => {
          if (equipBlade(state, id)) {
            notify();
            toast(`${BLADES[id].name.toUpperCase()} / EQUIPPED IN SLOT 3`);
          }
        }
      );
  }
  function armory() {
    const c = UNDERWORLD_CONTACTS.find((c) => c.id === 'nix');
    show({
      type: c.role,
      kicker: c.name.toUpperCase(),
      title: 'NOTHING HERE IS FACTORY NEW',
      body: `${c.line}\n\nStreetsteel: 420₡ base · 10% less damage, 20% less cut effort.\nRedline: 900₡ base · 22% more damage, 30% more cut effort.\nGhostwire: 880₡ base · 5% more damage, 30% less effort; needs 2 trust with either faction.\n\n${state.syndicate >= 2 ? 'Rook’s account gives you a 10% blade discount.' : 'Two Low Signal trust unlocks a 10% blade discount.'}\nWallet: ${resources().credits}₡. Purchase only after reviewing a blade.`,
      action: 'OPEN MY LOCKER',
      onAction: locker,
    });
    for (const id of ['streetsteel', 'redline', 'ghost'])
      choice(
        `${state.owned.includes(id) ? 'OWNED' : bladeUnlocked(state, id) ? `${bladePrice(state, id)}₡` : 'TRUST LOCKED'} / ${BLADES[id].name.toUpperCase()}`,
        () => {
          if (state.owned.includes(id)) {
            locker();
            return;
          }
          show({
            type: 'DEADBOLT / INSPECT BLADE',
            kicker: bladeUnlocked(state, id)
              ? 'AVAILABLE'
              : 'EARN 2 TRUST FIRST',
            title: BLADES[id].name.toUpperCase(),
            body: `${BLADES[id].description}\n\nPRICE: ${bladePrice(state, id)}₡\nWALLET: ${resources().credits}₡\n\nPurchasing equips this blade in slot 3. Your other blades remain in the locker.`,
            action: `PURCHASE / ${bladePrice(state, id)}₡`,
            onAction: () => transact((credits) => buyBlade(state, id, credits)),
          });
        }
      );
  }
  function service(id) {
    const doctor = id === 'moss',
      c = UNDERWORLD_CONTACTS.find((c) => c.id === id);
    show({
      type: c.role,
      kicker: c.name.toUpperCase(),
      title: doctor
        ? 'NO LICENSE. STEADY HANDS.'
        : 'SOMETHING HOT BEFORE YOU GO',
      body: `${c.line}\n\n${doctor ? 'Treatment restores all health for 35₡. A lined vest absorbs 25% of street combat damage until its 60 armour points run out. First vest: 260₡; repairs: 60₡. Drainage trust 2 gives a 25% vest discount.' : 'A bowl of broth restores 25 health for 18₡.'}\n\nHEALTH: ${Math.ceil(resources().health)} / 100 · ARMOUR: ${Math.ceil(state.armour)} / 60\nYou only pay for a service you need.`,
      action: doctor ? 'TREAT WOUNDS / 35₡' : 'ORDER BROTH / 18₡',
      onAction: () =>
        transact((credits, health) =>
          buyUnderworldService(
            state,
            doctor ? 'clinic' : 'drink',
            credits,
            health
          )
        ),
    });
    if (doctor)
      choice(state.armourOwned ? 'REPAIR VEST' : 'INSPECT LINED VEST', () => {
        const price = Math.round(
          (state.armourOwned ? 60 : 260) * (state.shelter >= 2 ? 0.75 : 1)
        );
        show({
          type: 'MOSS / BODY ARMOUR',
          kicker: 'STREET COMBAT PROTECTION',
          title: state.armourOwned ? 'PATCH THE LINING' : 'LINED COURIER VEST',
          body: `Absorbs 25% of combat damage, using one armour point per damage absorbed. Does not cushion falls or vehicle wrecks.\n\n${state.shelter >= 2 ? 'DRAINAGE SIX DISCOUNT / ' : ''}PRICE: ${price}₡\nCURRENT ARMOUR: ${Math.ceil(state.armour)} / 60`,
          action: `${state.armourOwned ? 'REPAIR' : 'BUY'} / ${price}₡`,
          onAction: () =>
            transact((credits, health) =>
              buyUnderworldService(state, 'armour', credits, health)
            ),
        });
      });
  }
  function boss(id) {
    const c = UNDERWORLD_CONTACTS.find((c) => c.id === id),
      active = state.job;
    if (active) {
      const job = UNDERWORLD_JOBS[active.id],
        ready = active.stage === 'deliver' && active.recipient === id;
      show({
        type: c.role,
        kicker: `${c.name.toUpperCase()} · TRUST ${id === 'rook' ? state.syndicate : state.shelter}`,
        title: job.title,
        body: `${c.line}\n\n${ready ? (active.id === 'ledger' ? (id === 'rook' ? '“An original ledger. No copies. The families will keep paying; you won’t have to.”' : '“The debts are real. The interest was invented. Hand it over and we settle this ourselves.”') : '“That’s the box. Set it down. We’ll remember the run.”') : `Next stop: ${underworldGoal(state).name}. The marked route is on your minimap.`}\n\n${active.id === 'ledger' ? 'ROOK: 480₡, +2 Low Signal trust, blade discount.\nVALE: 320₡, +2 Drainage trust, vest discount.\nEither choice opens Ghostwire stock. The original can only go to one boss.' : `PAY: ${job.reward}₡ · +1 ${id === 'rook' ? 'Low Signal' : 'Drainage Six'} trust.`}`,
        action: ready ? 'HAND OVER PACKAGE' : 'BACK TO THE RUN',
        onAction: ready
          ? () => {
              const result = finishUnderworldJob(state, id);
              if (!result) return;
              commit({ credits: resources().credits + result.credits });
              notify();
              show({
                type: c.role,
                kicker: `+${result.credits}₡ · ${result.faction === 'syndicate' ? 'LOW SIGNAL' : 'DRAINAGE SIX'} TRUST INCREASED`,
                title: result.ledger
                  ? id === 'vale'
                    ? 'THE DEBTS STOP HERE'
                    : 'THE BOOK STAYS OPEN'
                  : 'THE CREW REMEMBERS',
                body: result.ledger
                  ? id === 'vale'
                    ? 'Vale tears out the interest pages. By morning, six families have a room they can call their own. Rook still takes your calls, but his discount belongs to his couriers.'
                    : 'Rook locks the register in his desk. Your balance rises. In Drainage Six, the rent collector keeps the same hours. Nix now recognizes your account.'
                  : 'A short nod, a counted payment. The next job will be available after a minute of active play. Your trust and purchases are saved.',
                action: 'LEAVE THE OFFICE',
              });
            }
          : null,
      });
      if (
        active.id === 'ledger' &&
        active.stage === 'deliver' &&
        active.recipient !== id
      )
        choice(`BRING THE REGISTER TO ${c.name.toUpperCase()}`, () => {
          chooseLedgerRecipient(state, id);
          notify();
          boss(id);
        });
      return;
    }
    const jobId =
        id === 'rook' ? (state.ledgerChoice ? 'coils' : 'ledger') : 'filters',
      job = UNDERWORLD_JOBS[jobId],
      wait = Math.ceil(state.cooldown[id]);
    show({
      type: c.role,
      kicker: `${c.name.toUpperCase()} · TRUST ${id === 'rook' ? state.syndicate : state.shelter}`,
      title: wait ? 'THE CREW IS STILL OUT' : job.title,
      body: `${c.line}\n\n${wait ? `The next runner checks in after ${wait} seconds of active play. Visit the bar, clinic or armory while you wait.` : job.description}\n\n${!wait ? `PAY: ${job.reward}₡${jobId === 'ledger' ? ' / A SECOND RECIPIENT MAY PAY LESS' : ''}` : ''}\n${state.ledgerChoice ? `The register went to ${state.ledgerChoice === 'rook' ? 'Rook. The debt collectors still visit.' : 'Vale. Six households no longer owe interest.'}` : 'The two houses share these tunnels. They do not share a conscience.'}`,
      action: wait ? 'LEAVE THE OFFICE' : 'ACCEPT THE JOB',
      onAction: wait
        ? null
        : () => {
            if (beginUnderworldJob(state, jobId)) {
              notify();
              toast(`${job.title} / FOLLOW THE PICKUP ROUTE`);
            }
          },
    });
  }
  function pickup(id) {
    if (
      !state.job ||
      state.job.stage !== 'collect' ||
      UNDERWORLD_JOBS[state.job.id].pickup !== id
    ) {
      toast('SEALED STOCK / SPEAK TO ROOK OR VALE FOR WORK');
      return;
    }
    const ledger = id === 'ledger';
    show({
      type: 'DEADBOLT / HELD FOR COLLECTION',
      kicker: ledger ? 'NIX / A WORD BEFORE YOU GO' : 'RUNNER STOCK',
      title: UNDERWORLD_JOBS[state.job.id].title,
      body: ledger
        ? 'Nix slides a cloth-wrapped register across the desk. “Six families. Thirty years of rent. Rook calls it collateral. Vale calls it a sentence.”\n\nYou can deliver the original to either boss. No one gets a duplicate.'
        : 'The seals match the work order. Collect the package and follow the drop-off line back to your client.',
      action: 'COLLECT SEALED PACKAGE',
      onAction: () => {
        if (collectUnderworldJob(state, id)) {
          notify();
          toast('PACKAGE COLLECTED / FOLLOW THE DROP-OFF LINE');
          if (ledger) {
            show({
              type: 'A DEBT IN AMBER',
              kicker: 'THE ORIGINAL IS IN YOUR HANDS',
              title: 'WHO GETS THE REGISTER?',
              body: 'Rook offers 480₡ and access to his weapon discount. Vale offers 320₡ and discounted armour. Each gives two trust and unlocks Ghostwire stock. You can change your recipient before handing over the ledger.',
              action: 'MARK ROOK / LOW SIGNAL',
              onAction: () => {
                chooseLedgerRecipient(state, 'rook');
                notify();
              },
            });
            choice('MARK VALE / DRAINAGE SIX', () => {
              chooseLedgerRecipient(state, 'vale');
              notify();
            });
          }
        }
      },
    });
  }
  function open(id) {
    if (id === 'rook' || id === 'vale') {
      boss(id);
      return;
    }
    if (id === 'nix') {
      armory();
      return;
    }
    if (id === 'locker') {
      locker();
      return;
    }
    if (id === 'moss' || id === 'tala') {
      service(id);
      return;
    }
    if (['ledger', 'filters', 'coils'].includes(id)) {
      pickup(id);
      return;
    }
    if (id === 'cache') {
      show({
        type: 'DEADBOLT / LOST PROPERTY',
        kicker: 'ABANDONED LOCKBOX',
        title: state.cacheTaken ? 'ONLY DUST LEFT' : 'AN OLD COURIER’S PAY',
        body: state.cacheTaken
          ? 'You already claimed this box. Its contents do not replenish.'
          : 'A paper envelope holds 85 credits. The name has washed off. This is a one-time find.',
        action: state.cacheTaken ? 'CLOSE BOX' : 'CLAIM 85₡',
        onAction: () => {
          const amount = claimUnderworldCache(state);
          if (amount) {
            commit({ credits: resources().credits + amount });
            notify();
            toast('+85₡ / LOCKBOX EMPTIED');
          }
        },
      });
      return;
    }
    if (id.startsWith('rest-')) {
      const room = id.slice(5);
      hide();
      const result = restUnderworld(state, room, resources().health);
      commit({ health: result.health, rest: true });
      notify();
      toast(
        `SIGNAL SHIELDED / ${result.recovered ? `+${result.recovered} HP` : 'RESTING'} · STAY IN THE HOUSE TO LAY LOW`
      );
      return;
    }
    const c = UNDERWORLD_CONTACTS.find((c) => c.id === id);
    if (c)
      show({
        type: c.role,
        kicker: c.name.toUpperCase(),
        title: 'WORD BELOW THE STREET',
        body: `${c.line}\n\nLow Signal: Rook’s jobs, Tala’s bar and your weapon locker.\nDrainage Six: Vale’s crew, Moss’s clinic and free bunks.\nDeadbolt: Nix’s blades, sealed pickups and salvage.`,
        action: 'BACK TO THE TUNNELS',
      });
  }
  return { open, locker };
}
