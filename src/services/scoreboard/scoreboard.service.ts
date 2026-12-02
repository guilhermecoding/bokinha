import { createHash } from 'node:crypto';
import { cacheLife, cacheTag } from 'next/cache';
import { CACHE_TAGS } from '@/lib/cache-tags';
import { NotFoundError } from '@/lib/errors';
import prisma from '@/lib/prisma';
import { listFreshQuestionsByContest } from '@/services/question/question.service';
import type { QuestionDTO } from '@/services/question/question.type';
import type {
  ContestScoreboardDTO,
  ScoreboardEntryDTO,
  ScoreboardSnapshotDTO,
  ScoreboardSolvedItemDTO,
} from './scoreboard.type';

export async function getFreshContestScoreboard(
  contestId: string
): Promise<ContestScoreboardDTO> {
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
        balloonTask: {
          select: {
            delivered: true,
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
      balloonDelivered: Boolean(item.balloonTask?.delivered),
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

export async function getContestScoreboard(
  contestId: string
): Promise<ContestScoreboardDTO> {
  'use cache';
  cacheLife('minutes');
  cacheTag(
    CACHE_TAGS.contestScoreboard(contestId),
    CACHE_TAGS.contestTasks(contestId)
  );

  return getFreshContestScoreboard(contestId);
}

export function computeScoreboardVersion(
  questions: QuestionDTO[],
  scoreboard: ScoreboardEntryDTO[]
): string {
  const canonical = {
    questions: questions.map((q) => ({
      id: q.id,
      order: q.order,
      title: q.title,
      balloonColor: q.balloonColor,
    })),
    scoreboard: scoreboard.map((entry) => ({
      userId: entry.user.id,
      name: entry.user.name,
      schoolClass: entry.user.schoolClass,
      solvedCount: entry.solvedCount,
      lastSolvedAt: entry.lastSolvedAt,
      solved: entry.solvedQuestions
        .map((s) => ({
          id: s.id,
          questionId: s.questionId,
          balloonColor: s.balloonColor,
          balloonDelivered: s.balloonDelivered,
        }))
        .sort((a, b) => a.questionId.localeCompare(b.questionId)),
    })),
  };

  return createHash('sha256')
    .update(JSON.stringify(canonical))
    .digest('hex')
    .slice(0, 16);
}

export async function getFreshScoreboardSnapshot(
  contestId: string
): Promise<ScoreboardSnapshotDTO> {
  const [questions, scoreboardData] = await Promise.all([
    listFreshQuestionsByContest(contestId),
    getFreshContestScoreboard(contestId),
  ]);

  const version = computeScoreboardVersion(
    questions,
    scoreboardData.scoreboard
  );

  return {
    contest: scoreboardData.contest,
    questions,
    scoreboard: scoreboardData.scoreboard,
    version,
    updatedAt: new Date().toISOString(),
  };
}

export async function getScoreboardLightweightFingerprint(
  contestId: string
): Promise<string> {
  const rows = await prisma.$queryRaw<
    Array<{
      question_count: number;
      student_count: number;
      max_student_updated_at: Date | null;
      solved_count: number;
      max_solved_at: Date | null;
      delivered_count: number;
    }>
  >`
    SELECT
      (SELECT COUNT(*)::int FROM "questions" WHERE "contest_id" = ${contestId}) AS "question_count",
      (SELECT COUNT(*)::int FROM "users" WHERE "contest_id" = ${contestId} AND "role"::text = 'STUDENT') AS "student_count",
      (SELECT MAX("updated_at") FROM "users" WHERE "contest_id" = ${contestId} AND "role"::text = 'STUDENT') AS "max_student_updated_at",
      (SELECT COUNT(*)::int FROM "solved_questions" sq INNER JOIN "questions" q ON q."id" = sq."question_id" WHERE q."contest_id" = ${contestId}) AS "solved_count",
      (SELECT MAX(sq."solved_at") FROM "solved_questions" sq INNER JOIN "questions" q ON q."id" = sq."question_id" WHERE q."contest_id" = ${contestId}) AS "max_solved_at",
      (SELECT COUNT(*)::int FROM "balloon_tasks" WHERE "contest_id" = ${contestId} AND "delivered" = true) AS "delivered_count"
  `;

  const row = rows[0];
  return `${row?.question_count ?? 0}:${row?.student_count ?? 0}:${row?.max_student_updated_at?.getTime() ?? 0}:${row?.solved_count ?? 0}:${row?.max_solved_at?.getTime() ?? 0}:${row?.delivered_count ?? 0}`;
}
