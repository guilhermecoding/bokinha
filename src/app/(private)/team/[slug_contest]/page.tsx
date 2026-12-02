import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import BoxContainer from '@/components/BoxContainer';
import Page from '@/components/Page';
import RegressiveTimer from '@/components/RegressiveTime/RegressiveTimer';
import Section from '@/components/Section';
import { requireStudentSession } from '@/lib/auth';
import getContestStatus from '@/lib/get-content-status';
import { getContestBySlug } from '@/services/contest/contest.service';
import {
  listQuestionsByContest,
  listTeamQuestionsWithSolvedState,
} from '@/services/question/question.service';
import {
  computeScoreboardVersion,
  getContestScoreboard,
} from '@/services/scoreboard/scoreboard.service';
import ContainerQuestions from './_components/ContainerQuestions';
import ContainerScoreboard from './_components/ContainerScoreboard';
import GreetingUser from './_components/GreetingUser';
import TimeContest from './_components/TimeContest';

function TeamContestSkeleton() {
  return (
    <>
      <Section>
        <BoxContainer className='h-24 rounded-3xl animate-pulse bg-white/80'>
          <span className='sr-only'>Carregando competição...</span>
        </BoxContainer>
      </Section>
      <Section className='flex gap-3 flex-row max-[1170px]:flex-col'>
        <div className='min-w-9/12'>
          <BoxContainer className='h-64 rounded-3xl animate-pulse bg-white/80'>
            <span className='sr-only'>Carregando questões...</span>
          </BoxContainer>
        </div>
        <div className='w-full'>
          <BoxContainer className='h-64 rounded-3xl animate-pulse bg-white/80'>
            <span className='sr-only'>Carregando placar...</span>
          </BoxContainer>
        </div>
      </Section>
    </>
  );
}

async function TeamQuestionsLoader({
  contestId,
  userId,
}: {
  contestId: string;
  userId: string;
}) {
  const questions = await listTeamQuestionsWithSolvedState(userId, contestId);
  return (
    <ContainerQuestions contestId={contestId} initialQuestions={questions} />
  );
}

async function TeamScoreboardLoader({
  contestId,
  slug,
}: {
  contestId: string;
  slug: string;
}) {
  const [questions, { scoreboard }] = await Promise.all([
    listQuestionsByContest(contestId),
    getContestScoreboard(contestId),
  ]);
  const initialVersion = computeScoreboardVersion(questions, scoreboard);

  return (
    <ContainerScoreboard
      contestId={contestId}
      slug={slug}
      initialScoreboard={scoreboard}
      initialVersion={initialVersion}
    />
  );
}

async function TeamContestContent({
  params,
}: {
  params: Promise<{ slug_contest: string }>;
}) {
  const { slug_contest: slugContest } = await params;
  const session = await requireStudentSession(slugContest);

  const contest = await getContestBySlug(slugContest);
  if (!contest) {
    notFound();
  }

  const fullName = session.user.name ?? '';
  const firstName = fullName.split(/\s+/)[0] ?? '';

  const status = getContestStatus(contest.startTime, contest.endTime);

  if (status === 'BEFORE') {
    return <RegressiveTimer startDate={contest.startTime} />;
  }

  if (status === 'FINISHED') {
    return (
      <Section className='h-[80vh] flex justify-center items-center'>
        <h1 className='font-bold text-muted-foreground text-3xl'>
          Competição Finalizada
        </h1>
      </Section>
    );
  }

  return (
    <>
      <Section>
        <BoxContainer className='flex max-[1170px]:flex-col justify-between items-center max-[1170px]:gap-4 max-[1170px]:text-center rounded-3xl'>
          <GreetingUser firstName={firstName} contestName={contest.name} />
          <TimeContest
            startTime={contest.startTime}
            endTime={contest.endTime}
          />
        </BoxContainer>
      </Section>
      <Section className='flex gap-3 flex-row max-[1170px]:flex-col'>
        <div className='min-w-9/12'>
          <Suspense
            fallback={
              <BoxContainer className='h-64 rounded-3xl animate-pulse bg-white/80'>
                <span className='sr-only'>Carregando questões...</span>
              </BoxContainer>
            }
          >
            <TeamQuestionsLoader
              contestId={contest.id}
              userId={session.user.id}
            />
          </Suspense>
        </div>
        <div className='w-full'>
          <Suspense
            fallback={
              <BoxContainer className='h-64 rounded-3xl animate-pulse bg-white/80'>
                <span className='sr-only'>Carregando placar...</span>
              </BoxContainer>
            }
          >
            <TeamScoreboardLoader
              contestId={contest.id}
              slug={slugContest}
            />
          </Suspense>
        </div>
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
    <Page className='gap-3'>
      <Suspense fallback={<TeamContestSkeleton />}>
        <TeamContestContent params={params} />
      </Suspense>
    </Page>
  );
}
