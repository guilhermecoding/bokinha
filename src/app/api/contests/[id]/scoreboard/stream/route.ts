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

  const since =
    request.headers.get('last-event-id') ||
    request.nextUrl.searchParams.get('since') ||
    null;

  const encoder = new TextEncoder();
  const streamTtlMs = resolveStreamTtlMs();

  let cleanupRef: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      let lastSentVersion: string | null = since;
      let lastFingerprint: string | null = null;
      let isPushing = false;
      let pendingPush = false;
      let debounceTimer: ReturnType<typeof setTimeout> | null = null;
      let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
      let fallbackTimer: ReturnType<typeof setInterval> | null = null;
      let ttlTimer: ReturnType<typeof setTimeout> | null = null;
      let unsubscribe: (() => void) | null = null;

      const cleanup = () => {
        if (closed) {
          return;
        }
        closed = true;

        if (debounceTimer) {
          clearTimeout(debounceTimer);
          debounceTimer = null;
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

      const pushFreshSnapshot = async () => {
        if (closed) {
          return;
        }

        if (isPushing) {
          pendingPush = true;
          return;
        }

        isPushing = true;
        try {
          do {
            pendingPush = false;
            const snapshot = await getFreshScoreboardSnapshot(contestId);

            if (!closed && snapshot.version !== lastSentVersion) {
              lastSentVersion = snapshot.version;
              sendRaw(
                `id: ${snapshot.version}\nevent: scoreboard\ndata: ${JSON.stringify(snapshot)}\n\n`
              );
            }
          } while (pendingPush && !closed);
        } catch (err) {
          log(APP_NAME, 'WARNING', 'Erro ao gerar snapshot SSE do placar', {
            contestId,
            error: err instanceof Error ? err.message : String(err),
          });
        } finally {
          isPushing = false;
        }
      };

      const schedulePush = () => {
        if (closed || debounceTimer) {
          return;
        }

        debounceTimer = setTimeout(() => {
          debounceTimer = null;
          void pushFreshSnapshot();
        }, DEBOUNCE_MS);
      };

      sendRaw('retry: 1500\n\n');

      unsubscribe = subscribeScoreboardEvents(contestId, () => {
        schedulePush();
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
            const fingerprint =
              await getScoreboardLightweightFingerprint(contestId);
            if (closed) {
              return;
            }
            if (lastFingerprint !== null && fingerprint !== lastFingerprint) {
              schedulePush();
            }
            lastFingerprint = fingerprint;
          } catch (err) {
            log(APP_NAME, 'WARNING', 'Erro no fallback de fingerprint SSE', {
              contestId,
              error: err instanceof Error ? err.message : String(err),
            });
          }
        })();
      }, FALLBACK_CHECK_INTERVAL_MS);

      void (async () => {
        await pushFreshSnapshot();
        if (!closed && lastSentVersion === since) {
          sendRaw(': connected\n\n');
        }
        if (!closed && !isPgListenHealthy()) {
          try {
            lastFingerprint =
              await getScoreboardLightweightFingerprint(contestId);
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
