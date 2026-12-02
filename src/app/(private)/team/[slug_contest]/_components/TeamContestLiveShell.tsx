'use client';

import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import BoxContainer from '@/components/BoxContainer';
import RegressiveTimer from '@/components/RegressiveTime/RegressiveTimer';
import Section from '@/components/Section';
import { useScoreboardStream } from '@/hooks/use-scoreboard-stream';
import getContestStatus, { type ContestStatus } from '@/lib/get-content-status';
import type {
  ContestScheduleDTO,
  ContestScheduleSnapshotDTO,
} from '@/services/contest/contest.type';
import GreetingUser from './GreetingUser';
import { TeamContestStreamContext } from './TeamContestStreamContext';
import TimeContest from './TimeContest';

const MAX_BOUNDARY_TIMEOUT_MS = 3_600_000;
const EMPTY_QUESTIONS: never[] = [];
const EMPTY_SCOREBOARD: never[] = [];

function RunningQuestionsSkeleton() {
  return (
    <BoxContainer className='h-64 rounded-3xl animate-pulse bg-white/80'>
      <span className='sr-only'>Carregando questões...</span>
    </BoxContainer>
  );
}

function RunningScoreboardSkeleton() {
  return (
    <BoxContainer className='h-64 rounded-3xl animate-pulse bg-white/80'>
      <span className='sr-only'>Carregando placar...</span>
    </BoxContainer>
  );
}

