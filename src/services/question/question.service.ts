import { cacheLife, cacheTag } from 'next/cache';
import { CACHE_TAGS } from '@/lib/cache-tags';
import {
  ForbiddenError,
  InvalidCredentialsError,
  NotFoundError,
} from '@/lib/errors';
import getContestStatus from '@/lib/get-content-status';
import log from '@/lib/log';
import prisma from '@/lib/prisma';
import { verifyContestAdminPassword } from '@/services/contest/contest.service';
import type {
  CreateQuestionServiceInput,
  DeleteQuestionResult,
  QuestionDTO,
  SolveQuestionResult,
  SolveQuestionServiceInput,
  TeamQuestionDTO,
  UnsolveQuestionResult,
  UnsolveQuestionServiceInput,
} from './question.type';

const APP_NAME = 'question-service';

export async function listFreshQuestionsByContest(
  contestId: string
): Promise<QuestionDTO[]> {
  return prisma.question.findMany({
    where: { contestId },
    orderBy: [{ order: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      title: true,
      order: true,
      balloonColor: true,
      contestId: true,
    },
  });
}

export async function listQuestionsByContest(
  contestId: string
): Promise<QuestionDTO[]> {
  'use cache';
  cacheLife('minutes');
  cacheTag(CACHE_TAGS.contestQuestions(contestId));

  return listFreshQuestionsByContest(contestId);
}

export async function listSolvedQuestionIdsByUser(
  userId: string,
  contestId: string
): Promise<string[]> {
  'use cache';
  cacheLife('minutes');
  cacheTag(CACHE_TAGS.userSolvedQuestions(userId, contestId));

  const solved = await prisma.solvedQuestion.findMany({
    where: {
      userId,
      question: { contestId },
    },
    select: { questionId: true },
  });

  return solved.map((item) => item.questionId);
}

export async function listTeamQuestionsWithSolvedState(
  userId: string,
  contestId: string
): Promise<TeamQuestionDTO[]> {
  const [questions, solvedIds] = await Promise.all([
    listQuestionsByContest(contestId),
    listSolvedQuestionIdsByUser(userId, contestId),
  ]);

  const solvedSet = new Set(solvedIds);

  return questions.map((question) => ({
    ...question,
    done: solvedSet.has(question.id),
  }));
}

export async function createQuestion(
  input: CreateQuestionServiceInput
): Promise<QuestionDTO> {
  const title = input.title.trim();
  const balloonColor = input.balloonColor ?? '#ffffff';

  const contest = await prisma.contest.findUnique({
    where: { id: input.contestId },
    select: { id: true },
  });

  if (!contest) {
    throw new NotFoundError('Competição não encontrada');
  }

  const question = await prisma.$transaction(async (tx) => {
    if (input.order !== undefined && input.order !== null) {
      return tx.question.create({
        data: {
          title,
          order: input.order,
          balloonColor,
          contestId: input.contestId,
        },
        select: {
          id: true,
          title: true,
          order: true,
          balloonColor: true,
          contestId: true,
        },
      });
    }

    const max = await tx.question.findFirst({
      where: { contestId: input.contestId },
      orderBy: { order: 'desc' },
      select: { order: true },
    });

    const nextOrder = (max?.order ?? 0) + 1;

    return tx.question.create({
      data: {
        title,
        order: nextOrder,
        balloonColor,
        contestId: input.contestId,
      },
      select: {
        id: true,
        title: true,
        order: true,
        balloonColor: true,
        contestId: true,
      },
    });
  });

  log(APP_NAME, 'INFO', 'Questão criada com sucesso', {
    questionId: question.id,
    contestId: question.contestId,
    order: question.order,
  });

  return question;
}

export async function deleteQuestion(
  questionId: string
): Promise<DeleteQuestionResult> {
  const existing = await prisma.question.findUnique({
    where: { id: questionId },
    select: { id: true, contestId: true },
  });

  if (!existing) {
    throw new NotFoundError('Questão não encontrada');
  }

  await prisma.question.delete({
    where: { id: questionId },
  });

  log(APP_NAME, 'INFO', 'Questão deletada com sucesso', {
    questionId,
    contestId: existing.contestId,
  });

  return existing;
}

export async function solveQuestionWithAdminPassword(
  input: SolveQuestionServiceInput
): Promise<SolveQuestionResult> {
  const [user, question] = await Promise.all([
    prisma.user.findUnique({
      where: { id: input.userId },
      select: { id: true, contestId: true },
    }),
    prisma.question.findUnique({
      where: { id: input.questionId },
      select: {
        id: true,
        contestId: true,
        contest: {
          select: {
            startTime: true,
            endTime: true,
          },
        },
      },
    }),
  ]);

  if (!user) {
    throw new NotFoundError('Usuário não encontrado');
  }

  if (!question) {
    throw new NotFoundError('Questão não encontrada');
  }

  if (user.contestId !== question.contestId) {
    throw new ForbiddenError('Usuário não participa desta competição');
  }

  const contestStatus = getContestStatus(
    question.contest.startTime,
    question.contest.endTime
  );
  if (contestStatus === 'BEFORE') {
    throw new ForbiddenError('A competição ainda não começou');
  }
  if (contestStatus === 'FINISHED') {
    throw new ForbiddenError('A competição já foi finalizada');
  }

  const passwordValid = await verifyContestAdminPassword(
    question.contestId,
    input.adminPassword
  );

  if (!passwordValid) {
    throw new InvalidCredentialsError(
      'Senha de administrador inválida',
      'adminPassword'
    );
  }

  const txResult = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${question.contestId}))`;

    const alreadySolved = await tx.solvedQuestion.findUnique({
      where: {
        userId_questionId: {
          userId: user.id,
          questionId: question.id,
        },
      },
      select: { id: true },
    });

    if (alreadySolved) {
      return { alreadySolved: true };
    }

    const solved = await tx.solvedQuestion.create({
      data: {
        userId: user.id,
        questionId: question.id,
        solvedAt: new Date(),
      },
      select: {
        id: true,
        solvedAt: true,
      },
    });

    const lastTask = await tx.balloonTask.findFirst({
      where: { contestId: question.contestId },
      orderBy: { sequenceNumber: 'desc' },
      select: { sequenceNumber: true },
    });

    const nextSequence = (lastTask?.sequenceNumber ?? 0) + 1;

    await tx.balloonTask.create({
      data: {
        sequenceNumber: nextSequence,
        contestId: question.contestId,
        solvedQuestionId: solved.id,
        delivered: false,
        createdAt: solved.solvedAt,
      },
    });

    return { alreadySolved: false };
  });

  if (txResult.alreadySolved) {
    return {
      solved: true,
      alreadySolved: true,
      questionId: question.id,
      contestId: question.contestId,
    };
  }

  log(APP_NAME, 'INFO', 'Questão marcada como resolvida com sucesso', {
    userId: user.id,
    questionId: question.id,
    contestId: question.contestId,
  });

  return {
    solved: true,
    alreadySolved: false,
    questionId: question.id,
    contestId: question.contestId,
  };
}

export async function unsolveQuestionByAdmin(
  input: UnsolveQuestionServiceInput
): Promise<UnsolveQuestionResult> {
  const existing = await prisma.solvedQuestion.findUnique({
    where: { id: input.solvedQuestionId },
    select: {
      id: true,
      userId: true,
      questionId: true,
      question: {
        select: {
          contestId: true,
        },
      },
      balloonTask: {
        select: {
          delivered: true,
        },
      },
    },
  });

  if (!existing) {
    throw new NotFoundError('Confirmação de questão não encontrada');
  }

  if (existing.question.contestId !== input.contestId) {
    throw new ForbiddenError('Confirmação não pertence a esta competição');
  }

  await prisma.solvedQuestion.delete({
    where: { id: existing.id },
  });

  const hadDeliveredBalloon = Boolean(existing.balloonTask?.delivered);

  log(APP_NAME, 'INFO', 'Confirmação de questão desfeita por administrador', {
    solvedQuestionId: existing.id,
    userId: existing.userId,
    questionId: existing.questionId,
    contestId: existing.question.contestId,
    hadDeliveredBalloon,
  });

  return {
    solvedQuestionId: existing.id,
    userId: existing.userId,
    questionId: existing.questionId,
    contestId: existing.question.contestId,
    hadDeliveredBalloon,
  };
}
