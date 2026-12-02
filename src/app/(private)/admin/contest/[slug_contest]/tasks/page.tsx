import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import BoxContainer from '@/components/BoxContainer';
import Page from '@/components/Page';
import Section from '@/components/Section';
import { requireAdminSession } from '@/lib/auth';
import {
  computeContestScheduleVersion,
  getContestBySlug,
} from '@/services/contest/contest.service';
import {
  computeTasksVersion,
  listTasksByContest,
} from '@/services/task/task.service';
import TasksBoard from './_components/TasksBoard';

export const metadata: Metadata = {
  title: 'BOKINHA - Tarefas',
  description: 'Histórico de tarefas de entrega de balões da competição.',
};

function TasksPageSkeleton() {
  return (
    <>
      <Section>
        <div className='h-6 w-48 rounded bg-muted animate-pulse' />
      </Section>
      <Section>
        <BoxContainer className='h-24 animate-pulse bg-white/80'>
          <span className='sr-only'>Carregando tarefas...</span>
        </BoxContainer>
      </Section>
      <Section>
        <div className='h-64 w-full rounded bg-white border border-gray-300 animate-pulse' />
      </Section>
    </>
  );
}

async function ContestTasksContent({
  params,
}: {
  params: Promise<{ slug_contest: string }>;
}) {
  await requireAdminSession();
  const { slug_contest: slugContest } = await params;

  const contest = await getContestBySlug(slugContest);
  if (!contest) {
    notFound();
  }

  const tasks = await listTasksByContest(contest.id);
  const initialVersion = computeTasksVersion(tasks);
  const initialScheduleVersion = computeContestScheduleVersion(contest);

  return (
    <TasksBoard
      contestId={contest.id}
      initialContestName={contest.name}
      initialContestSlug={contest.slug}
      initialScheduleVersion={initialScheduleVersion}
      initialTasks={tasks}
      initialVersion={initialVersion}
    />
  );
}

export default function ContestTasksPage({
  params,
}: {
  params: Promise<{ slug_contest: string }>;
}) {
  return (
    <Page className='gap-5'>
      <Suspense fallback={<TasksPageSkeleton />}>
        <ContestTasksContent params={params} />
      </Suspense>
    </Page>
  );
}
