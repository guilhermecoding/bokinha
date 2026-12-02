import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import log from '@/lib/log';
import prisma from '@/lib/prisma';
import type {
  ScoreboardEventPayload,
  ScoreboardEventReason,
} from '@/services/scoreboard/scoreboard.type';

const APP_NAME = 'scoreboard-events';
const CHANNEL = 'scoreboard_updates';
const DEDUPE_WINDOW_MS = 30_000;
const RECONNECT_DELAY_MS = 10_000;

type ScoreboardListener = (event: ScoreboardEventPayload) => void;

class ScoreboardEventBus {
  private readonly subscribers = new Map<string, Set<ScoreboardListener>>();
  private readonly recentEventIds = new Map<string, number>();
  private client: Client | null = null;
  private connectingPromise: Promise<void> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private listenHealthy = false;

  private totalSubscribers(): number {
    let count = 0;
    for (const listeners of this.subscribers.values()) {
      count += listeners.size;
    }
    return count;
  }

  private pruneRecentEventIds(now: number): void {
    for (const [id, timestamp] of this.recentEventIds.entries()) {
      if (now - timestamp > DEDUPE_WINDOW_MS) {
        this.recentEventIds.delete(id);
      }
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer || this.totalSubscribers() === 0) {
      return;
    }

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.totalSubscribers() > 0) {
        void this.ensureListening();
      }
    }, RECONNECT_DELAY_MS);
  }

  dispatch(event: ScoreboardEventPayload): void {
    const now = Date.now();
    this.pruneRecentEventIds(now);

    if (this.recentEventIds.has(event.eventId)) {
      return;
    }

    this.recentEventIds.set(event.eventId, now);

    const listeners = this.subscribers.get(event.contestId);
    if (!listeners || listeners.size === 0) {
      return;
    }

    for (const listener of listeners) {
      try {
        listener(event);
      } catch (err) {
        log(APP_NAME, 'WARNING', 'Erro ao executar listener de placar', {
          contestId: event.contestId,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  isListenHealthy(): boolean {
    return this.listenHealthy;
  }

  async ensureListening(): Promise<void> {
    if (this.client && this.listenHealthy) {
      return;
    }

    if (this.connectingPromise) {
      return this.connectingPromise;
    }

    const connectionString =
      process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL;

    if (!connectionString) {
      this.listenHealthy = false;
      return;
    }

    this.connectingPromise = (async () => {
      const nextClient = new Client({ connectionString });

      nextClient.on('error', (err) => {
        log(APP_NAME, 'WARNING', 'Erro na conexão PostgreSQL LISTEN', {
          error: err instanceof Error ? err.message : String(err),
        });
        if (this.client === nextClient) {
          this.client = null;
          this.listenHealthy = false;
        }
        void nextClient.end().catch(() => {});
        this.scheduleReconnect();
      });

      nextClient.on('end', () => {
        if (this.client === nextClient) {
          this.client = null;
          this.listenHealthy = false;
          this.scheduleReconnect();
        }
      });

      nextClient.on('notification', (message) => {
        if (message.channel !== CHANNEL || !message.payload) {
          return;
        }

        try {
          const parsed = JSON.parse(
            message.payload
          ) as ScoreboardEventPayload;
          if (parsed?.contestId && parsed?.eventId) {
            this.dispatch(parsed);
          }
        } catch (err) {
          log(APP_NAME, 'WARNING', 'Payload inválido em pg_notify', {
            error: err instanceof Error ? err.message : String(err),
          });
        }
      });

      try {
        await nextClient.connect();
        await nextClient.query(`LISTEN ${CHANNEL}`);

        if (this.totalSubscribers() === 0) {
          await nextClient.end().catch(() => {});
          return;
        }

        this.client = nextClient;
        this.listenHealthy = true;
      } catch (err) {
        this.listenHealthy = false;
        if (this.client === nextClient) {
          this.client = null;
        }
        await nextClient.end().catch(() => {});

        log(
          APP_NAME,
          'WARNING',
          'PostgreSQL LISTEN indisponível; ativando fallback de reconciliação',
          {
            error: err instanceof Error ? err.message : String(err),
          }
        );

        this.scheduleReconnect();
      }
    })();

    try {
      await this.connectingPromise;
    } finally {
      this.connectingPromise = null;
    }
  }

  subscribe(contestId: string, listener: ScoreboardListener): () => void {
    let listeners = this.subscribers.get(contestId);
    if (!listeners) {
      listeners = new Set<ScoreboardListener>();
      this.subscribers.set(contestId, listeners);
    }

    listeners.add(listener);
    void this.ensureListening();

    let unsubscribed = false;
    return () => {
      if (unsubscribed) {
        return;
      }
      unsubscribed = true;

      const currentListeners = this.subscribers.get(contestId);
      if (currentListeners) {
        currentListeners.delete(listener);
        if (currentListeners.size === 0) {
          this.subscribers.delete(contestId);
        }
      }

      this.disconnectIfIdle();
    };
  }

  disconnectIfIdle(): void {
    if (this.totalSubscribers() > 0) {
      return;
    }

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    this.listenHealthy = false;
    const activeClient = this.client;
    this.client = null;

    if (activeClient) {
      void activeClient.end().catch(() => {});
    }
  }
}

const globalForScoreboardBus = globalThis as unknown as {
  scoreboardEventBus?: ScoreboardEventBus;
};

const bus =
  globalForScoreboardBus.scoreboardEventBus ?? new ScoreboardEventBus();

if (process.env.NODE_ENV !== 'production') {
  globalForScoreboardBus.scoreboardEventBus = bus;
}

export async function publishScoreboardEvent({
  contestId,
  reason,
}: {
  contestId: string;
  reason: ScoreboardEventReason;
}): Promise<void> {
  const event: ScoreboardEventPayload = {
    eventId: randomUUID(),
    contestId,
    reason,
    timestamp: new Date().toISOString(),
  };

  bus.dispatch(event);

  try {
    const serialized = JSON.stringify(event);
    await prisma.$executeRaw`SELECT pg_notify(${CHANNEL}, ${serialized})`;
  } catch (err) {
    log(APP_NAME, 'WARNING', 'Falha ao publicar evento via pg_notify', {
      contestId,
      reason,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export function subscribeScoreboardEvents(
  contestId: string,
  listener: ScoreboardListener
): () => void {
  return bus.subscribe(contestId, listener);
}

export function isPgListenHealthy(): boolean {
  return bus.isListenHealthy();
}
