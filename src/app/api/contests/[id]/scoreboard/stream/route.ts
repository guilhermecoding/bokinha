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
  getFreshScoreboardSnapshot,
  getScoreboardLightweightFingerprint,
} from '@/services/scoreboard/scoreboard.service';
import { getUserContestMembership } from '@/services/user/user.service';

export const maxDuration = 60;

const APP_NAME = 'scoreboard-sse';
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
  scoreboardSince: string | null;
  scheduleSince: string | null;
} {
  if (!lastEventId) {
    return { scoreboardSince: null, scheduleSince: null };
  }

  if (lastEventId.includes('|') || lastEventId.startsWith('sb:') || lastEventId.startsWith('sc:')) {
    let scoreboardSince: string | null = null;
    let scheduleSince: string | null = null;

    for (const part of lastEventId.split('|')) {
      if (part.startsWith('sb:')) {
        const value = part.slice(3).trim();
        scoreboardSince = value || null;
      } else if (part.startsWith('sc:')) {
        const value = part.slice(3).trim();
        scheduleSince = value || null;
      }
    }

    return { scoreboardSince, scheduleSince };
  }

  return { scoreboardSince: lastEventId, scheduleSince: null };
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

  if (session.user.role === Role.ADMIN) {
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
  } else if (session.user.role === Role.STUDENT) {
    const membership = await getUserContestMembership(session.user.id);
    if (!membership || membership.contestId !== contestId) {
      return NextResponse.json(
        { error: 'Usuário não participa desta competição' },
        { status: 403 }
      );
    }
  } else {
    return NextResponse.json({ error: 'Acesso negado' }, { status: 403 });
  }

  const mode =
    request.nextUrl.searchParams.get('mode') === 'schedule'
      ? 'schedule'
      : 'full';
  const parsedLastEventId = parseCompositeEventId(
    request.headers.get('last-event-id')
  );
  const since =
    parsedLastEventId.scoreboardSince ||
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
      let lastSentScoreboardVersion: string | null = since;
      let lastSentScheduleVersion: string | null = scheduleSince;
      let lastScoreboardFingerprint: string | null = null;
      let lastScheduleFingerprint: string | null = null;
      let isPushingScoreboard = false;
      let pendingScoreboardPush = false;
      let isPushingSchedule = false;
      let pendingSchedulePush = false;
      let debounceScoreboardTimer: ReturnType<typeof setTimeout> | null = null;
      let debounceScheduleTimer: ReturnType<typeof setTimeout> | null = null;
      let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
      let fallbackTimer: ReturnType<typeof setInterval> | null = null;
      let ttlTimer: ReturnType<typeof setTimeout> | null = null;
      let unsubscribe: (() => void) | null = null;

      const formatEventId = () =>
        `sb:${lastSentScoreboardVersion ?? ''}|sc:${lastSentScheduleVersion ?? ''}`;

      const cleanup = () => {
        if (closed) {
          return;
        }
        closed = true;

        if (debounceScoreboardTimer) {
          clearTimeout(debounceScoreboardTimer);
          debounceScoreboardTimer = null;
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

      const pushFreshSchedule = async (forceSyncOnMatch = false) => {
        if (closed) {
          return;
        }

        if (isPushingSchedule) {
          pendingSchedulePush = true;
          return;
        }

        isPushingSchedule = true;
        try {
          let sentScheduleOnFirstPass = false;
          do {
            pendingSchedulePush = false;
            const schedule = await getFreshContestSchedule(contestId);
            if (closed) {
              return;
            }

            if (!schedule) {
              sendRaw(
                `event: sync\ndata: ${JSON.stringify({ serverNow: new Date().toISOString() })}\n\n`
              );
              return;
            }

            if (schedule.scheduleVersion !== lastSentScheduleVersion) {
              lastSentScheduleVersion = schedule.scheduleVersion;
              sentScheduleOnFirstPass = true;
              sendRaw(
                `id: ${formatEventId()}\nevent: schedule\ndata: ${JSON.stringify(schedule)}\n\n`
              );
            } else if (forceSyncOnMatch && !sentScheduleOnFirstPass) {
              sendRaw(
                `event: sync\ndata: ${JSON.stringify({ serverNow: schedule.serverNow })}\n\n`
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

      const pushFreshScoreboard = async () => {
        if (closed || mode !== 'full') {
          return;
        }

        if (isPushingScoreboard) {
          pendingScoreboardPush = true;
          return;
        }

        isPushingScoreboard = true;
        try {
          do {
            pendingScoreboardPush = false;
            const snapshot = await getFreshScoreboardSnapshot(contestId);

            if (!closed && snapshot.version !== lastSentScoreboardVersion) {
              lastSentScoreboardVersion = snapshot.version;
              sendRaw(
                `id: ${formatEventId()}\nevent: scoreboard\ndata: ${JSON.stringify(snapshot)}\n\n`
              );
            }
          } while (pendingScoreboardPush && !closed);
        } catch (err) {
          log(APP_NAME, 'WARNING', 'Erro ao gerar snapshot SSE do placar', {
            contestId,
            error: err instanceof Error ? err.message : String(err),
          });
        } finally {
          isPushingScoreboard = false;
        }
      };

      const scheduleScoreboardPush = () => {
        if (closed || mode !== 'full' || debounceScoreboardTimer) {
          return;
        }

        debounceScoreboardTimer = setTimeout(() => {
          debounceScoreboardTimer = null;
          void pushFreshScoreboard();
        }, DEBOUNCE_MS);
      };

      const scheduleSchedulePush = () => {
        if (closed || debounceScheduleTimer) {
          return;
        }

        debounceScheduleTimer = setTimeout(() => {
          debounceScheduleTimer = null;
          void pushFreshSchedule(false);
        }, DEBOUNCE_MS);
      };

      sendRaw('retry: 1500\n\n');

      unsubscribe = subscribeScoreboardEvents(contestId, (event) => {
        if (event.reason === 'contest_updated') {
          scheduleSchedulePush();
          return;
        }
        if (mode === 'full') {
          scheduleScoreboardPush();
        }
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
            const [nextScheduleFp, nextScoreboardFp] = await Promise.all([
              getContestScheduleLightweightFingerprint(contestId),
              mode === 'full'
                ? getScoreboardLightweightFingerprint(contestId)
                : Promise.resolve(null),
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
              mode === 'full' &&
              lastScoreboardFingerprint !== null &&
              nextScoreboardFp !== lastScoreboardFingerprint
            ) {
              scheduleScoreboardPush();
            }
            if (mode === 'full') {
              lastScoreboardFingerprint = nextScoreboardFp;
            }
          } catch (err) {
            log(APP_NAME, 'WARNING', 'Erro no fallback de fingerprint SSE', {
              contestId,
              error: err instanceof Error ? err.message : String(err),
            });
          }
        })();
      }, FALLBACK_CHECK_INTERVAL_MS);

      void (async () => {
        await pushFreshSchedule(true);
        if (!closed && mode === 'full') {
          await pushFreshScoreboard();
        }
        if (!closed && lastSentScoreboardVersion === since) {
          sendRaw(': connected\n\n');
        }
        if (!closed && !isPgListenHealthy()) {
          try {
            const [schedFp, sbFp] = await Promise.all([
              getContestScheduleLightweightFingerprint(contestId),
              mode === 'full'
                ? getScoreboardLightweightFingerprint(contestId)
                : Promise.resolve(null),
            ]);
            lastScheduleFingerprint = schedFp;
            if (mode === 'full') {
              lastScoreboardFingerprint = sbFp;
            }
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
