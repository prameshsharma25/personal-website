import { useEffect, useRef, useState, type SetStateAction } from 'react';
import { ACCESSION, type ReferenceProtein } from './protein-annotations';

type Region = { name: string; notes: string; chain: string; keys: string[] };
const initial = () => ({
  reference: null as ReferenceProtein | null,
  accession: '',
  referenceLoading: false,
  referenceError: '',
  selectedKeys: [] as string[],
  activeAnnotationId: null as string | null,
  category: 'All',
  radius: 6,
  regions: [] as Region[],
  regionName: '',
  notes: '',
});
type State = ReturnType<typeof initial>;

/** Stable identities keep annotations, requests, and selections attached to a protein. */
export function useProteinInspectionBank() {
  const [states, setStates] = useState<Record<string, State>>({});
  const sessions = useRef(new Map<string, ReturnType<typeof createSession>>());
  function createSession(id: string) {
    const session = {
      generation: 0,
      controller: null as AbortController | null,
      initial: initial(),
      actions: null as ReturnType<typeof actions>,
    };
    function update(change: (previous: State) => State) {
      setStates((previous) => {
        if (sessions.current.get(id) !== session) return previous;
        return { ...previous, [id]: change(previous[id] || session.initial) };
      });
    }
    function field<K extends keyof State>(
      key: K,
      value: SetStateAction<State[K]>
    ) {
      update((old) => ({
        ...old,
        [key]:
          typeof value === 'function'
            ? (value as (previous: State[K]) => State[K])(old[key])
            : value,
      }));
    }
    function cancelReference() {
      session.generation++;
      session.controller?.abort();
      session.controller = null;
      update((old) => ({
        ...old,
        referenceLoading: false,
        referenceError: '',
      }));
    }
    function actions() {
      return {
        cancelReference,
        setAccession(value: string) {
          cancelReference();
          field('accession', value);
        },
        setSelectedKeys(keys: SetStateAction<string[]>) {
          update((old) => ({
            ...old,
            selectedKeys:
              typeof keys === 'function' ? keys(old.selectedKeys) : keys,
            activeAnnotationId: null,
          }));
        },
        selectAnnotation(id: string, keys: string[]) {
          update((old) => ({
            ...old,
            selectedKeys: keys,
            activeAnnotationId: id,
          }));
        },
        setCategory: (v: SetStateAction<string>) => field('category', v),
        setRadius: (v: SetStateAction<number>) => field('radius', v),
        setRegions: (v: SetStateAction<Region[]>) => field('regions', v),
        setRegionName: (v: SetStateAction<string>) => field('regionName', v),
        setNotes: (v: SetStateAction<string>) => field('notes', v),
        reset(ref: ReferenceProtein | null = null, accession = '') {
          cancelReference();
          update(() => ({ ...initial(), reference: ref, accession }));
        },
        clearReference(accession = '') {
          cancelReference();
          update((old) => ({
            ...old,
            reference: null,
            activeAnnotationId: null,
            accession,
            category: 'All',
          }));
        },
        async retrieveReference(
          accession: string
        ): Promise<ReferenceProtein | null> {
          cancelReference();
          const accessionId = accession.trim().toUpperCase();
          field('accession', accessionId);
          if (!ACCESSION.test(accessionId)) {
            field(
              'referenceError',
              'Enter a canonical UniProt accession, such as P00698. Isoform identifiers are not supported yet.'
            );
            return null;
          }
          const generation = session.generation;
          const controller = new AbortController();
          session.controller = controller;
          const current = () =>
            sessions.current.get(id) === session &&
            session.generation === generation &&
            !controller.signal.aborted;
          field('referenceLoading', true);
          try {
            const response = await fetch(
              `/api/protein-annotations?kind=reference&id=${encodeURIComponent(accessionId)}`,
              {
                signal: AbortSignal.any([
                  controller.signal,
                  AbortSignal.timeout(25000),
                ]),
              }
            );
            const data = await response.json();
            if (!response.ok)
              throw new Error(
                data?.error ||
                  'Annotations could not be retrieved. Try again shortly.'
              );
            if (
              !data ||
              typeof data.accession !== 'string' ||
              !ACCESSION.test(data.accession) ||
              typeof data.sequence !== 'string' ||
              !data.sequence ||
              !Array.isArray(data.annotations) ||
              !Array.isArray(data.sources)
            )
              throw new Error(
                'The annotation response could not be read. Try again shortly.'
              );
            if (!current()) return null;
            update((old) => ({
              ...old,
              reference: data,
              activeAnnotationId: null,
              accession: data.accession,
              category: 'All',
            }));
            return data;
          } catch (error) {
            if (current())
              field(
                'referenceError',
                error instanceof Error
                  ? error.message
                  : 'Annotations could not be retrieved. Try again shortly.'
              );
            return null;
          } finally {
            if (current()) {
              session.controller = null;
              field('referenceLoading', false);
            }
          }
        },
      };
    }
    session.actions = actions();
    return session;
  }
  useEffect(() => {
    const active = sessions.current;
    return () => {
      for (const session of active.values()) {
        session.generation++;
        session.controller?.abort();
      }
    };
  }, []);
  return {
    get(id: string) {
      if (!sessions.current.has(id))
        sessions.current.set(id, createSession(id));
      const session = sessions.current.get(id)!;
      return { ...(states[id] || session.initial), ...session.actions };
    },
    remove(id: string) {
      const session = sessions.current.get(id);
      if (session) {
        session.generation++;
        session.controller?.abort();
        sessions.current.delete(id);
      }
      setStates((old) => {
        const next = { ...old };
        delete next[id];
        return next;
      });
    },
  };
}
export function useProteinInspection() {
  return useProteinInspectionBank().get('protein');
}
