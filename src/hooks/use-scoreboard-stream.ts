'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ContestScheduleDTO,
  ContestScheduleSnapshotDTO,
} from '@/services/contest/contest.type';
import type { QuestionDTO } from '@/services/question/question.type';
import type {
  ScoreboardEntryDTO,
  ScoreboardSnapshotDTO,
} from '@/services/scoreboard/scoreboard.type';

export type ScoreboardConnectionStatus =
  | 'connecting'
  | 'live'
  | 'reconnecting'
  | 'paused';

export function useScoreboardStream({
  contestId,
  initialQuestions,
  initialScoreboard,
  initialVersion,
  mode = 'full',
  initialSchedule = null,
  initialScheduleVersion = '',
  initialServerNow,
  onScheduleChange,
}: {
  contestId: string;
  initialQuestions: QuestionDTO[];
  initialScoreboard: ScoreboardEntryDTO[];
  initialVersion: string;
  mode?: 'full' | 'schedule';
  initialSchedule?: ContestScheduleDTO | null;
  initialScheduleVersion?: string;
  initialServerNow?: string;
  onScheduleChange?: (schedule: ContestScheduleSnapshotDTO) => void;
}) {
  const [questions, setQuestions] = useState<QuestionDTO[]>(initialQuestions);
  const [scoreboard, setScoreboard] =
    useState<ScoreboardEntryDTO[]>(initialScoreboard);
  const [hasLiveScoreboard, setHasLiveScoreboard] = useState(false);
  const [schedule, setSchedule] = useState<ContestScheduleDTO | null>(
    initialSchedule
  );
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [connectionStatus, setConnectionStatus] =
    useState<ScoreboardConnectionStatus>('connecting');
  const [lastUpdate, setLastUpdate] = useState<string | null>(null);

  const versionRef = useRef<string>(initialVersion);
  const scheduleVersionRef = useRef<string>(initialScheduleVersion);
  const onScheduleChangeRef = useRef<
    ((schedule: ContestScheduleSnapshotDTO) => void) | undefined
  >(onScheduleChange);

  useEffect(() => {
    onScheduleChangeRef.current = onScheduleChange;
  }, [onScheduleChange]);

  useEffect(() => {
    setQuestions(initialQuestions);
  }, [initialQuestions]);

  useEffect(() => {
    setScoreboard(initialScoreboard);
  }, [initialScoreboard]);

  useEffect(() => {
    setSchedule(initialSchedule);
  }, [initialSchedule]);

  useEffect(() => {
    if (initialVersion) {
      versionRef.current = initialVersion;
    }
  }, [initialVersion]);

  useEffect(() => {
    if (initialScheduleVersion) {
      scheduleVersionRef.current = initialScheduleVersion;
    }
  }, [initialScheduleVersion]);

  const seedInitialScoreboardVersion = useCallback((version: string) => {
    if (version && !versionRef.current) {
      versionRef.current = version;
    }
  }, []);

  const applyLocalUnsolve = useCallback((solvedQuestionId: string) => {
    setScoreboard((current) => {
      const updated = current.map((entry) => {
        const remaining = entry.solvedQuestions.filter(
          (item) => item.id !== solvedQuestionId
        );
        if (remaining.length === entry.solvedQuestions.length) {
          return entry;
        }

        let lastSolvedAt: string | null = null;
        let lastSolvedAtMs = -Infinity;
        for (const item of remaining) {
          const ms = Date.parse(item.solvedAt);
          if (Number.isFinite(ms) && ms > lastSolvedAtMs) {
            lastSolvedAtMs = ms;
            lastSolvedAt = item.solvedAt;
          }
        }

        return {
          ...entry,
          solvedCount: remaining.length,
          lastSolvedAt,
          solvedQuestions: remaining,
        };
      });

      return updated
        .slice()
        .sort((a, b) => {
          if (b.solvedCount !== a.solvedCount) {
            return b.solvedCount - a.solvedCount;
          }
          const aTime = a.lastSolvedAt
            ? Date.parse(a.lastSolvedAt)
            : Number.POSITIVE_INFINITY;
          const bTime = b.lastSolvedAt
            ? Date.parse(b.lastSolvedAt)
            : Number.POSITIVE_INFINITY;
          return aTime - bTime;
        });
    });
    setLastUpdate(new Date().toLocaleTimeString('pt-BR'));
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setLastUpdate(new Date().toLocaleTimeString('pt-BR'));
      if (initialServerNow) {
        const parsedServerNow = Date.parse(initialServerNow);
        if (Number.isFinite(parsedServerNow)) {
          setClockOffsetMs(parsedServerNow - Date.now());
        }
      }
    }, 0);
    return () => clearTimeout(t);
  }, [initialServerNow]);

  useEffect(() => {
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attemptCount = 0;
    let disposed = false;

    const calibrateClock = (serverNow?: string) => {
      if (!serverNow) {
        return;
      }
      const parsedServerNow = Date.parse(serverNow);
      if (Number.isFinite(parsedServerNow)) {
        setClockOffsetMs(parsedServerNow - Date.now());
      }
    };

    const clearReconnectTimer = () => {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const closeSource = () => {
      if (es) {
        es.close();
        es = null;
      }
    };

    const scheduleReconnect = (delayMs?: number) => {
      if (disposed || document.hidden || reconnectTimer) {
        return;
      }

      const waitMs = delayMs ?? Math.min(1500 * 2 ** attemptCount, 10_000);
      attemptCount = Math.min(attemptCount + 1, 6);

      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, waitMs);
    };

    const connect = () => {
      if (disposed) {
        return;
      }

      if (document.hidden) {
        setConnectionStatus('paused');
        return;
      }

      clearReconnectTimer();
      closeSource();

      const params = new URLSearchParams({ mode });
      if (mode === 'full' && versionRef.current) {
        params.set('since', versionRef.current);
      }
      if (scheduleVersionRef.current) {
        params.set('scheduleSince', scheduleVersionRef.current);
      }

      const source = new EventSource(
        `/api/contests/${encodeURIComponent(contestId)}/scoreboard/stream?${params.toString()}`
      );
      es = source;

      source.onopen = () => {
        if (disposed || es !== source) {
          return;
        }
        attemptCount = 0;
        setConnectionStatus('live');
      };

      source.addEventListener('sync', (event) => {
        if (disposed || es !== source) {
          return;
        }

        try {
          const payload = JSON.parse((event as MessageEvent<string>).data) as {
            serverNow?: string;
          };
          calibrateClock(payload.serverNow);
          setConnectionStatus('live');
        } catch {
          // Ignora payload malformado sem derrubar o stream
        }
      });

      source.addEventListener('schedule', (event) => {
        if (disposed || es !== source) {
          return;
        }

        try {
          const payload = JSON.parse(
            (event as MessageEvent<string>).data
          ) as ContestScheduleSnapshotDTO;

          scheduleVersionRef.current = payload.scheduleVersion;
          calibrateClock(payload.serverNow);
          setSchedule({
            id: payload.id,
            name: payload.name,
            slug: payload.slug,
            startTime: payload.startTime,
            endTime: payload.endTime,
          });
          setConnectionStatus('live');
          onScheduleChangeRef.current?.(payload);
        } catch {
          // Ignora payload malformado sem derrubar o stream
        }
      });

      source.addEventListener('scoreboard', (event) => {
        if (disposed || es !== source) {
          return;
        }

        try {
          const payload = JSON.parse(
            (event as MessageEvent<string>).data
          ) as ScoreboardSnapshotDTO;

          versionRef.current = payload.version;
          setQuestions(payload.questions);
          setScoreboard(payload.scoreboard);
          setHasLiveScoreboard(true);
          setLastUpdate(
            new Date(payload.updatedAt).toLocaleTimeString('pt-BR')
          );
          setConnectionStatus('live');
        } catch {
          // Ignora payload malformado sem derrubar o stream
        }
      });

      source.addEventListener('reconnect', () => {
        if (disposed || es !== source) {
          return;
        }
        closeSource();
        attemptCount = 0;
        scheduleReconnect(300);
      });

      source.onerror = () => {
        if (disposed || es !== source) {
          return;
        }
        closeSource();
        setConnectionStatus('reconnecting');
        scheduleReconnect();
      };
    };

    const handleVisibilityChange = () => {
      if (disposed) {
        return;
      }

      if (document.hidden) {
        clearReconnectTimer();
        closeSource();
        setConnectionStatus('paused');
      } else {
        attemptCount = 0;
        setConnectionStatus('connecting');
        connect();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    const initTimer = setTimeout(() => {
      if (!disposed) {
        connect();
      }
    }, 0);

    return () => {
      disposed = true;
      clearTimeout(initTimer);
      clearReconnectTimer();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      closeSource();
    };
  }, [contestId, mode]);

  return {
    questions,
    scoreboard,
    hasLiveScoreboard,
    schedule,
    clockOffsetMs,
    connectionStatus,
    lastUpdate,
    seedInitialScoreboardVersion,
    applyLocalUnsolve,
  };
}
