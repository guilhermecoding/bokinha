import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import log from '@/lib/log';
import prisma from '@/lib/prisma';
import {
  getContestScheduleLightweightFingerprint,
  getFreshContestSchedule,
} from '@/services/contest/contest.service';
import type { ContestScheduleSnapshotDTO } from '@/services/contest/contest.type';
import {
  getFreshScoreboardSnapshot,
  getScoreboardLightweightFingerprint,
} from '@/services/scoreboard/scoreboard.service';
import type {
  ScoreboardEventPayload,
  ScoreboardEventReason,
  ScoreboardSnapshotDTO,
} from '@/services/scoreboard/scoreboard.type';
import {
  getFreshTasksSnapshot,
  getTasksLightweightFingerprint,
} from '@/services/task/task.service';
import type { BalloonTasksSnapshotDTO } from '@/services/task/task.type';

const APP_NAME = 'scoreboard-events';
const CHANNEL = 'scoreboard_updates';
const DEDUPE_WINDOW_MS = 30_000;
const RECONNECT_DELAY_MS = 10_000;
const FALLBACK_CHECK_INTERVAL_MS = 4_000;
const COALESCE_TTL_MS = 350;

type ScoreboardListener = (event: ScoreboardEventPayload) => void;

export type SubscribeOptions = {
  wantsScoreboard?: boolean;
  wantsTasks?: boolean;
};

type SubscriberEntry = {
  listener: ScoreboardListener;
  wantsScoreboard: boolean;
  wantsTasks: boolean;
};

type ContestPollState = {
  timer: ReturnType<typeof setInterval>;
  polling: boolean;
  lastScheduleFp: string | null;
  lastScoreboardFp: string | null;
  lastTasksFp: string | null;
};

type CoalescedEntry<T> = {
  promise: Promise<T> | null;
  value: T | null;
  hasValue: boolean;
  expiresAt: number;
};

export function isPgListenEnabled(): boolean {
  if (process.env.ENABLE_PG_LISTEN === 'false') {
    return false;
  }
  if (process.env.ENABLE_PG_LISTEN === 'true') {
    return true;
  }
  return !process.env.VERCEL;
}

class ScoreboardEventBus {
  private readonly subscribers = new Map<string, Set<SubscriberEntry>>();
  private readonly contestPollers = new Map<string, ContestPollState>();
  private readonly recentEventIds = new Map<string, number>();
  private readonly scheduleCache = new Map<
    string,
    CoalescedEntry<ContestScheduleSnapshotDTO | null>
  >();
  private readonly scoreboardCache = new Map<
    string,
    CoalescedEntry<ScoreboardSnapshotDTO>
  >();
  private readonly tasksCache = new Map<
    string,
    CoalescedEntry<BalloonTasksSnapshotDTO>
  >();
  private client: Client | null = null;
  private connectingPromise: Promise<void> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private listenHealthy = false;

