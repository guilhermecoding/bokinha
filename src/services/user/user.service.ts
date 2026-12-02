import bcrypt, { compare } from 'bcryptjs';
import { cacheLife, cacheTag } from 'next/cache';
import { Prisma } from '../../../generated/prisma/client';
import { CACHE_TAGS } from '@/lib/cache-tags';
import {
  ConflictError,
  ForbiddenError,
  InvalidCredentialsError,
  NotFoundError,
} from '@/lib/errors';
import getContestStatus, { type ContestStatus } from '@/lib/get-content-status';
import log from '@/lib/log';
import prisma from '@/lib/prisma';
import type {
  AuthenticatedUserDTO,
  CreateStudentServiceInput,
  DeleteStudentResult,
  LoginAccountOptionDTO,
  ResolveLoginAccountsResult,
  StudentDTO,
  StudentSolvedQuestionDTO,
  UpdateStudentServiceInput,
  UserContestMembershipDTO,
} from './user.type';

const APP_NAME = 'user-service';

const PT_BR_COLLATOR = new Intl.Collator('pt-BR', {
  sensitivity: 'base',
  numeric: true,
});

const LOGIN_STATUS_PRIORITY: Record<ContestStatus, number> = {
  RUNNING: 0,
  BEFORE: 1,
  FINISHED: 2,
};

function isEmailConflictPrismaError(err: unknown): boolean {
  if (
    !(err instanceof Prisma.PrismaClientKnownRequestError) ||
    err.code !== 'P2002'
  ) {
    return false;
  }

  const meta = err.meta as
    | {
        target?: unknown;
        driverAdapterError?: {
          cause?: {
            constraint?: {
              fields?: unknown;
            };
          };
        };
      }
    | undefined;

  if (typeof meta?.target === 'string' && meta.target.includes('email')) {
    return true;
  }

  if (Array.isArray(meta?.target) && meta.target.includes('email')) {
    return true;
  }

  const driverFields = meta?.driverAdapterError?.cause?.constraint?.fields;
  if (Array.isArray(driverFields) && driverFields.includes('email')) {
    return true;
  }

  return false;
}

async function findMatchingLoginUsers(
  email: string,
  password: string,
  userId?: string
) {
  const normalizedEmail = email.trim().toLowerCase();

  if (!normalizedEmail || !password) {
    throw new InvalidCredentialsError('Email e senha obrigatórios');
  }

  const candidates = await prisma.user.findMany({
    where: {
      email: normalizedEmail,
      ...(userId ? { id: userId } : {}),
    },
    select: {
      id: true,
      name: true,
      email: true,
      password: true,
      role: true,
      createdAt: true,
      contestId: true,
      contest: {
        select: {
          id: true,
          name: true,
          slug: true,
          startTime: true,
          endTime: true,
        },
      },
    },
  });

  if (candidates.length === 0) {
    throw new InvalidCredentialsError('Email ou senha inválidos');
  }

  const checks = await Promise.all(
    candidates.map(async (candidate) => ({
      candidate,
      matches: await compare(password, candidate.password),
    }))
  );

  const matched = checks
    .filter((entry) => entry.matches)
    .map((entry) => entry.candidate);

  if (matched.length === 0) {
    throw new InvalidCredentialsError('Email ou senha inválidos');
  }

  const nowMs = Date.now();

  matched.sort((a, b) => {
    if (a.role !== b.role) {
      return a.role === 'ADMIN' ? -1 : 1;
    }

    const aStatus = a.contest
      ? getContestStatus(a.contest.startTime, a.contest.endTime, nowMs)
      : null;
    const bStatus = b.contest
      ? getContestStatus(b.contest.startTime, b.contest.endTime, nowMs)
      : null;

    const aPriority = aStatus ? LOGIN_STATUS_PRIORITY[aStatus] : 3;
    const bPriority = bStatus ? LOGIN_STATUS_PRIORITY[bStatus] : 3;

    if (aPriority !== bPriority) {
      return aPriority - bPriority;
    }

    if (a.contest && b.contest && aStatus === bStatus) {
      if (aStatus === 'RUNNING') {
        const startDiff =
          b.contest.startTime.getTime() - a.contest.startTime.getTime();
        if (startDiff !== 0) {
          return startDiff;
        }
      } else if (aStatus === 'BEFORE') {
        const startDiff =
          a.contest.startTime.getTime() - b.contest.startTime.getTime();
        if (startDiff !== 0) {
          return startDiff;
        }
      } else if (aStatus === 'FINISHED') {
        const endDiff =
          b.contest.endTime.getTime() - a.contest.endTime.getTime();
        if (endDiff !== 0) {
          return endDiff;
        }
      }

      const nameDiff = PT_BR_COLLATOR.compare(
        a.contest.name,
        b.contest.name
      );
      if (nameDiff !== 0) {
        return nameDiff;
      }
    }

    return b.createdAt.getTime() - a.createdAt.getTime();
  });

  return { matched, nowMs };
}

