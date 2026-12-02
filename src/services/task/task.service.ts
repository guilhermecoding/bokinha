import { createHash } from 'node:crypto';
import { cacheLife, cacheTag } from 'next/cache';
import { CACHE_TAGS } from '@/lib/cache-tags';
import { NotFoundError } from '@/lib/errors';
import log from '@/lib/log';
import prisma from '@/lib/prisma';
import type {
  BalloonTaskDTO,
  BalloonTasksSnapshotDTO,
  ToggleBalloonTaskServiceInput,
} from './task.type';

const APP_NAME = 'task-service';

const TASK_SELECT = {
  id: true,
  sequenceNumber: true,
  contestId: true,
  solvedQuestionId: true,
  delivered: true,
  deliveredAt: true,
  createdAt: true,
  solvedQuestion: {
    select: {
      user: {
        select: {
          id: true,
          name: true,
          schoolClass: true,
        },
      },
      question: {
        select: {
          id: true,
          title: true,
          order: true,
          balloonColor: true,
        },
      },
    },
  },
} as const;

type TaskRecord = {
  id: string;
  sequenceNumber: number;
  contestId: string;
  solvedQuestionId: string;
  delivered: boolean;
  deliveredAt: Date | null;
  createdAt: Date;
  solvedQuestion: {
    user: {
      id: string;
      name: string;
      schoolClass: string | null;
    };
    question: {
      id: string;
      title: string;
      order: number;
      balloonColor: string;
    };
  };
};

function mapTaskRecordToDTO(record: TaskRecord): BalloonTaskDTO {
  return {
    id: record.id,
    sequenceNumber: record.sequenceNumber,
    contestId: record.contestId,
    solvedQuestionId: record.solvedQuestionId,
    studentId: record.solvedQuestion.user.id,
    studentName: record.solvedQuestion.user.name,
    studentSchoolClass: record.solvedQuestion.user.schoolClass,
    questionId: record.solvedQuestion.question.id,
    questionTitle: record.solvedQuestion.question.title,
    questionOrder: record.solvedQuestion.question.order,
    balloonColor: record.solvedQuestion.question.balloonColor,
    delivered: record.delivered,
    deliveredAt: record.deliveredAt ? record.deliveredAt.toISOString() : null,
    createdAt: record.createdAt.toISOString(),
  };
}

export async function listFreshTasksByContest(
  contestId: string
): Promise<BalloonTaskDTO[]> {
  const tasks = await prisma.balloonTask.findMany({
    where: { contestId },
    orderBy: [{ sequenceNumber: 'asc' }],
    select: TASK_SELECT,
  });

  return tasks.map(mapTaskRecordToDTO);
}

export async function listTasksByContest(
  contestId: string
): Promise<BalloonTaskDTO[]> {
  'use cache';
  cacheLife('minutes');
  cacheTag(CACHE_TAGS.contestTasks(contestId));

  return listFreshTasksByContest(contestId);
}

export function computeTasksVersion(tasks: BalloonTaskDTO[]): string {
  const canonical = tasks.map((task) => ({
    id: task.id,
    sequenceNumber: task.sequenceNumber,
    studentId: task.studentId,
    studentName: task.studentName,
    studentSchoolClass: task.studentSchoolClass,
    questionId: task.questionId,
    questionTitle: task.questionTitle,
    questionOrder: task.questionOrder,
    balloonColor: task.balloonColor,
    delivered: task.delivered,
    deliveredAt: task.deliveredAt,
    createdAt: task.createdAt,
  }));

  return createHash('sha256')
    .update(JSON.stringify(canonical))
    .digest('hex')
    .slice(0, 16);
}

export async function getFreshTasksSnapshot(
  contestId: string
): Promise<BalloonTasksSnapshotDTO> {
  const [contest, tasks] = await Promise.all([
    prisma.contest.findUnique({
      where: { id: contestId },
      select: {
        id: true,
        name: true,
        slug: true,
      },
    }),
    listFreshTasksByContest(contestId),
  ]);

  if (!contest) {
    throw new NotFoundError('Competição não encontrada');
  }

  return {
    contest,
    tasks,
    version: computeTasksVersion(tasks),
    updatedAt: new Date().toISOString(),
  };
}

export async function getTasksLightweightFingerprint(
  contestId: string
): Promise<string> {
  const rows = await prisma.$queryRaw<
    Array<{
      task_count: number;
      delivered_count: number;
      max_task_updated_at: Date | null;
      max_sequence_number: number;
      max_student_updated_at: Date | null;
    }>
  >`
    SELECT
      (SELECT COUNT(*)::int FROM "balloon_tasks" WHERE "contest_id" = ${contestId}) AS "task_count",
      (SELECT COUNT(*)::int FROM "balloon_tasks" WHERE "contest_id" = ${contestId} AND "delivered" = true) AS "delivered_count",
      (SELECT MAX("updated_at") FROM "balloon_tasks" WHERE "contest_id" = ${contestId}) AS "max_task_updated_at",
      (SELECT COALESCE(MAX("sequence_number"), 0)::int FROM "balloon_tasks" WHERE "contest_id" = ${contestId}) AS "max_sequence_number",
      (SELECT MAX("updated_at") FROM "users" WHERE "contest_id" = ${contestId} AND "role"::text = 'STUDENT') AS "max_student_updated_at"
  `;

  const row = rows[0];
  return `${row?.task_count ?? 0}:${row?.delivered_count ?? 0}:${row?.max_task_updated_at?.getTime() ?? 0}:${row?.max_sequence_number ?? 0}:${row?.max_student_updated_at?.getTime() ?? 0}`;
}

export async function toggleBalloonTaskDelivery(
  input: ToggleBalloonTaskServiceInput
): Promise<BalloonTaskDTO> {
  const existing = await prisma.balloonTask.findFirst({
    where: {
      id: input.taskId,
      contestId: input.contestId,
    },
    select: { id: true },
  });

  if (!existing) {
    throw new NotFoundError('Tarefa não encontrada');
  }

  const updated = await prisma.balloonTask.update({
    where: { id: existing.id },
    data: {
      delivered: input.delivered,
      deliveredAt: input.delivered ? new Date() : null,
    },
    select: TASK_SELECT,
  });

  log(
    APP_NAME,
    'INFO',
    input.delivered
      ? 'Entrega de balão confirmada'
      : 'Entrega de balão desfeita',
    {
      contestId: input.contestId,
      taskId: updated.id,
      sequenceNumber: updated.sequenceNumber,
    }
  );

  return mapTaskRecordToDTO(updated);
}
