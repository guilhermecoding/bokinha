import { Suspense } from 'react';
import { notFound, redirect } from 'next/navigation';
import BoxContainer from '@/components/BoxContainer';
import Page from '@/components/Page';
import Section from '@/components/Section';
import { requireStudentSession } from '@/lib/auth';
import getContestStatus from '@/lib/get-content-status';
import {
  computeContestScheduleVersion,
  getContestBySlug,
} from '@/services/contest/contest.service';
import {
  listQuestionsByContest,
  listTeamQuestionsWithSolvedState,
} from '@/services/question/question.service';
import {
  computeScoreboardVersion,
  getContestScoreboard,
} from '@/services/scoreboard/scoreboard.service';
import { getUserContestMembership } from '@/services/user/user.service';
import ContainerQuestions from './_components/ContainerQuestions';
import ContainerScoreboard from './_components/ContainerScoreboard';
import TeamContestLiveShell from './_components/TeamContestLiveShell';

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
    const membership = await getUserContestMembership(session.user.id);
    if (membership?.contestSlug && membership.contestSlug !== slugContest) {
      redirect(`/team/${membership.contestSlug}`);
    }
    notFound();
  }

  const fullName = session.user.name ?? '';
  const firstName = fullName.split(/\s+/)[0] ?? '';

  const serverNowDate = new Date();
  const initialStatus = getContestStatus(
    contest.startTime,
    contest.endTime,
    serverNowDate.getTime()
  );
  const initialScheduleVersion = computeContestScheduleVersion(contest);
  const isRunningInitially = initialStatus === 'RUNNING';

  return (
    <TeamContestLiveShell
      contest={{
        id: contest.id,
        name: contest.name,
        slug: contest.slug,
        startTime: contest.startTime,
        endTime: contest.endTime,
      }}
      firstName={firstName}
      initialStatus={initialStatus}
      initialServerNow={serverNowDate.toISOString()}
      initialScheduleVersion={initialScheduleVersion}
      hasRunningContent={isRunningInitially}
      questionsSlot={
        isRunningInitially ? (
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
        ) : null
      }
      scoreboardSlot={
        isRunningInitially ? (
          <Suspense
            fallback={
              <BoxContainer className='h-64 rounded-3xl animate-pulse bg-white/80'>
                <span className='sr-only'>Carregando placar...</span>
              </BoxContainer>
            }
          >
            <TeamScoreboardLoader
              contestId={contest.id}
              slug={contest.slug}
            />
          </Suspense>
        ) : null
      }
    />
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