export async function resolveLoginAccounts(
  email: string,
  password: string
): Promise<ResolveLoginAccountsResult> {
  const { matched, nowMs } = await findMatchingLoginUsers(email, password);

  const options: LoginAccountOptionDTO[] = matched.map((user) => ({
    userId: user.id,
    role: user.role,
    contestId: user.contest?.id ?? user.contestId ?? null,
    contestName: user.contest?.name ?? null,
    contestSlug: user.contest?.slug ?? null,
    contestStatus: user.contest
      ? getContestStatus(user.contest.startTime, user.contest.endTime, nowMs)
      : null,
    contestStartTime: user.contest
      ? user.contest.startTime.toISOString()
      : null,
    contestEndTime: user.contest ? user.contest.endTime.toISOString() : null,
  }));

  if (options.length === 1) {
    return { status: 'authenticated', option: options[0] };
  }

  return { status: 'multiple', options };
}

export async function authenticateUser(
  email: string,
  password: string,
  userId?: string
): Promise<AuthenticatedUserDTO> {
  const { matched } = await findMatchingLoginUsers(email, password, userId);

  if (matched.length > 1) {
    throw new InvalidCredentialsError('Selecione a competição para continuar');
  }

  const user = matched[0];

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    contestSlug: user.contest?.slug,
  };
}

type RawStudentSolvedQuestion = {
  id: string;
  questionId: string;
  solvedAt: Date;
  question: {
    title: string;
    order: number;
    balloonColor: string;
  };
  balloonTask: {
    delivered: boolean;
  } | null;
};

function mapSolvedQuestions(
  solvedQuestions: RawStudentSolvedQuestion[]
): StudentSolvedQuestionDTO[] {
  return solvedQuestions
    .slice()
    .sort((a, b) => {
      const orderDiff = a.question.order - b.question.order;
      if (orderDiff !== 0) {
        return orderDiff;
      }
      return a.solvedAt.getTime() - b.solvedAt.getTime();
    })
    .map((item) => ({
      solvedQuestionId: item.id,
      questionId: item.questionId,
      questionTitle: item.question.title,
      questionOrder: item.question.order,
      balloonColor: item.question.balloonColor,
      solvedAt: item.solvedAt.toISOString(),
      balloonDelivered: Boolean(item.balloonTask?.delivered),
    }));
}

export async function listStudentsByContest(
  contestId: string
): Promise<StudentDTO[]> {
  'use cache';
  cacheLife('minutes');
  cacheTag(
    CACHE_TAGS.contestStudents(contestId),
    CACHE_TAGS.contestScoreboard(contestId),
    CACHE_TAGS.contestTasks(contestId)
  );

  const students = await prisma.user.findMany({
    where: {
      role: 'STUDENT',
      contestId,
    },
    select: {
      id: true,
      name: true,
      email: true,
      schoolClass: true,
      age: true,
      createdAt: true,
      updatedAt: true,
      solvedQuestions: {
        where: { question: { contestId } },
        orderBy: [{ question: { order: 'asc' } }, { solvedAt: 'asc' }],
        select: {
          id: true,
          questionId: true,
          solvedAt: true,
          question: {
            select: {
              title: true,
              order: true,
              balloonColor: true,
            },
          },
          balloonTask: {
            select: {
              delivered: true,
            },
          },
        },
      },
    },
    orderBy: [{ name: 'asc' }, { email: 'asc' }],
  });

  students.sort(
    (a, b) =>
      PT_BR_COLLATOR.compare(a.name, b.name) ||
      PT_BR_COLLATOR.compare(a.email, b.email)
  );

  return students.map((student) => ({
    id: student.id,
    name: student.name,
    email: student.email,
    schoolClass: student.schoolClass,
    age: student.age,
    createdAt: student.createdAt.toISOString(),
    updatedAt: student.updatedAt.toISOString(),
    solvedQuestions: mapSolvedQuestions(student.solvedQuestions),
  }));
}

