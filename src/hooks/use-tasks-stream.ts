'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ScoreboardConnectionStatus } from '@/hooks/use-scoreboard-stream';
import type {
  ContestScheduleDTO,
  ContestScheduleSnapshotDTO,
} from '@/services/contest/contest.type';
import type {
  BalloonTaskDTO,
  BalloonTasksSnapshotDTO,
} from '@/services/task/task.type';

export function useTasksStream({
  contestId,
  initialTasks,
  initialVersion,
  initialScheduleVersion = '',
  onScheduleChange,
}: {
  contestId: string;
  initialTasks: BalloonTaskDTO[];
  initialVersion: string;
  initialScheduleVersion?: string;
  onScheduleChange?: (schedule: ContestScheduleSnapshotDTO) => void;
}) {
  const [tasks, setTasks] = useState<BalloonTaskDTO[]>(initialTasks);
  const [schedule, setSchedule] = useState<ContestScheduleDTO | null>(null);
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
    setTasks(initialTasks);
  }, [initialTasks]);

  useEffect(() => {
    versionRef.current = initialVersion;
  }, [initialVersion]);

  useEffect(() => {
    if (initialScheduleVersion) {
      scheduleVersionRef.current = initialScheduleVersion;
    }
  }, [initialScheduleVersion]);

  useEffect(() => {
    const t = setTimeout(() => {
      setLastUpdate(new Date().toLocaleTimeString('pt-BR'));
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const applyLocalTaskUpdate = useCallback((updatedTask: BalloonTaskDTO) => {
    setTasks((current) =>
      current.map((item) => (item.id === updatedTask.id ? updatedTask : item))
    );
    setLastUpdate(new Date().toLocaleTimeString('pt-BR'));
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

      const params = new URLSearchParams({
        since: versionRef.current,
      });
      if (scheduleVersionRef.current) {
        params.set('scheduleSince', scheduleVersionRef.current);
      }

      const source = new EventSource(
        `/api/contests/${encodeURIComponent(contestId)}/tasks/stream?${params.toString()}`
      );
      es = source;

      source.onopen = () => {
        if (disposed || es !== source) {
          return;
        }
        attemptCount = 0;
        setConnectionStatus('live');
      };

      source.addEventListener('schedule', (event) => {
        if (disposed || es !== source) {
          return;
        }

        try {
          const payload = JSON.parse(
            (event as MessageEvent<string>).data
          ) as ContestScheduleSnapshotDTO;

          scheduleVersionRef.current = payload.scheduleVersion;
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

      source.addEventListener('tasks', (event) => {
        if (disposed || es !== source) {
          return;
        }

        try {
          const payload = JSON.parse(
            (event as MessageEvent<string>).data
          ) as BalloonTasksSnapshotDTO;

          versionRef.current = payload.version;
          setTasks(payload.tasks);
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
    tasks,
    schedule,
    connectionStatus,
    lastUpdate,
    applyLocalTaskUpdate,
  };
}
