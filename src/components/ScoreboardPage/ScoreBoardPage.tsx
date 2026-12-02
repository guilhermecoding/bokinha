import { notFound } from 'next/navigation';
import Page from '@/components/Page';
import Section from '@/components/Section';
import { requireAdminSession, requireStudentSession } from '@/lib/auth';
import { getContestBySlug } from '@/services/contest/contest.service';
import { listQuestionsByContest } from '@/services/question/question.service';
import {
  computeScoreboardVersion,
  getContestScoreboard,
} from '@/services/scoreboard/scoreboard.service';
import Scoreboard from './_components/Scoreboard';

export default async function ScoreboardPage({
  params,
  role,
}: {
  params: Promise<{ slug_contest: string }>;
  role: 'ADMIN' | 'STUDENT';
}) {
  const { slug_contest: slugContest } = await params;

  if (role === 'ADMIN') {
    await requireAdminSession();
  } else {
    await requireStudentSession(slugContest);
  }

  const contest = await getContestBySlug(slugContest);

  if (!contest) {
    notFound();
  }

  const [questions, scoreboardData] = await Promise.all([
    listQuestionsByContest(contest.id),
    getContestScoreboard(contest.id),
  ]);

  const initialVersion = computeScoreboardVersion(
    questions,
    scoreboardData.scoreboard
  );

  return (
    <Page>
      <Section className='flex justify-center'>
        <h1 className='font-bold text-4xl text-gray-800'>{contest.name}</h1>
      </Section>

      <Section className='mt-4'>
        <Scoreboard
          contestId={contest.id}
          initialQuestions={questions}
          initialScoreboard={scoreboardData.scoreboard}
          initialVersion={initialVersion}
        />
      </Section>
    </Page>
  );
}
