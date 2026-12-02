import bcrypt, { compare } from 'bcryptjs';
import { cacheLife, cacheTag } from 'next/cache';
import { Prisma } from '../../../generated/prisma/client';
import { CACHE_TAGS } from '@/lib/cache-tags';
import { ConflictError, NotFoundError } from '@/lib/errors';
import log from '@/lib/log';
import prisma from '@/lib/prisma';
import type {
  AuthenticatedUserDTO,
  CreateStudentServiceInput,
  DeleteStudentResult,
  StudentDTO,
  UserContestMembershipDTO,
} from './user.type';

const APP_NAME = 'user-service';

export async function authenticateUser(
  email: string,
  password: string
): Promise<AuthenticatedUserDTO> {
  const normalizedEmail = email.trim().toLowerCase();

  if (!normalizedEmail || !password) {
    throw new Error('Email e senha obrigatórios');
  }

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: {
      contest: {
        select: { slug: true },
      },
    },
  });

  if (!user) {
    throw new Error('Usuário não encontrado');
  }

  const passwordMatch = await compare(password, user.password);

  if (!passwordMatch) {
    throw new Error('Senha incorreta');
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    contestSlug: user.contest?.slug,
  };
}

export async function listStudentsByContest(
  contestId: string
): Promise<StudentDTO[]> {
  'use cache';
  cacheLife('minutes');
  cacheTag(CACHE_TAGS.contestStudents(contestId));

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
    },
    orderBy: { createdAt: 'desc' },
  });

  return students.map((student) => ({
    id: student.id,
    name: student.name,
    email: student.email,
    schoolClass: student.schoolClass,
    age: student.age,
    createdAt: student.createdAt.toISOString(),
    updatedAt: student.updatedAt.toISOString(),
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

  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existing) {
    throw new ConflictError('Email já cadastrado', 'email');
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
    };
  } catch (err: unknown) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      const meta = err.meta as { target?: unknown } | undefined;
      if (
        meta &&
        Array.isArray(meta.target) &&
        (meta.target as string[]).includes('email')
      ) {
        throw new ConflictError('Email já cadastrado', 'email');
      }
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
