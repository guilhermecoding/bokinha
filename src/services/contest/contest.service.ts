import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { cacheLife, cacheTag } from 'next/cache';
import { CACHE_TAGS } from '@/lib/cache-tags';
import { NotFoundError, ValidationDomainError } from '@/lib/errors';
import log from '@/lib/log';
import prisma from '@/lib/prisma';
import slugify from '@/lib/slugify';
import type {
  ContestDetailDTO,
  ContestScheduleDTO,
  ContestScheduleSnapshotDTO,
  ContestSummaryDTO,
  CreateContestServiceInput,
  DeleteContestResult,
  UpdateContestResult,
  UpdateContestServiceInput,
} from './contest.type';

const APP_NAME = 'contest-service';

function parseContestDateRange(startTime: string, endTime: string): {
  start: Date;
  end: Date;
} {
  const start = new Date(startTime);
  const end = new Date(endTime);

  if (Number.isNaN(start.getTime())) {
    throw new ValidationDomainError('Data de início inválida', 'startTime');
  }

  if (Number.isNaN(end.getTime())) {
    throw new ValidationDomainError('Data de fim inválida', 'endTime');
  }

  if (end <= start) {
    throw new ValidationDomainError(
      'Data de fim deve ser posterior à data de início',
      'endTime'
    );
  }

  return { start, end };
}

async function generateUniqueContestSlug(
  name: string,
  excludeContestId?: string
): Promise<string> {
  const baseSlug = slugify(name) || `contest-${Date.now().toString(36)}`;
  const collision = await prisma.contest.findFirst({
    where: {
      slug: baseSlug,
      ...(excludeContestId ? { NOT: { id: excludeContestId } } : {}),
    },
    select: { id: true },
  });

  if (!collision) {
    return baseSlug;
  }

  return `${baseSlug}-${Date.now().toString(36)}`;
}

export async function listContests(): Promise<ContestSummaryDTO[]> {
  'use cache';
  cacheLife('minutes');
  cacheTag(CACHE_TAGS.contests);

  const contests = await prisma.contest.findMany({
    orderBy: { startTime: 'desc' },
    select: {
      id: true,
      name: true,
      slug: true,
      startTime: true,
      endTime: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return contests.map((contest) => ({
    id: contest.id,
    name: contest.name,
    slug: contest.slug,
    startTime: contest.startTime.toISOString(),
    endTime: contest.endTime.toISOString(),
    createdAt: contest.createdAt.toISOString(),
    updatedAt: contest.updatedAt.toISOString(),
  }));
}

export async function getContestBySlug(
  slug: string
): Promise<ContestDetailDTO | null> {
  'use cache';
  cacheLife('minutes');
  cacheTag(CACHE_TAGS.contests, CACHE_TAGS.contestBySlug(slug));

  const contest = await prisma.contest.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      slug: true,
      startTime: true,
      endTime: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: { questions: true },
      },
    },
  });

  if (!contest) {
    return null;
  }

  return {
    id: contest.id,
    name: contest.name,
    slug: contest.slug,
    startTime: contest.startTime.toISOString(),
    endTime: contest.endTime.toISOString(),
    createdAt: contest.createdAt.toISOString(),
    updatedAt: contest.updatedAt.toISOString(),
    questionCount: contest._count.questions,
  };
}

export async function getContestById(
  id: string
): Promise<ContestDetailDTO | null> {
  'use cache';
  cacheLife('minutes');
  cacheTag(CACHE_TAGS.contests, CACHE_TAGS.contestById(id));

  const contest = await prisma.contest.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      slug: true,
      startTime: true,
      endTime: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: { questions: true },
      },
    },
  });

  if (!contest) {
    return null;
  }

  return {
    id: contest.id,
    name: contest.name,
    slug: contest.slug,
    startTime: contest.startTime.toISOString(),
    endTime: contest.endTime.toISOString(),
    createdAt: contest.createdAt.toISOString(),
    updatedAt: contest.updatedAt.toISOString(),
    questionCount: contest._count.questions,
  };
}

