import { useRouter } from 'next/router';
import { useRef, useState } from 'react';

// Keep collection choices in router-managed URLs so Back, Forward, and reload
// restore the same list without replacing Next.js's history metadata.
export default function useCollectionFilters<Key extends string>(
  defaults: Record<Key, string>
) {
  const router = useRouter();
  const pending = useRef<typeof router.query | null>(null);
  const revision = useRef(0);
  const [optimistic, setOptimistic] = useState<typeof router.query | null>(
    null
  );
  const current = optimistic ?? router.query;
  const values = Object.fromEntries(
    (Object.keys(defaults) as Key[]).map((key) => [
      key,
      router.isReady && typeof current[key] === 'string'
        ? current[key]
        : defaults[key],
    ])
  ) as Record<Key, string>;

  function update(changes: Partial<Record<Key, string>>) {
    const query = { ...(pending.current ?? router.query) };
    for (const key of Object.keys(changes) as Key[]) {
      const value = changes[key];
      if (!value || value === defaults[key]) delete query[key];
      else query[key] = value;
    }
    pending.current = query;
    setOptimistic(query);
    const version = ++revision.current;
    const settled = () => {
      if (version !== revision.current) return;
      pending.current = null;
      setOptimistic(null);
    };
    void router
      .replace(
        // Anchors are arrival destinations, not filter state. Keeping one here
        // makes Next scroll back to that heading after every filter update.
        { pathname: router.pathname, query, hash: '' },
        undefined,
        { shallow: true, scroll: false }
      )
      .then(settled, settled);
  }

  return [values, update, current] as const;
}
