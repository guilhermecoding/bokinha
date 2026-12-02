import { connection, NextRequest, NextResponse } from 'next/server';
import { Role } from '../../../../../../../generated/prisma/enums';
import { getAuthSession } from '@/lib/auth';
import log from '@/lib/log';
import prisma from '@/lib/prisma';
import {
  isPgListenHealthy,
  subscribeScoreboardEvents,
} from '@/lib/scoreboard-events';
import {
  getContestScheduleLightweightFingerprint,
  getFreshContestSchedule,
} from '@/services/contest/contest.service';
import {
  getFreshTasksSnapshot,
  getTasksLightweightFingerprint,
} from '@/services/task/task.service';

export const maxDuration = 60;

const APP_NAME = 'tasks-sse';
const HEARTBEAT_INTERVAL_MS = 15_000;
const FALLBACK_CHECK_INTERVAL_MS = 4_000;
const DEBOUNCE_MS = 150;

function resolveStreamTtlMs(): number {
  const configured = Number(process.env.SSE_MAX_DURATION_MS);
  if (Number.isFinite(configured) && configured >= 10_000 && configured <= 55_000) {
    return configured;
  }
  return 50_000;
}

function parseCompositeEventId(lastEventId: string | null): {
  tasksSince: string | null;
  scheduleSince: string | null;
} {
  if (!lastEventId) {
    return { tasksSince: null, scheduleSince: null };
  }

  if (
    lastEventId.includes('|') ||
    lastEventId.startsWith('tk:') ||
    lastEventId.startsWith('sc:')
  ) {
    let tasksSince: string | null = null;
    let scheduleSince: string | null = null;

    for (const part of lastEventId.split('|')) {
      if (part.startsWith('tk:')) {
        const value = part.slice(3).trim();
        tasksSince = value || null;
      } else if (part.startsWith('sc:')) {
        const value = part.slice(3).trim();
        scheduleSince = value || null;
      }
    }

    return { tasksSince, scheduleSince };
  }

  return { tasksSince: lastEventId, scheduleSince: null };
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  await connection();

  const { id: contestId } = await params;
  if (!contestId) {
    return NextResponse.json(
      { error: 'ID da competição obrigatório' },
      { status: 400 }
    );
  }

  const session = await getAuthSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
  }

  if (session.user.role !== Role.ADMIN) {
    return NextResponse.json(
      { error: 'Acesso restrito a administradores' },
      { status: 403 }
    );
  }

  const contest = await prisma.contest.findUnique({
    where: { id: contestId },
    select: { id: true },
  });

  if (!contest) {
    return NextResponse.json(
      { error: 'Competição não encontrada' },
      { status: 404 }
    );
  }

  const parsedLastEventId = parseCompositeEventId(
    request.headers.get('last-event-id')
  );
  const since =
    parsedLastEventId.tasksSince ||
    request.nextUrl.searchParams.get('since') ||
    null;
  const scheduleSince =
    parsedLastEventId.scheduleSince ||
    request.nextUrl.searchParams.get('scheduleSince') ||
    null;

  const encoder = new TextEncoder();
  const streamTtlMs = resolveStreamTtlMs();

  let cleanupRef: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      let lastSentTasksVersion: string | null = since;
      let lastSentScheduleVersion: string | null = scheduleSince;
      let lastTasksFingerprint: string | null = null;
      let lastScheduleFingerprint: string | null = null;
      let isPushingTasks = false;
      let pendingTasksPush = false;
      let isPushingSchedule = false;
      let pendingSchedulePush = false;
      let debounceTasksTimer: ReturnType<typeof setTimeout> | null = null;
      let debounceScheduleTimer: ReturnType<typeof setTimeout> | null = null;
      let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
      let fallbackTimer: ReturnType<typeof setInterval> | null = null;
      let ttlTimer: ReturnType<typeof setTimeout> | null = null;
      let unsubscribe: (() => void) | null = null;

      const formatEventId = () =>
        `tk:${lastSentTasksVersion ?? ''}|sc:${lastSentScheduleVersion ?? ''}`;

      const cleanup = () => {
        if (closed) {
          return;
        }
        closed = true;

        if (debounceTasksTimer) {
          clearTimeout(debounceTasksTimer);
          debounceTasksTimer = null;
        }
        if (debounceScheduleTimer) {
          clearTimeout(debounceScheduleTimer);
          debounceScheduleTimer = null;
        }
        if (heartbeatTimer) {
          clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
        if (fallbackTimer) {
          clearInterval(fallbackTimer);
          fallbackTimer = null;
        }
        if (ttlTimer) {
          clearTimeout(ttlTimer);
          ttlTimer = null;
        }

        unsubscribe?.();
        unsubscribe = null;
        request.signal.removeEventListener('abort', cleanup);

        try {
          controller.close();
        } catch {
          // Stream já encerrado
        }
      };

      cleanupRef = cleanup;

      const sendRaw = (chunk: string) => {
        if (closed) {
          return;
        }

        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };

      const pushFreshSchedule = async () => {
        if (closed) {
          return;
        }

        if (isPushingSchedule) {
          pendingSchedulePush = true;
          return;
        }

        isPushingSchedule = true;
        try {
          do {
            pendingSchedulePush = false;
            const schedule = await getFreshContestSchedule(contestId);
            if (closed || !schedule) {
              return;
            }

            if (schedule.scheduleVersion !== lastSentScheduleVersion) {
              lastSentScheduleVersion = schedule.scheduleVersion;
              sendRaw(
                `id: ${formatEventId()}\nevent: schedule\ndata: ${JSON.stringify(schedule)}\n\n`
              );
            }
          } while (pendingSchedulePush && !closed);
        } catch (err) {
          log(APP_NAME, 'WARNING', 'Erro ao gerar snapshot SSE de horário', {
            contestId,
            error: err instanceof Error ? err.message : String(err),
          });
        } finally {
          isPushingSchedule = false;
        }
      };

      const pushFreshTasks = async () => {
        if (closed) {
          return;
        }

        if (isPushingTasks) {
          pendingTasksPush = true;
          return;
        }

        isPushingTasks = true;
        try {
          do {
            pendingTasksPush = false;
            const snapshot = await getFreshTasksSnapshot(contestId);

            if (!closed && snapshot.version !== lastSentTasksVersion) {
              lastSentTasksVersion = snapshot.version;
              sendRaw(
                `id: ${formatEventId()}\nevent: tasks\ndata: ${JSON.stringify(snapshot)}\n\n`
              );
            }
          } while (pendingTasksPush && !closed);
        } catch (err) {
          log(APP_NAME, 'WARNING', 'Erro ao gerar snapshot SSE de tarefas', {
            contestId,
            error: err instanceof Error ? err.message : String(err),
          });
        } finally {
          isPushingTasks = false;
        }
      };

      const scheduleTasksPush = () => {
        if (closed || debounceTasksTimer) {
          return;
        }

        debounceTasksTimer = setTimeout(() => {
          debounceTasksTimer = null;
          void pushFreshTasks();
        }, DEBOUNCE_MS);
      };

      const scheduleSchedulePush = () => {
        if (closed || debounceScheduleTimer) {
          return;
        }

        debounceScheduleTimer = setTimeout(() => {
          debounceScheduleTimer = null;
          void pushFreshSchedule();
        }, DEBOUNCE_MS);
      };

      sendRaw('retry: 1500\n\n');

      unsubscribe = subscribeScoreboardEvents(contestId, (event) => {
        if (event.reason === 'contest_updated') {
          scheduleSchedulePush();
          return;
        }
        scheduleTasksPush();
      });

      request.signal.addEventListener('abort', cleanup, { once: true });

      heartbeatTimer = setInterval(() => {
        sendRaw(': ping\n\n');
      }, HEARTBEAT_INTERVAL_MS);

      ttlTimer = setTimeout(() => {
        sendRaw('event: reconnect\ndata: {"reason":"ttl"}\n\n');
        cleanup();
      }, streamTtlMs);

      fallbackTimer = setInterval(() => {
        if (closed || isPgListenHealthy()) {
          return;
        }

        void (async () => {
          try {
            const [nextScheduleFp, nextTasksFp] = await Promise.all([
              getContestScheduleLightweightFingerprint(contestId),
              getTasksLightweightFingerprint(contestId),
            ]);

            if (closed) {
              return;
            }

            if (
              lastScheduleFingerprint !== null &&
              nextScheduleFp !== lastScheduleFingerprint
            ) {
              scheduleSchedulePush();
            }
            lastScheduleFingerprint = nextScheduleFp;

            if (
              lastTasksFingerprint !== null &&
              nextTasksFp !== lastTasksFingerprint
            ) {
              scheduleTasksPush();
            }
            lastTasksFingerprint = nextTasksFp;
          } catch (err) {
            log(APP_NAME, 'WARNING', 'Erro no fallback de fingerprint SSE', {
              contestId,
              error: err instanceof Error ? err.message : String(err),
            });
          }
        })();
      }, FALLBACK_CHECK_INTERVAL_MS);

      void (async () => {
        await pushFreshSchedule();
        if (!closed) {
          await pushFreshTasks();
        }
        if (!closed && lastSentTasksVersion === since) {
          sendRaw(': connected\n\n');
        }
        if (!closed && !isPgListenHealthy()) {
          try {
            const [schedFp, tasksFp] = await Promise.all([
              getContestScheduleLightweightFingerprint(contestId),
              getTasksLightweightFingerprint(contestId),
            ]);
            lastScheduleFingerprint = schedFp;
            lastTasksFingerprint = tasksFp;
          } catch {
            // Será reavaliado no próximo ciclo de fallback
          }
        }
      })();
    },
    cancel() {
      cleanupRef?.();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-store, no-transform, must-revalidate',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