export async function createStudent(
  input: CreateStudentServiceInput
): Promise<StudentDTO> {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const schoolClass = input.schoolClass?.trim() || null;
  const age = input.age ?? null;
  const contestId = input.contestId ?? null;

  if (contestId) {
    const contest = await prisma.contest.findUnique({
      where: { id: contestId },
      select: { id: true },
    });

    if (!contest) {
      throw new NotFoundError('Competição não encontrada');
    }
  }

  const existing = await prisma.user.findFirst({
    where: {
      email,
      contestId,
    },
    select: { id: true },
  });

  if (existing) {
    throw new ConflictError(
      contestId
        ? 'Email já cadastrado nesta competição'
        : 'Email já cadastrado',
      'email'
    );
  }

  const hashedPassword = await bcrypt.hash(input.password, 10);

  try {
    const user = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        role: 'STUDENT',
        schoolClass,
        age,
        contestId,
      },
      select: {
        id: true,
        name: true,
        email: true,
        schoolClass: true,
        age: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    log(APP_NAME, 'INFO', 'Estudante criado com sucesso', {
      userId: user.id,
      contestId,
    });

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      schoolClass: user.schoolClass,
      age: user.age,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
      solvedQuestions: [],
    };
  } catch (err: unknown) {
    if (isEmailConflictPrismaError(err)) {
      throw new ConflictError(
        contestId
          ? 'Email já cadastrado nesta competição'
          : 'Email já cadastrado',
        'email'
      );
    }
    throw err;
  }
}

export async function updateStudent(
  input: UpdateStudentServiceInput
): Promise<StudentDTO> {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const schoolClass = input.schoolClass?.trim() || null;
  const age = input.age ?? null;

  const existing = await prisma.user.findUnique({
    where: { id: input.studentId },
    select: {
      id: true,
      role: true,
      contestId: true,
    },
  });

  if (!existing || existing.role !== 'STUDENT') {
    throw new NotFoundError('Estudante não encontrado');
  }

  if (existing.contestId !== input.contestId) {
    throw new ForbiddenError('Estudante não pertence a esta competição');
  }

  const duplicate = await prisma.user.findFirst({
    where: {
      email,
      contestId: existing.contestId,
      NOT: { id: existing.id },
    },
    select: { id: true },
  });

  if (duplicate) {
    throw new ConflictError('Email já cadastrado nesta competição', 'email');
  }

  const hasNewPassword = Boolean(input.password && input.password.length > 0);
  const hashedPassword =
    hasNewPassword && input.password
      ? await bcrypt.hash(input.password, 10)
      : undefined;

  try {
    const updated = await prisma.user.update({
      where: { id: existing.id },
      data: {
        name,
        email,
        ...(hashedPassword ? { password: hashedPassword } : {}),
        schoolClass,
        age,
      },
      select: {
        id: true,
        name: true,
        email: true,
        schoolClass: true,
        age: true,
        createdAt: true,
        updatedAt: true,
        solvedQuestions: {
          where: { question: { contestId: input.contestId } },
          orderBy: [{ question: { order: 'asc' } }, { solvedAt: 'asc' }],
          select: {
            id: true,
            questionId: true,
            solvedAt: true,
            question: {
              select: {
                title: true,
                order: true,
                balloonColor: true,
              },
            },
            balloonTask: {
              select: {
                delivered: true,
              },
            },
          },
        },
      },
    });

    log(APP_NAME, 'INFO', 'Estudante atualizado com sucesso', {
      userId: updated.id,
      contestId: input.contestId,
      passwordChanged: hasNewPassword,
    });

    return {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      schoolClass: updated.schoolClass,
      age: updated.age,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
      solvedQuestions: mapSolvedQuestions(updated.solvedQuestions),
    };
  } catch (err: unknown) {
    if (isEmailConflictPrismaError(err)) {
      throw new ConflictError('Email já cadastrado nesta competição', 'email');
    }
    throw err;
  }
}

export async function deleteStudent(
  studentId: string
): Promise<DeleteStudentResult> {
  const existing = await prisma.user.findUnique({
    where: { id: studentId },
    select: { id: true, contestId: true },
  });

  if (!existing) {
    throw new NotFoundError('Estudante não encontrado');
  }

  await prisma.user.delete({
    where: { id: studentId },
  });

  log(APP_NAME, 'INFO', 'Estudante deletado com sucesso', {
    studentId,
    contestId: existing.contestId,
  });

  return {
    id: existing.id,
    contestId: existing.contestId,
  };
}

export async function getUserContestMembership(
  userId: string
): Promise<UserContestMembershipDTO | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      contestId: true,
      role: true,
      contest: {
        select: {
          slug: true,
        },
      },
    },
  });

  if (!user) {
    return null;
  }

  return {
    id: user.id,
    contestId: user.contestId,
    contestSlug: user.contest?.slug ?? null,
    role: user.role,
  };
}
