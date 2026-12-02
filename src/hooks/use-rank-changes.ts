'use client';

import { useEffect, useRef, useState } from 'react';

export type RankChange = {
  delta: number;
  direction: 'up' | 'down';
};

export function useRankChanges(
  orderedIds: string[],
  highlightDurationMs = 1800
): Record<string, RankChange> {
  const [rankChanges, setRankChanges] = useState<Record<string, RankChange>>(
    {}
  );
  const prevRanksRef = useRef<Map<string, number> | null>(null);
  const orderKey = orderedIds.join('|');

  useEffect(() => {
    const nextIds = orderKey ? orderKey.split('|') : [];
    const nextRanks = new Map<string, number>(
      nextIds.map((id, idx) => [id, idx])
    );

    if (prevRanksRef.current === null) {
      prevRanksRef.current = nextRanks;
      return;
    }

    const changes: Record<string, RankChange> = {};
    for (const [id, nextIdx] of nextRanks.entries()) {
      const prevIdx = prevRanksRef.current.get(id);
      if (prevIdx !== undefined && prevIdx !== nextIdx) {
        const delta = prevIdx - nextIdx;
        changes[id] = {
          delta,
          direction: delta > 0 ? 'up' : 'down',
        };
      }
    }

    prevRanksRef.current = nextRanks;

    if (Object.keys(changes).length === 0) {
      return;
    }

    const applyTimer = setTimeout(() => {
      setRankChanges(changes);
    }, 0);

    const clearTimer = setTimeout(() => {
      setRankChanges({});
    }, highlightDurationMs);

    return () => {
      clearTimeout(applyTimer);
      clearTimeout(clearTimer);
    };
  }, [orderKey, highlightDurationMs]);

  return rankChanges;
}