export async function createContest(
  input: CreateContestServiceInput
): Promise<ContestSummaryDTO> {
  const name = input.name.trim();
  const { start, end } = parseContestDateRange(input.startTime, input.endTime);
  const slug = await generateUniqueContestSlug(name);
  const adminPasswordHashed = await bcrypt.hash(input.adminPassword, 10);

  const contest = await prisma.contest.create({
    data: {
      name,
      slug,
      adminPassword: adminPasswordHashed,
      startTime: start,
      endTime: end,
    },
    select: {
      id: true,
      name: true,
      slug: true,
      startTime: true,
      endTime: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  log(APP_NAME, 'INFO', 'Competição criada com sucesso', {
    contestId: contest.id,
    slug: contest.slug,
  });

  return {
    id: contest.id,
    name: contest.name,
    slug: contest.slug,
    startTime: contest.startTime.toISOString(),
    endTime: contest.endTime.toISOString(),
    createdAt: contest.createdAt.toISOString(),
    updatedAt: contest.updatedAt.toISOString(),
  };
}

export async function updateContest(
  input: UpdateContestServiceInput
): Promise<UpdateContestResult> {
  const existing = await prisma.contest.findUnique({
    where: { id: input.contestId },
    select: { id: true, name: true, slug: true },
  });

  if (!existing) {
    throw new NotFoundError('Competição não encontrada');
  }

  const name = input.name.trim();
  const { start, end } = parseContestDateRange(input.startTime, input.endTime);
  const nextSlug =
    name === existing.name
      ? existing.slug
      : await generateUniqueContestSlug(name, existing.id);

  const hasNewPassword = Boolean(
    input.adminPassword && input.adminPassword.length > 0
  );
  const adminPasswordHashed =
    hasNewPassword && input.adminPassword
      ? await bcrypt.hash(input.adminPassword, 10)
      : undefined;

  const updated = await prisma.contest.update({
    where: { id: existing.id },
    data: {
      name,
      slug: nextSlug,
      ...(adminPasswordHashed ? { adminPassword: adminPasswordHashed } : {}),
      startTime: start,
      endTime: end,
    },
    select: {
      id: true,
      name: true,
      slug: true,
      startTime: true,
      endTime: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: { questions: true },
      },
    },
  });

  log(APP_NAME, 'INFO', 'Competição atualizada com sucesso', {
    contestId: updated.id,
    previousSlug: existing.slug,
    slug: updated.slug,
  });

  return {
    contest: {
      id: updated.id,
      name: updated.name,
      slug: updated.slug,
      startTime: updated.startTime.toISOString(),
      endTime: updated.endTime.toISOString(),
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
      questionCount: updated._count.questions,
    },
    previousSlug: existing.slug,
    slugChanged: updated.slug !== existing.slug,
  };
}

export async function deleteContest(id: string): Promise<DeleteContestResult> {
  const existing = await prisma.contest.findUnique({
    where: { id },
    select: { id: true, slug: true },
  });

  if (!existing) {
    throw new NotFoundError('Competição não encontrada');
  }

  await prisma.contest.delete({
    where: { id },
  });

  log(APP_NAME, 'INFO', 'Competição deletada com sucesso', {
    contestId: id,
    slug: existing.slug,
  });

  return {
    id: existing.id,
    slug: existing.slug,
  };
}

export async function verifyContestAdminPassword(
  contestId: string,
  plainPassword: string
): Promise<boolean> {
  const contest = await prisma.contest.findUnique({
    where: { id: contestId },
    select: { adminPassword: true },
  });

  if (!contest) {
    throw new NotFoundError('Competição não encontrada');
  }

  return bcrypt.compare(plainPassword, contest.adminPassword);
}

export function computeContestScheduleVersion(
  schedule: Pick<ContestScheduleDTO, 'name' | 'slug' | 'startTime' | 'endTime'>
): string {
  const canonical = {
    name: schedule.name,
    slug: schedule.slug,
    startTime: schedule.startTime,
    endTime: schedule.endTime,
  };

  return createHash('sha256')
    .update(JSON.stringify(canonical))
    .digest('hex')
    .slice(0, 16);
}

export async function getFreshContestSchedule(
  contestId: string
): Promise<ContestScheduleSnapshotDTO | null> {
  const contest = await prisma.contest.findUnique({
    where: { id: contestId },
    select: {
      id: true,
      name: true,
      slug: true,
      startTime: true,
      endTime: true,
    },
  });

  if (!contest) {
    return null;
  }

  const startTime = contest.startTime.toISOString();
  const endTime = contest.endTime.toISOString();

  return {
    id: contest.id,
    name: contest.name,
    slug: contest.slug,
    startTime,
    endTime,
    scheduleVersion: computeContestScheduleVersion({
      name: contest.name,
      slug: contest.slug,
      startTime,
      endTime,
    }),
    serverNow: new Date().toISOString(),
  };
}

export async function getContestScheduleLightweightFingerprint(
  contestId: string
): Promise<string | null> {
  const contest = await prisma.contest.findUnique({
    where: { id: contestId },
    select: {
      updatedAt: true,
      startTime: true,
      endTime: true,
      slug: true,
    },
  });

  if (!contest) {
    return null;
  }

  return `${contest.updatedAt.getTime()}:${contest.startTime.getTime()}:${contest.endTime.getTime()}:${contest.slug}`;
}
