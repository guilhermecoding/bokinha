'use client';

import { useEffect, useRef, useState } from 'react';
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
}: {
  contestId: string;
  initialQuestions: QuestionDTO[];
  initialScoreboard: ScoreboardEntryDTO[];
  initialVersion: string;
}) {
  const [questions, setQuestions] = useState<QuestionDTO[]>(initialQuestions);
  const [scoreboard, setScoreboard] =
    useState<ScoreboardEntryDTO[]>(initialScoreboard);
  const [connectionStatus, setConnectionStatus] =
    useState<ScoreboardConnectionStatus>('connecting');
  const [lastUpdate, setLastUpdate] = useState<string | null>(null);

  const versionRef = useRef<string>(initialVersion);

  useEffect(() => {
    setQuestions(initialQuestions);
  }, [initialQuestions]);

  useEffect(() => {
    setScoreboard(initialScoreboard);
  }, [initialScoreboard]);

  useEffect(() => {
    versionRef.current = initialVersion;
  }, [initialVersion]);

  useEffect(() => {
    const t = setTimeout(() => {
      setLastUpdate(new Date().toLocaleTimeString('pt-BR'));
    }, 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attemptCount = 0;
    let disposed = false;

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

      const waitMs =
        delayMs ?? Math.min(1500 * 2 ** attemptCount, 10_000);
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

      const params = new URLSearchParams({
        since: versionRef.current,
      });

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
  }, [contestId]);

  return {
    questions,
    scoreboard,
    connectionStatus,
    lastUpdate,
  };
}
