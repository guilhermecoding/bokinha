import { notFound, redirect } from 'next/navigation';
import Page from '@/components/Page';
import { requireAdminSession, requireStudentSession } from '@/lib/auth';
import {
  computeContestScheduleVersion,
  getContestBySlug,
} from '@/services/contest/contest.service';
import { listQuestionsByContest } from '@/services/question/question.service';
import {
  computeScoreboardVersion,
  getContestScoreboard,
} from '@/services/scoreboard/scoreboard.service';
import { getUserContestMembership } from '@/services/user/user.service';
import Scoreboard from './_components/Scoreboard';

export default async function ScoreboardPage({
  params,
  role,
}: {
  params: Promise<{ slug_contest: string }>;
  role: 'ADMIN' | 'STUDENT';
}) {
  const { slug_contest: slugContest } = await params;

  const session =
    role === 'ADMIN'
      ? await requireAdminSession()
      : await requireStudentSession(slugContest);

  const contest = await getContestBySlug(slugContest);

  if (!contest) {
    if (role === 'STUDENT') {
      const membership = await getUserContestMembership(session.user.id);
      if (membership?.contestSlug && membership.contestSlug !== slugContest) {
        redirect(`/team/${membership.contestSlug}/score`);
      }
    }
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
  const initialScheduleVersion = computeContestScheduleVersion(contest);

  return (
    <Page>
      <Scoreboard
        contestId={contest.id}
        initialContestName={contest.name}
        initialContestSlug={contest.slug}
        initialScheduleVersion={initialScheduleVersion}
        role={role}
        initialQuestions={questions}
        initialScoreboard={scoreboardData.scoreboard}
        initialVersion={initialVersion}
      />
    </Page>
  );
}