export default function TeamContestLiveShell({
  contest,
  firstName,
  initialStatus,
  initialServerNow,
  initialScheduleVersion,
  hasRunningContent,
  questionsSlot,
  scoreboardSlot,
}: {
  contest: ContestScheduleDTO;
  firstName: string;
  initialStatus: ContestStatus;
  initialServerNow: string;
  initialScheduleVersion: string;
  hasRunningContent: boolean;
  questionsSlot: ReactNode;
  scoreboardSlot: ReactNode;
}) {
  const router = useRouter();
  const [liveStatus, setLiveStatus] = useState<ContestStatus>(initialStatus);
  const currentRouteSlugRef = useRef<string>(contest.slug);
  const prevStatusRef = useRef<ContestStatus>(initialStatus);

  useEffect(() => {
    currentRouteSlugRef.current = contest.slug;
  }, [contest.slug]);

  const handleScheduleChange = useCallback(
    (next: ContestScheduleSnapshotDTO) => {
      if (next.slug && next.slug !== currentRouteSlugRef.current) {
        currentRouteSlugRef.current = next.slug;
        router.replace(`/team/${next.slug}`);
      }
    },
    [router]
  );

  const stream = useScoreboardStream({
    contestId: contest.id,
    initialQuestions: EMPTY_QUESTIONS,
    initialScoreboard: EMPTY_SCOREBOARD,
    initialVersion: '',
    mode: liveStatus === 'RUNNING' ? 'full' : 'schedule',
    initialSchedule: contest,
    initialScheduleVersion,
    initialServerNow,
    onScheduleChange: handleScheduleChange,
  });

  const liveSchedule = stream.schedule ?? contest;

  useEffect(() => {
    let boundaryTimer: ReturnType<typeof setTimeout> | null = null;

    const clearBoundaryTimer = () => {
      if (boundaryTimer) {
        clearTimeout(boundaryTimer);
        boundaryTimer = null;
      }
    };

    const syncStatusAndArmBoundary = () => {
      clearBoundaryTimer();

      const syncedNowMs = Date.now() + stream.clockOffsetMs;
      const nextStatus = getContestStatus(
        liveSchedule.startTime,
        liveSchedule.endTime,
        syncedNowMs
      );
      setLiveStatus(nextStatus);

      if (nextStatus === 'BEFORE') {
        const startMs = new Date(liveSchedule.startTime).getTime();
        const delay = Math.max(
          25,
          Math.min(startMs - syncedNowMs + 25, MAX_BOUNDARY_TIMEOUT_MS)
        );
        boundaryTimer = setTimeout(syncStatusAndArmBoundary, delay);
      } else if (nextStatus === 'RUNNING') {
        const endMs = new Date(liveSchedule.endTime).getTime();
        const delay = Math.max(
          25,
          Math.min(endMs - syncedNowMs + 25, MAX_BOUNDARY_TIMEOUT_MS)
        );
        boundaryTimer = setTimeout(syncStatusAndArmBoundary, delay);
      }
    };

    const initTimer = setTimeout(syncStatusAndArmBoundary, 0);

    const handleVisibility = () => {
      if (!document.hidden) {
        syncStatusAndArmBoundary();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearTimeout(initTimer);
      clearBoundaryTimer();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [liveSchedule.startTime, liveSchedule.endTime, stream.clockOffsetMs]);

  useEffect(() => {
    const prevStatus = prevStatusRef.current;
    prevStatusRef.current = liveStatus;

    if (liveStatus !== 'RUNNING') {
      return;
    }

    const retryTimers: ReturnType<typeof setTimeout>[] = [];

    if (!hasRunningContent || prevStatus !== 'RUNNING') {
      router.refresh();
    }

    if (!hasRunningContent) {
      for (const delay of [1200, 2400, 3600]) {
        retryTimers.push(
          setTimeout(() => {
            router.refresh();
          }, delay)
        );
      }
    }

    return () => {
      for (const timer of retryTimers) {
        clearTimeout(timer);
      }
    };
  }, [liveStatus, hasRunningContent, router]);

  const handleTimerExpired = useCallback(() => {
    setLiveStatus(
      getContestStatus(
        liveSchedule.startTime,
        liveSchedule.endTime,
        Date.now() + stream.clockOffsetMs
      )
    );
  }, [liveSchedule.startTime, liveSchedule.endTime, stream.clockOffsetMs]);

  const contextValue = useMemo(
    () => ({
      scoreboard: stream.hasLiveScoreboard ? stream.scoreboard : null,
      connectionStatus: stream.connectionStatus,
      contestSlug: liveSchedule.slug,
      registerInitialScoreboardVersion: stream.seedInitialScoreboardVersion,
    }),
    [
      stream.hasLiveScoreboard,
      stream.scoreboard,
      stream.connectionStatus,
      liveSchedule.slug,
      stream.seedInitialScoreboardVersion,
    ]
  );

  return (
    <TeamContestStreamContext.Provider value={contextValue}>
      {liveStatus === 'BEFORE' ? (
        <RegressiveTimer
          startDate={liveSchedule.startTime}
          clockOffsetMs={stream.clockOffsetMs}
          onTimeExpired={handleTimerExpired}
        />
      ) : liveStatus === 'FINISHED' ? (
        <Section className='h-[80vh] flex justify-center items-center'>
          <h1 className='font-bold text-muted-foreground text-3xl'>
            Competição Finalizada
          </h1>
        </Section>
      ) : (
        <>
          <Section>
            <BoxContainer className='flex max-[1170px]:flex-col justify-between items-center max-[1170px]:gap-4 max-[1170px]:text-center rounded-3xl'>
              <GreetingUser
                firstName={firstName}
                contestName={liveSchedule.name}
              />
              <TimeContest
                startTime={liveSchedule.startTime}
                endTime={liveSchedule.endTime}
                clockOffsetMs={stream.clockOffsetMs}
              />
            </BoxContainer>
          </Section>
          <Section className='flex gap-3 flex-row max-[1170px]:flex-col'>
            <div className='min-w-9/12'>
              {hasRunningContent ? (
                questionsSlot
              ) : (
                <RunningQuestionsSkeleton />
              )}
            </div>
            <div className='w-full'>
              {hasRunningContent ? (
                scoreboardSlot
              ) : (
                <RunningScoreboardSkeleton />
              )}
            </div>
          </Section>
        </>
      )}
    </TeamContestStreamContext.Provider>
  );
}
