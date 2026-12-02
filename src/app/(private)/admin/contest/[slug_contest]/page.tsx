import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { IconArrowBadgeLeftFilled } from '@tabler/icons-react';
import BoxContainer from '@/components/BoxContainer';
import Page from '@/components/Page';
import Section from '@/components/Section';
import { requireAdminSession } from '@/lib/auth';
import log from '@/lib/log';
import { getContestBySlug } from '@/services/contest/contest.service';
import { listQuestionsByContest } from '@/services/question/question.service';
import { listStudentsByContest } from '@/services/user/user.service';
import BoxContestInfo from './_components/BoxContestInfo';
import BoxQuestions from './_components/BoxQuestions';
import BoxStudentsInfo from './_components/BoxStudentsInfo';

const APP_NAME = 'ContestPage';

function BoxCardSkeleton({ title }: { title: string }) {
  return (
    <BoxContainer className='w-full'>
      <div className='flex items-center justify-between mb-4'>
        <h2 className='font-bold text-xl sm:text-2xl'>{title}</h2>
        <div className='h-10 w-24 rounded-md bg-muted animate-pulse' />
      </div>
      <div className='space-y-3'>
        <div className='h-5 w-3/4 rounded bg-muted/60 animate-pulse' />
        <div className='h-5 w-1/2 rounded bg-muted/60 animate-pulse' />
        <div className='h-5 w-2/3 rounded bg-muted/60 animate-pulse' />
      </div>
    </BoxContainer>
  );
}

function ContestManageSkeleton() {
  return (
    <>
      <Section className='flex flex-col lg:flex-row justify-between gap-5'>
        <BoxCardSkeleton title='Detalhes' />
        <BoxCardSkeleton title='Participantes' />
      </Section>
      <Section>
        <BoxCardSkeleton title='Questões' />
      </Section>
    </>
  );
}

async function ContestStudentsLoader({ contestId }: { contestId: string }) {
  const students = await listStudentsByContest(contestId);
  return <BoxStudentsInfo contestId={contestId} students={students} />;
}

async function ContestQuestionsLoader({ contestId }: { contestId: string }) {
  const questions = await listQuestionsByContest(contestId);
  return <BoxQuestions contestId={contestId} questions={questions} />;
}

async function ContestManageContent({
  params,
}: {
  params: Promise<{ slug_contest: string }>;
}) {
  await requireAdminSession();
  const { slug_contest: slugContest } = await params;

  const contest = await getContestBySlug(slugContest);

  if (!contest) {
    log(APP_NAME, 'WARNING', 'Competição não encontrada', {
      slug: slugContest,
    });
    notFound();
  }

  return (
    <>
      {/* Blocos superiores */}
      <Section className='flex flex-col lg:flex-row justify-between gap-5'>
        <BoxContestInfo contest={contest} />
        <Suspense fallback={<BoxCardSkeleton title='Participantes' />}>
          <ContestStudentsLoader contestId={contest.id} />
        </Suspense>
      </Section>

      {/* Blocos inferiores */}
      <Section>
        <Suspense fallback={<BoxCardSkeleton title='Questões' />}>
          <ContestQuestionsLoader contestId={contest.id} />
        </Suspense>
      </Section>
    </>
  );
}

export default function ContestPage({
  params,
}: {
  params: Promise<{ slug_contest: string }>;
}) {
  return (
    <Page className='gap-5'>
      <Section>
        <Link
          href='/admin'
          className='flex w-min items-center cursor-pointer hover:font-bold'
        >
          <IconArrowBadgeLeftFilled /> Competições
        </Link>
      </Section>

      <Suspense fallback={<ContestManageSkeleton />}>
        <ContestManageContent params={params} />
      </Suspense>
    </Page>
  );
}
