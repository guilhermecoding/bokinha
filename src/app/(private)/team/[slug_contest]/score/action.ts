'use server';

import { ForbiddenError } from '@/lib/errors';
import { studentActionClient } from '@/lib/safe-action';
import { listQuestionsByContest } from '@/services/question/question.service';
import { getContestScoreboard } from '@/services/scoreboard/scoreboard.service';
import { getUserContestMembership } from '@/services/user/user.service';
import { teamScoreboardSchema } from './schema';

export const getTeamScoreboardDataAction = studentActionClient
  .metadata({ actionName: 'getTeamScoreboardData' })
  .inputSchema(teamScoreboardSchema)
  .action(async ({ parsedInput, ctx }) => {
    const membership = await getUserContestMembership(ctx.user.id);
    if (!membership || membership.contestId !== parsedInput.contestId) {
      throw new ForbiddenError('Usuário não participa desta competição');
    }

    const [questions, scoreboardData] = await Promise.all([
      listQuestionsByContest(parsedInput.contestId),
      getContestScoreboard(parsedInput.contestId),
    ]);

    return {
      questions,
      scoreboard: scoreboardData.scoreboard,
    };
  });
