import { cacheLife, cacheTag } from 'next/cache';
import { CACHE_TAGS } from '@/lib/cache-tags';
import { NotFoundError } from '@/lib/errors';
import prisma from '@/lib/prisma';
import type {
  ContestScoreboardDTO,
  ScoreboardSolvedItemDTO,
} from './scoreboard.type';

export async function getContestScoreboard(
  contestId: string
): Promise<ContestScoreboardDTO> {
  'use cache';
  cacheLife('minutes');
  cacheTag(CACHE_TAGS.contestScoreboard(contestId));

  const contest = await prisma.contest.findUnique({
    where: { id: contestId },
    select: { id: true, name: true },
  });

  if (!contest) {
    throw new NotFoundError('Competição não encontrada');
  }

  const [users, solved] = await Promise.all([
    prisma.user.findMany({
      where: { contestId, role: 'STUDENT' },
      select: { id: true, name: true, email: true, schoolClass: true },
    }),
    prisma.solvedQuestion.findMany({
      where: { question: { contestId } },
      select: {
        id: true,
        solvedAt: true,
        userId: true,
        questionId: true,
        question: {
          select: {
            balloonColor: true,
            order: true,
            title: true,
          },
        },
      },
    }),
  ]);

  const map = new Map<
    string,
    {
      solvedCount: number;
      lastSolvedAtMs: number | null;
      lastSolvedAt: string | null;
      solved: ScoreboardSolvedItemDTO[];
    }
  >();

  for (const item of solved) {
    const current = map.get(item.userId) ?? {
      solvedCount: 0,
      lastSolvedAtMs: null,
      lastSolvedAt: null,
      solved: [],
    };

    const solvedAtIso = item.solvedAt.toISOString();
    const solvedAtMs = item.solvedAt.getTime();

    current.solvedCount += 1;
    current.solved.push({
      id: item.id,
      questionId: item.questionId,
      solvedAt: solvedAtIso,
      balloonColor: item.question?.balloonColor ?? null,
      order: item.question?.order ?? null,
      title: item.question?.title ?? null,
    });

    if (current.lastSolvedAtMs === null || solvedAtMs > current.lastSolvedAtMs) {
      current.lastSolvedAtMs = solvedAtMs;
      current.lastSolvedAt = solvedAtIso;
    }

    map.set(item.userId, current);
  }

  const scoreboard = users
    .map((user) => {
      const entry = map.get(user.id);
      return {
        entry: {
          user,
          solvedCount: entry?.solvedCount ?? 0,
          lastSolvedAt: entry?.lastSolvedAt ?? null,
          solvedQuestions: entry?.solved ?? [],
        },
        sortTime: entry?.lastSolvedAtMs ?? Number.POSITIVE_INFINITY,
      };
    })
    .sort((a, b) => {
      if (b.entry.solvedCount !== a.entry.solvedCount) {
        return b.entry.solvedCount - a.entry.solvedCount;
      }
      return a.sortTime - b.sortTime;
    })
    .map((item) => item.entry);

  return {
    contest,
    scoreboard,
  };
}
