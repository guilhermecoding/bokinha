'use client';

import { createContext, useContext } from 'react';
import type { ScoreboardConnectionStatus } from '@/hooks/use-scoreboard-stream';
import type { ScoreboardEntryDTO } from '@/services/scoreboard/scoreboard.type';

export type TeamContestStreamContextValue = {
  scoreboard: ScoreboardEntryDTO[] | null;
  connectionStatus: ScoreboardConnectionStatus;
  contestSlug: string;
  registerInitialScoreboardVersion: (version: string) => void;
};

export const TeamContestStreamContext =
  createContext<TeamContestStreamContextValue | null>(null);

export function useTeamContestStream(): TeamContestStreamContextValue | null {
  return useContext(TeamContestStreamContext);
}