  private totalSubscribers(): number {
    let count = 0;
    for (const entries of this.subscribers.values()) {
      count += entries.size;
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
    if (
      !isPgListenEnabled() ||
      this.reconnectTimer ||
      this.totalSubscribers() === 0
    ) {
      return;
    }

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.totalSubscribers() > 0) {
        void this.ensureListening();
      }
    }, RECONNECT_DELAY_MS);
  }

  private ensureContestPoller(contestId: string): void {
    if (this.contestPollers.has(contestId)) {
      return;
    }

    const state: ContestPollState = {
      timer: setInterval(() => {
        void this.pollContest(contestId, state);
      }, FALLBACK_CHECK_INTERVAL_MS),
      polling: false,
      lastScheduleFp: null,
      lastScoreboardFp: null,
      lastTasksFp: null,
    };

    this.contestPollers.set(contestId, state);
  }

  private stopContestPoller(contestId: string): void {
    const state = this.contestPollers.get(contestId);
    if (!state) {
      return;
    }
    clearInterval(state.timer);
    this.contestPollers.delete(contestId);
  }

  private async pollContest(
    contestId: string,
    state: ContestPollState
  ): Promise<void> {
    if (this.listenHealthy || state.polling) {
      return;
    }

    const entries = this.subscribers.get(contestId);
    if (!entries || entries.size === 0) {
      this.stopContestPoller(contestId);
      return;
    }

    let wantsScoreboard = false;
    let wantsTasks = false;
    for (const entry of entries) {
      if (entry.wantsScoreboard) wantsScoreboard = true;
      if (entry.wantsTasks) wantsTasks = true;
    }

    state.polling = true;
    try {
      const nextScheduleFp =
        await getContestScheduleLightweightFingerprint(contestId);

      if (
        state.lastScheduleFp !== null &&
        nextScheduleFp !== state.lastScheduleFp
      ) {
        this.invalidateCache(contestId, 'contest_updated');
        this.dispatch({
          eventId: randomUUID(),
          contestId,
          reason: 'contest_updated',
          timestamp: new Date().toISOString(),
        });
      }
      state.lastScheduleFp = nextScheduleFp;

      if (wantsScoreboard) {
        const nextScoreboardFp =
          await getScoreboardLightweightFingerprint(contestId);

        if (
          state.lastScoreboardFp !== null &&
          nextScoreboardFp !== state.lastScoreboardFp
        ) {
          this.invalidateCache(contestId, 'students_changed');
          this.dispatch({
            eventId: randomUUID(),
            contestId,
            reason: 'students_changed',
            timestamp: new Date().toISOString(),
          });
        }
        state.lastScoreboardFp = nextScoreboardFp;
      }

      if (wantsTasks) {
        const nextTasksFp = await getTasksLightweightFingerprint(contestId);

        if (state.lastTasksFp !== null && nextTasksFp !== state.lastTasksFp) {
          this.invalidateCache(contestId, 'tasks_changed');
          this.dispatch({
            eventId: randomUUID(),
            contestId,
            reason: 'tasks_changed',
            timestamp: new Date().toISOString(),
          });
        }
        state.lastTasksFp = nextTasksFp;
      }
    } catch (err) {
      log(APP_NAME, 'WARNING', 'Erro no fallback de fingerprint SSE', {
        contestId,
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      state.polling = false;
    }
  }

  private async runCoalesced<T>(
    cache: Map<string, CoalescedEntry<T>>,
    key: string,
    fetcher: () => Promise<T>
  ): Promise<T> {
    const now = Date.now();
    const existing = cache.get(key);

    if (existing?.hasValue && existing.expiresAt > now) {
      return existing.value as T;
    }

    if (existing?.promise) {
      return existing.promise;
    }

    const entry: CoalescedEntry<T> = {
      promise: null,
      value: null,
      hasValue: false,
      expiresAt: 0,
    };

    const promise = fetcher()
      .then((value) => {
        if (cache.get(key) === entry) {
          entry.value = value;
          entry.hasValue = true;
          entry.expiresAt = Date.now() + COALESCE_TTL_MS;
          entry.promise = null;
        }
        return value;
      })
      .catch((err) => {
        if (cache.get(key) === entry) {
          cache.delete(key);
        }
        throw err;
      });

    entry.promise = promise;
    cache.set(key, entry);
    return promise;
  }

  invalidateCache(contestId: string, reason: ScoreboardEventReason): void {
    if (reason === 'contest_updated') {
      this.scheduleCache.delete(contestId);
      return;
    }

    this.scoreboardCache.delete(contestId);
    this.tasksCache.delete(contestId);
  }

  getCoalescedContestSchedule(
    contestId: string
  ): Promise<ContestScheduleSnapshotDTO | null> {
    return this.runCoalesced(this.scheduleCache, contestId, () =>
      getFreshContestSchedule(contestId)
    );
  }

  getCoalescedScoreboardSnapshot(
    contestId: string
  ): Promise<ScoreboardSnapshotDTO> {
    return this.runCoalesced(this.scoreboardCache, contestId, () =>
      getFreshScoreboardSnapshot(contestId)
    );
  }

  getCoalescedTasksSnapshot(
    contestId: string
  ): Promise<BalloonTasksSnapshotDTO> {
    return this.runCoalesced(this.tasksCache, contestId, () =>
      getFreshTasksSnapshot(contestId)
    );
  }

  dispatch(event: ScoreboardEventPayload): void {
    const now = Date.now();
    this.pruneRecentEventIds(now);

    if (this.recentEventIds.has(event.eventId)) {
      return;
    }

    this.recentEventIds.set(event.eventId, now);

    const entries = this.subscribers.get(event.contestId);
    if (!entries || entries.size === 0) {
      return;
    }

    for (const entry of entries) {
      try {
        entry.listener(event);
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
    if (!isPgListenEnabled()) {
      this.listenHealthy = false;
      return;
    }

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
            this.invalidateCache(parsed.contestId, parsed.reason);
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

  subscribe(
    contestId: string,
    listener: ScoreboardListener,
    options: SubscribeOptions = {}
  ): () => void {
    let entries = this.subscribers.get(contestId);
    if (!entries) {
      entries = new Set<SubscriberEntry>();
      this.subscribers.set(contestId, entries);
    }

    const entry: SubscriberEntry = {
      listener,
      wantsScoreboard: options.wantsScoreboard ?? true,
      wantsTasks: options.wantsTasks ?? false,
    };

    entries.add(entry);
    this.ensureContestPoller(contestId);
    void this.ensureListening();

    let unsubscribed = false;
    return () => {
      if (unsubscribed) {
        return;
      }
      unsubscribed = true;

      const currentEntries = this.subscribers.get(contestId);
      if (currentEntries) {
        currentEntries.delete(entry);
        if (currentEntries.size === 0) {
          this.subscribers.delete(contestId);
          this.stopContestPoller(contestId);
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
globalForScoreboardBus.scoreboardEventBus = bus;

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

  bus.invalidateCache(contestId, reason);
  bus.dispatch(event);

  if (!isPgListenEnabled()) {
    return;
  }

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
  listener: ScoreboardListener,
  options?: SubscribeOptions
): () => void {
  return bus.subscribe(contestId, listener, options);
}

export function isPgListenHealthy(): boolean {
  return bus.isListenHealthy();
}

export function getCoalescedContestSchedule(
  contestId: string
): Promise<ContestScheduleSnapshotDTO | null> {
  return bus.getCoalescedContestSchedule(contestId);
}

export function getCoalescedScoreboardSnapshot(
  contestId: string
): Promise<ScoreboardSnapshotDTO> {
  return bus.getCoalescedScoreboardSnapshot(contestId);
}

export function getCoalescedTasksSnapshot(
  contestId: string
): Promise<BalloonTasksSnapshotDTO> {
  return bus.getCoalescedTasksSnapshot(contestId);
}
